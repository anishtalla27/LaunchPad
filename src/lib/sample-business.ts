import type { AppState, ProductInfo } from "@/context/AppStateContext";
import type { TrackerData } from "@/context/TrackerContext";
import { localDateString, localToday } from "@/lib/date-utils";
import { calculateSavedProductSummary, type SavedProduct } from "@/lib/saved-products";
import { storageGetItem, storageSetItem } from "@/lib/identity-storage";

const SAMPLE_PREFIX = "sample-";

// Sample records are authored with readable, stable ids ("sample-saved-bracelets").
// Those ids are also the cloud primary keys, so shipping them verbatim made every
// user try to write the *same* rows. Row-level security then rejected the whole
// snapshot for everyone except whoever saved the sample first, which silently broke
// cloud sync for the user's real records too. Each identity therefore gets its own
// namespace suffix, generated once and reused so re-loading the sample on the same
// device stays idempotent.
export const SAMPLE_NAMESPACE_STORAGE_KEY = "launchpad_sample_namespace_v1";

function createNamespace(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

let sessionFallbackNamespace: string | null = null;

function fallbackNamespace(): string {
  sessionFallbackNamespace ??= createNamespace();
  return sessionFallbackNamespace;
}

export function sampleNamespace(): string {
  if (typeof window === "undefined") return fallbackNamespace();
  try {
    const existing = storageGetItem(SAMPLE_NAMESPACE_STORAGE_KEY);
    if (existing && existing.trim()) return existing.trim();
    const created = createNamespace();
    storageSetItem(SAMPLE_NAMESPACE_STORAGE_KEY, created);
    return created;
  } catch {
    return fallbackNamespace();
  }
}

/**
 * Appends the current identity's namespace to every `sample-` id in the payload.
 * Cross-references between sample records are themselves `sample-` ids, so
 * rewriting every occurrence keeps sales, materials, and production records
 * pointing at the right rows.
 */
export function namespaceSampleIds<T>(value: T, namespace = sampleNamespace()): T {
  const suffix = `-${namespace}`;
  const rewrite = (input: unknown): unknown => {
    if (typeof input === "string") {
      return input.startsWith(SAMPLE_PREFIX) && !input.endsWith(suffix)
        ? `${input}${suffix}`
        : input;
    }
    if (Array.isArray(input)) return input.map(rewrite);
    if (input && typeof input === "object") {
      return Object.fromEntries(
        Object.entries(input as Record<string, unknown>).map(([key, item]) => [key, rewrite(item)])
      );
    }
    return input;
  };
  return rewrite(value) as T;
}

function sampleDate(referenceDate: string, daysAgo: number): string {
  const date = new Date(`${referenceDate}T12:00:00`);
  date.setDate(date.getDate() - daysAgo);
  return localDateString(date);
}

function productInfo(id: string, name: string, description: string, category: string): ProductInfo {
  return {
    id: `sample-product-info-${id}`,
    productName: name,
    productDescription: description,
    targetCustomer: "Kids and families shopping for colorful, affordable handmade gifts.",
    specialFeature: "Customers can choose colors and a small personalized detail.",
    category,
    currentChallenge: "Keeping enough popular colors in stock without buying too many supplies.",
    improvementGoal: "Grow sales while keeping each product profitable.",
    inspiration: "Bright colors, friendship gifts, school markets, and summer craft fairs.",
  };
}

function sampleSavedProduct(
  id: string,
  name: string,
  description: string,
  category: string,
  sellingPrice: number,
  unitsPerMonth: number,
  materialCost: number,
  referenceDate: string,
): SavedProduct {
  const state: AppState = {
    journeyMode: "create",
    activeSavedProductId: null,
    productInfo: productInfo(id, name, description, category),
    fixedCosts: [],
    variableCosts: [{
      id: `sample-variable-${id}`,
      name: "Materials and packaging",
      pricePerPack: materialCost,
      unitsPerPack: 1,
      unitsPerProduct: 1,
      category: "Materials",
    }],
    pricing: { sellingPrice, unitsPerMonth },
    improvementDraft: {
      currentProblem: "",
      currentPrice: "",
      currentCosts: "",
      proposedChange: "",
      expectedBenefit: "",
    },
  };
  const timestamp = `${referenceDate}T12:00:00.000Z`;
  return {
    id: `sample-saved-${id}`,
    createdAt: timestamp,
    updatedAt: timestamp,
    journeyMode: "create",
    productInfo: state.productInfo,
    fixedCosts: state.fixedCosts,
    variableCosts: state.variableCosts,
    pricing: state.pricing,
    summary: calculateSavedProductSummary(state),
    improvementDraft: state.improvementDraft,
  };
}

export function isSampleBusinessId(id: string): boolean {
  return id.startsWith(SAMPLE_PREFIX);
}

export function buildSampleSavedProducts(referenceDate = localToday()): SavedProduct[] {
  return namespaceSampleIds([
    sampleSavedProduct("bracelets", "Sunshine Friendship Bracelets", "Custom-color friendship bracelets with an initial charm.", "Handmade accessories", 6.5, 45, 1.4, referenceDate),
    sampleSavedProduct("keychains", "Initial Charm Keychains", "Beaded keychains personalized with one letter charm.", "Handmade accessories", 8.5, 28, 2.1, referenceDate),
    sampleSavedProduct("phone-straps", "Beaded Phone Straps", "Short beaded wrist straps in mix-and-match color patterns.", "Handmade accessories", 11, 20, 3.2, referenceDate),
    sampleSavedProduct("gift-bundles", "Mini Gift Bundles", "A bracelet and keychain packed together as a ready-to-give set.", "Gift sets", 14, 16, 4.15, referenceDate),
  ]);
}

export function buildSampleTrackerData(referenceDate = localToday()): TrackerData {
  const sales: TrackerData["sales"] = [
    { id: "sample-sale-01", date: sampleDate(referenceDate, 0), productName: "Sunshine Friendship Bracelets", savedProductId: "sample-saved-bracelets", inventoryItemId: "sample-inventory-bracelets", quantity: 4, pricePerUnit: 6.5, buyer: "", note: "School lunch market" },
    { id: "sample-sale-02", date: sampleDate(referenceDate, 1), productName: "Initial Charm Keychains", savedProductId: "sample-saved-keychains", inventoryItemId: "sample-inventory-keychains", quantity: 3, pricePerUnit: 8.5, buyer: "", note: "Custom initials" },
    { id: "sample-sale-03", date: sampleDate(referenceDate, 2), productName: "Sunshine Friendship Bracelets", savedProductId: "sample-saved-bracelets", inventoryItemId: "sample-inventory-bracelets", quantity: 5, pricePerUnit: 6.5, buyer: "", note: "Neighborhood order" },
    { id: "sample-sale-04", date: sampleDate(referenceDate, 3), productName: "Mini Gift Bundles", savedProductId: "sample-saved-gift-bundles", inventoryItemId: "sample-inventory-gift-bundles", quantity: 2, pricePerUnit: 14, buyer: "", note: "Birthday gifts" },
    { id: "sample-sale-05", date: sampleDate(referenceDate, 4), productName: "Beaded Phone Straps", savedProductId: "sample-saved-phone-straps", inventoryItemId: "sample-inventory-phone-straps", quantity: 3, pricePerUnit: 11, buyer: "", note: "Craft table" },
    { id: "sample-sale-06", date: sampleDate(referenceDate, 5), productName: "Sunshine Friendship Bracelets", savedProductId: "sample-saved-bracelets", inventoryItemId: "sample-inventory-bracelets", quantity: 6, pricePerUnit: 6.5, buyer: "", note: "Team-color order" },
    { id: "sample-sale-07", date: sampleDate(referenceDate, 6), productName: "Initial Charm Keychains", savedProductId: "sample-saved-keychains", inventoryItemId: "sample-inventory-keychains", quantity: 4, pricePerUnit: 8.5, buyer: "", note: "Family order" },
    { id: "sample-sale-08", date: sampleDate(referenceDate, 8), productName: "Beaded Phone Straps", savedProductId: "sample-saved-phone-straps", inventoryItemId: "sample-inventory-phone-straps", quantity: 2, pricePerUnit: 11, buyer: "", note: "Online pickup" },
    { id: "sample-sale-09", date: sampleDate(referenceDate, 9), productName: "Sunshine Friendship Bracelets", savedProductId: "sample-saved-bracelets", inventoryItemId: "sample-inventory-bracelets", quantity: 3, pricePerUnit: 6.5, buyer: "", note: "Friendship set" },
    { id: "sample-sale-10", date: sampleDate(referenceDate, 10), productName: "Mini Gift Bundles", savedProductId: "sample-saved-gift-bundles", inventoryItemId: "sample-inventory-gift-bundles", quantity: 3, pricePerUnit: 14, buyer: "", note: "Teacher gifts" },
    { id: "sample-sale-11", date: sampleDate(referenceDate, 12), productName: "Initial Charm Keychains", savedProductId: "sample-saved-keychains", inventoryItemId: "sample-inventory-keychains", quantity: 2, pricePerUnit: 8.5, buyer: "", note: "After-school order" },
    { id: "sample-sale-12", date: sampleDate(referenceDate, 13), productName: "Sunshine Friendship Bracelets", savedProductId: "sample-saved-bracelets", inventoryItemId: "sample-inventory-bracelets", quantity: 5, pricePerUnit: 6.5, buyer: "", note: "Weekend market" },
  ];

  const soldByInventory = new Map<string, number>();
  sales.forEach((sale) => {
    if (sale.inventoryItemId) soldByInventory.set(sale.inventoryItemId, (soldByInventory.get(sale.inventoryItemId) ?? 0) + sale.quantity);
  });

  return namespaceSampleIds({
    inventory: [
      { id: "sample-inventory-bracelets", savedProductId: "sample-saved-bracelets", name: "Sunshine Friendship Bracelets", quantityMade: 70, quantitySold: soldByInventory.get("sample-inventory-bracelets") ?? 0, costPerItem: 1.4, sellingPrice: 6.5, lowStockAt: 12 },
      { id: "sample-inventory-keychains", savedProductId: "sample-saved-keychains", name: "Initial Charm Keychains", quantityMade: 50, quantitySold: soldByInventory.get("sample-inventory-keychains") ?? 0, costPerItem: 2.1, sellingPrice: 8.5, lowStockAt: 8 },
      { id: "sample-inventory-phone-straps", savedProductId: "sample-saved-phone-straps", name: "Beaded Phone Straps", quantityMade: 36, quantitySold: soldByInventory.get("sample-inventory-phone-straps") ?? 0, costPerItem: 3.2, sellingPrice: 11, lowStockAt: 6 },
      { id: "sample-inventory-gift-bundles", savedProductId: "sample-saved-gift-bundles", name: "Mini Gift Bundles", quantityMade: 28, quantitySold: soldByInventory.get("sample-inventory-gift-bundles") ?? 0, costPerItem: 4.15, sellingPrice: 14, lowStockAt: 5 },
    ],
    materials: [
      { id: "sample-material-thread", name: "Embroidery Thread", quantityAvailable: 86, unitType: "bundles", cost: 27, supplier: "Craft store", usedForProductId: "sample-inventory-bracelets", usedForProductName: "Sunshine Friendship Bracelets", lowStockAt: 20 },
      { id: "sample-material-charms", name: "Initial Charms", quantityAvailable: 58, unitType: "pieces", cost: 24, supplier: "Bead supplier", usedForProductId: "sample-inventory-keychains", usedForProductName: "Initial Charm Keychains", lowStockAt: 15 },
      { id: "sample-material-bags", name: "Small Gift Bags", quantityAvailable: 34, unitType: "bags", cost: 9, supplier: "Packaging shop", usedForProductId: "sample-inventory-gift-bundles", usedForProductName: "Mini Gift Bundles", lowStockAt: 10 },
    ],
    productionRecords: [
      { id: "sample-production-bracelets", producedAt: sampleDate(referenceDate, 15), trackerProductId: "sample-inventory-bracelets", savedProductId: "sample-saved-bracelets", productName: "Sunshine Friendship Bracelets", quantityMade: 70, suppliesUsed: [{ materialId: "sample-material-thread", quantityUsed: 28 }] },
      { id: "sample-production-keychains", producedAt: sampleDate(referenceDate, 14), trackerProductId: "sample-inventory-keychains", savedProductId: "sample-saved-keychains", productName: "Initial Charm Keychains", quantityMade: 50, suppliesUsed: [{ materialId: "sample-material-charms", quantityUsed: 50 }] },
      { id: "sample-production-phone-straps", producedAt: sampleDate(referenceDate, 12), trackerProductId: "sample-inventory-phone-straps", savedProductId: "sample-saved-phone-straps", productName: "Beaded Phone Straps", quantityMade: 36, suppliesUsed: [] },
      { id: "sample-production-gift-bundles", producedAt: sampleDate(referenceDate, 10), trackerProductId: "sample-inventory-gift-bundles", savedProductId: "sample-saved-gift-bundles", productName: "Mini Gift Bundles", quantityMade: 28, suppliesUsed: [{ materialId: "sample-material-bags", quantityUsed: 28 }] },
    ],
    sales,
    expenses: [
      { id: "sample-expense-thread", date: sampleDate(referenceDate, 16), name: "Colorful thread restock", amount: 27, category: "Materials", note: "Thread bundles for bracelets" },
      { id: "sample-expense-charms", date: sampleDate(referenceDate, 15), name: "Initial charm pack", amount: 24, category: "Materials", note: "Letters for custom keychains" },
      { id: "sample-expense-packaging", date: sampleDate(referenceDate, 11), name: "Gift bags and thank-you cards", amount: 18.5, category: "Packaging", note: "Packaging for market orders" },
      { id: "sample-expense-table", date: sampleDate(referenceDate, 8), name: "Weekend market table", amount: 22, category: "Booth Fee", note: "One-day community market" },
      { id: "sample-expense-signs", date: sampleDate(referenceDate, 5), name: "Printed price signs", amount: 9.75, category: "Marketing", note: "Updated product menu" },
    ],
    goals: [
      { id: "sample-goal-revenue", name: "Earn $450 this month", type: "money", target: 450, deadline: sampleDate(referenceDate, -20) },
      { id: "sample-goal-units", name: "Sell 80 handmade items", type: "units", target: 80, deadline: sampleDate(referenceDate, -30) },
      { id: "sample-goal-followers", name: "Grow the business page", type: "custom", target: 120, deadline: sampleDate(referenceDate, -45), unitLabel: "followers", currentValue: 54 },
    ],
    events: [],
    feedback: [],
  });
}

function withoutSampleIds<T extends { id: string }>(records: T[]): T[] {
  return records.filter((record) => !isSampleBusinessId(record.id));
}

export function mergeSampleTrackerData(current: TrackerData, sample = buildSampleTrackerData()): TrackerData {
  return {
    inventory: [...sample.inventory, ...withoutSampleIds(current.inventory)],
    materials: [...sample.materials, ...withoutSampleIds(current.materials)],
    sales: [...sample.sales, ...withoutSampleIds(current.sales)],
    expenses: [...sample.expenses, ...withoutSampleIds(current.expenses)],
    goals: [...sample.goals, ...withoutSampleIds(current.goals)],
    productionRecords: [...sample.productionRecords, ...withoutSampleIds(current.productionRecords)],
    events: current.events,
    feedback: current.feedback,
  };
}

export function mergeSampleSavedProducts(current: SavedProduct[], sample = buildSampleSavedProducts()): SavedProduct[] {
  return [...sample, ...withoutSampleIds(current)];
}
