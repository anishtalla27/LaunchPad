import type { AppState } from "@/context/AppStateContext";
import { APP_STATE_STORAGE_KEY } from "@/context/AppStateContext";
import type { TrackerData } from "@/context/TrackerContext";
import { TRACKER_STORAGE_KEY } from "@/context/TrackerContext";
import {
  PRICING_LAB_DRAFT_KEY,
  PRICING_STRATEGY_DRAFT_KEY,
  RESULTS_CACHE_STORAGE_KEY,
  SAVED_PRODUCTS_STORAGE_KEY,
  calculateSavedProductSummary,
  hasMeaningfulProductData,
  type SavedProduct,
} from "@/lib/saved-products";
import {
  rawStorageGetItem,
  rawStorageRemoveItem,
  rawStorageSetItem,
  storageGetItem,
} from "@/lib/identity-storage";

const PENDING_IMPORT_KEY = "launchpad_pending_guest_import_v1";

export interface PendingGuestImport {
  importId: string;
  sourceUserId: string;
  createdAt: string;
  appState: AppState | null;
  savedProducts: SavedProduct[];
  tracker: TrackerData | null;
  sidecars: { lab?: unknown; strategy?: unknown; results?: unknown };
}

function parse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try { return JSON.parse(raw) as T; } catch { return fallback; }
}

export function capturePendingGuestImport(sourceUserId: string) {
  if (typeof window === "undefined") return;
  const snapshot: PendingGuestImport = {
    importId: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    sourceUserId,
    createdAt: new Date().toISOString(),
    appState: parse<AppState | null>(storageGetItem(APP_STATE_STORAGE_KEY), null),
    savedProducts: parse<SavedProduct[]>(storageGetItem(SAVED_PRODUCTS_STORAGE_KEY), []),
    tracker: parse<TrackerData | null>(storageGetItem(TRACKER_STORAGE_KEY), null),
    sidecars: {
      lab: parse<unknown>(storageGetItem(PRICING_LAB_DRAFT_KEY), undefined),
      strategy: parse<unknown>(storageGetItem(PRICING_STRATEGY_DRAFT_KEY), undefined),
      results: parse<unknown>(storageGetItem(RESULTS_CACHE_STORAGE_KEY), undefined),
    },
  };
  rawStorageSetItem(PENDING_IMPORT_KEY, JSON.stringify(snapshot));
}

export function readPendingGuestImport(): PendingGuestImport | null {
  return parse<PendingGuestImport | null>(rawStorageGetItem(PENDING_IMPORT_KEY), null);
}

export function finishPendingGuestImport(destinationUserId: string, importId: string) {
  if (typeof window === "undefined") return;
  rawStorageSetItem(`launchpad_guest_import_done_v1:${destinationUserId}:${importId}`, "1");
  rawStorageRemoveItem(PENDING_IMPORT_KEY);
}

export function guestImportAlreadyFinished(destinationUserId: string, importId: string): boolean {
  return rawStorageGetItem(`launchpad_guest_import_done_v1:${destinationUserId}:${importId}`) === "1";
}

function prefixed(importId: string, kind: string, oldId: string): string {
  return `import-${importId.slice(0, 8)}-${kind}-${oldId}`;
}

function mergeById<T extends { id: string }>(existing: T[], imported: T[]): T[] {
  const merged = new Map(existing.map((item) => [item.id, item]));
  for (const item of imported) merged.set(item.id, item);
  return Array.from(merged.values());
}

function remapProduct(product: SavedProduct, importId: string): SavedProduct {
  const id = prefixed(importId, "product", product.id);
  return {
    ...product,
    id,
    createdAt: product.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    productInfo: { ...product.productInfo, id: prefixed(importId, "info", product.productInfo.id) },
    fixedCosts: product.fixedCosts.map((item) => ({ ...item, id: prefixed(importId, "fixed", item.id) })),
    variableCosts: product.variableCosts.map((item) => ({ ...item, id: prefixed(importId, "variable", item.id) })),
  };
}

function activeDraftAsProduct(snapshot: PendingGuestImport): SavedProduct | null {
  const state = snapshot.appState;
  if (!state || !hasMeaningfulProductData(state)) return null;
  const now = new Date().toISOString();
  return {
    id: state.activeSavedProductId ?? `guest-draft-${snapshot.importId}`,
    createdAt: now,
    updatedAt: now,
    journeyMode: state.journeyMode,
    productInfo: state.productInfo,
    fixedCosts: state.fixedCosts,
    variableCosts: state.variableCosts,
    pricing: state.pricing,
    pricingLab: snapshot.sidecars.lab !== undefined || snapshot.sidecars.strategy !== undefined
      ? { labDraft: snapshot.sidecars.lab, strategyDraft: snapshot.sidecars.strategy }
      : undefined,
    results: snapshot.sidecars.results as SavedProduct["results"],
    summary: calculateSavedProductSummary(state),
    improvementDraft: state.improvementDraft,
  };
}

function semanticPlan(product: SavedProduct) {
  return {
    journeyMode: product.journeyMode,
    productInfo: {
      productName: product.productInfo.productName,
      productDescription: product.productInfo.productDescription,
      targetCustomer: product.productInfo.targetCustomer,
      specialFeature: product.productInfo.specialFeature,
      category: product.productInfo.category,
      currentChallenge: product.productInfo.currentChallenge,
      improvementGoal: product.productInfo.improvementGoal,
      inspiration: product.productInfo.inspiration,
    },
    fixedCosts: product.fixedCosts.map((item) => ({
      name: item.name,
      totalCost: item.totalCost,
      type: item.type,
      monthsOfUse: item.monthsOfUse,
      category: item.category,
    })),
    variableCosts: product.variableCosts.map((item) => ({
      name: item.name,
      pricePerPack: item.pricePerPack,
      unitsPerPack: item.unitsPerPack,
      unitsPerProduct: item.unitsPerProduct,
      category: item.category,
    })),
    pricing: product.pricing,
    improvementDraft: product.improvementDraft ?? null,
  };
}

export function plansAreSemanticallyIdentical(left: SavedProduct, right: SavedProduct): boolean {
  return JSON.stringify(semanticPlan(left)) === JSON.stringify(semanticPlan(right));
}

export function buildGuestImport(
  snapshot: PendingGuestImport,
  destinationUserId: string,
  remoteProducts: SavedProduct[],
  remoteTracker: TrackerData,
  hasRemoteDraft: boolean
) {
  if (snapshot.sourceUserId === destinationUserId) {
    return { products: remoteProducts, tracker: remoteTracker, draft: snapshot.appState, imported: false };
  }

  const sourceProducts = [...snapshot.savedProducts];
  const draftProduct = activeDraftAsProduct(snapshot);
  if (hasRemoteDraft && draftProduct && !sourceProducts.some((item) => item.id === draftProduct.id || plansAreSemanticallyIdentical(item, draftProduct))) {
    sourceProducts.push(draftProduct);
  }
  const remappedProducts = sourceProducts.map((product) => remapProduct(product, snapshot.importId));
  const productIds = new Map(sourceProducts.map((product, index) => [product.id, remappedProducts[index].id]));

  const tracker = snapshot.tracker;
  if (!tracker) {
    return {
      products: mergeById(remoteProducts, remappedProducts),
      tracker: remoteTracker,
      draft: hasRemoteDraft ? null : snapshot.appState,
      imported: remappedProducts.length > 0 || Boolean(!hasRemoteDraft && snapshot.appState),
    };
  }

  const inventoryIds = new Map(tracker.inventory.map((item) => [item.id, prefixed(snapshot.importId, "inventory", item.id)]));
  const materialIds = new Map(tracker.materials.map((item) => [item.id, prefixed(snapshot.importId, "material", item.id)]));
  const importedTracker: TrackerData = {
    inventory: tracker.inventory.map((item) => ({
      ...item,
      id: inventoryIds.get(item.id)!,
      savedProductId: item.savedProductId ? productIds.get(item.savedProductId) ?? null : null,
    })),
    materials: tracker.materials.map((item) => ({
      ...item,
      id: materialIds.get(item.id)!,
      usedForProductId: item.usedForProductId ? inventoryIds.get(item.usedForProductId) ?? null : null,
    })),
    productionRecords: tracker.productionRecords.map((item) => ({
      ...item,
      id: prefixed(snapshot.importId, "production", item.id),
      trackerProductId: item.trackerProductId ? inventoryIds.get(item.trackerProductId) ?? null : null,
      savedProductId: item.savedProductId ? productIds.get(item.savedProductId) ?? null : null,
      suppliesUsed: item.suppliesUsed.flatMap((usage) => {
        const materialId = materialIds.get(usage.materialId);
        return materialId ? [{ ...usage, materialId }] : [];
      }),
    })),
    sales: tracker.sales.map((item) => ({
      ...item,
      id: prefixed(snapshot.importId, "sale", item.id),
      inventoryItemId: item.inventoryItemId ? inventoryIds.get(item.inventoryItemId) ?? null : null,
      savedProductId: item.savedProductId ? productIds.get(item.savedProductId) ?? null : null,
    })),
    expenses: tracker.expenses.map((item) => ({ ...item, id: prefixed(snapshot.importId, "expense", item.id) })),
    events: tracker.events.map((item) => ({ ...item, id: prefixed(snapshot.importId, "event", item.id) })),
    goals: tracker.goals.map((item) => ({ ...item, id: prefixed(snapshot.importId, "goal", item.id) })),
    feedback: tracker.feedback.map((item) => ({ ...item, id: prefixed(snapshot.importId, "feedback", item.id) })),
  };

  return {
    products: mergeById(remoteProducts, remappedProducts),
    tracker: {
      inventory: mergeById(remoteTracker.inventory, importedTracker.inventory),
      materials: mergeById(remoteTracker.materials, importedTracker.materials),
      productionRecords: mergeById(remoteTracker.productionRecords, importedTracker.productionRecords),
      sales: mergeById(remoteTracker.sales, importedTracker.sales),
      expenses: mergeById(remoteTracker.expenses, importedTracker.expenses),
      events: mergeById(remoteTracker.events, importedTracker.events),
      goals: mergeById(remoteTracker.goals, importedTracker.goals),
      feedback: mergeById(remoteTracker.feedback, importedTracker.feedback),
    },
    draft: hasRemoteDraft || !snapshot.appState ? null : {
      ...snapshot.appState,
      activeSavedProductId: snapshot.appState.activeSavedProductId
        ? productIds.get(snapshot.appState.activeSavedProductId) ?? null
        : null,
    },
    imported: true,
  };
}
