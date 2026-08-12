import type { SupabaseClient } from "@supabase/supabase-js";
import { durableStorageSetItem, scopedStorageKey, storageGetItem } from "@/lib/identity-storage";
import type { AppState, FixedCostItem, VariableCostItem } from "@/context/AppStateContext";
import type {
  SavedProduct,
  SavedProductPricingLabData,
  SavedProductResults,
} from "@/lib/saved-products";
import { supabase } from "@/lib/supabase/client";
import {
  markPersistenceLocal,
  markPersistencePaused,
  markPersistenceRetrying,
  markPersistenceSaved,
  markPersistenceSaving,
} from "@/lib/supabase/sync-status";
import { markDraftCacheSynced } from "@/lib/supabase/cache-meta";
import { withPersistenceRetry } from "@/lib/supabase/retry-policy";

const SAVED_PRODUCTS_CACHE_KEY = "launchpad_saved_products_v1";
const PRODUCT_CACHE_CHANGED_EVENT = "launchpad:saved-products-changed";
const writeQueues = new Map<string, Promise<void>>();

type ProductRow = {
  id: string;
  journey_mode: "create" | "improve" | null;
  product_info_id: string;
  product_name: string;
  product_description: string;
  target_customer: string;
  special_feature: string;
  category: string;
  current_challenge: string;
  improvement_goal: string;
  inspiration: string;
  improvement_draft: SavedProduct["improvementDraft"] | null;
  summary: SavedProduct["summary"];
  created_at: string;
  updated_at: string;
};

type FixedCostRow = {
  product_id: string;
  id: string;
  name: string;
  total_cost: number | null;
  cost_type: FixedCostItem["type"];
  months_of_use: number | null;
  category: FixedCostItem["category"];
  position: number;
};

type VariableCostRow = {
  product_id: string;
  id: string;
  name: string;
  price_per_pack: number | null;
  units_per_pack: number | null;
  units_per_product: number | null;
  category: VariableCostItem["category"];
  position: number;
};

type PricingRow = {
  product_id: string;
  selling_price: number | null;
  units_per_month: number | null;
};

type ExperimentRow = {
  product_id: string;
  experiment_type: "lab" | "strategy";
  experiment_data: unknown;
};

type AIResultRow = {
  product_id: string;
  context_key: string | null;
  payload: SavedProductResults;
};

function nullableNumber(value: number | ""): number | null {
  return value === "" ? null : value;
}

function cachedProducts(): SavedProduct[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(storageGetItem(SAVED_PRODUCTS_CACHE_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed as SavedProduct[] : [];
  } catch {
    return [];
  }
}

export function replaceSavedProductsCache(products: SavedProduct[]) {
  if (typeof window === "undefined") return;
  durableStorageSetItem(scopedStorageKey(SAVED_PRODUCTS_CACHE_KEY), JSON.stringify(products));
  window.dispatchEvent(new CustomEvent(PRODUCT_CACHE_CHANGED_EVENT));
}

export function subscribeToSavedProductCache(listener: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  window.addEventListener(PRODUCT_CACHE_CHANGED_EVENT, listener);
  return () => window.removeEventListener(PRODUCT_CACHE_CHANGED_EVENT, listener);
}

async function authenticatedClient(client: SupabaseClient | null = supabase): Promise<SupabaseClient> {
  if (!client) throw new Error("SUPABASE_NOT_CONFIGURED");
  const { data, error } = await client.auth.getSession();
  if (error) throw error;
  if (!data.session) throw new Error("SUPABASE_SESSION_UNAVAILABLE");
  return client;
}

function enqueue(key: string, operation: () => Promise<void>) {
  markPersistenceSaving();
  const previous = writeQueues.get(key) ?? Promise.resolve();
  const next = previous
    .catch(() => undefined)
    .then(() => withPersistenceRetry(operation, ({ error, retryCount, delayMs }) => {
      markPersistenceRetrying(error, retryCount, delayMs);
    }))
    .then(markPersistenceSaved)
    .catch(markPersistencePaused)
    .finally(() => {
      if (writeQueues.get(key) === next) writeQueues.delete(key);
    });
  writeQueues.set(key, next);
}

function throwIfError(result: { error: unknown }) {
  if (result.error) throw result.error;
}

async function removeStaleRows(
  client: SupabaseClient,
  table: "fixed_costs" | "variable_costs",
  productId: string,
  retainedIds: string[]
) {
  const existing = await client.from(table).select("id").eq("product_id", productId);
  throwIfError(existing);
  const staleIds = (existing.data ?? [])
    .map((row) => String(row.id))
    .filter((id) => !retainedIds.includes(id));
  if (staleIds.length > 0) {
    throwIfError(await client.from(table).delete().eq("product_id", productId).in("id", staleIds));
  }
}

export async function saveProductRemote(product: SavedProduct, clientOverride?: SupabaseClient) {
  const client = await authenticatedClient(clientOverride ?? supabase);
  const info = product.productInfo;
  throwIfError(await client.from("products").upsert({
    id: product.id,
    journey_mode: product.journeyMode,
    product_info_id: info.id,
    product_name: info.productName,
    product_description: info.productDescription,
    target_customer: info.targetCustomer,
    special_feature: info.specialFeature,
    category: info.category,
    current_challenge: info.currentChallenge,
    improvement_goal: info.improvementGoal,
    inspiration: info.inspiration,
    improvement_draft: product.improvementDraft ?? {},
    summary: product.summary,
    created_at: product.createdAt,
    updated_at: product.updatedAt,
  }, { onConflict: "id,owner_id" }));

  const fixedRows = product.fixedCosts.map((item, position) => ({
    id: item.id,
    product_id: product.id,
    name: item.name,
    total_cost: nullableNumber(item.totalCost),
    cost_type: item.type,
    months_of_use: nullableNumber(item.monthsOfUse),
    category: item.category,
    position,
  }));
  if (fixedRows.length > 0) {
    throwIfError(await client.from("fixed_costs").upsert(fixedRows, { onConflict: "product_id,id,owner_id" }));
  }
  await removeStaleRows(client, "fixed_costs", product.id, fixedRows.map((row) => row.id));

  const variableRows = product.variableCosts.map((item, position) => ({
    id: item.id,
    product_id: product.id,
    name: item.name,
    price_per_pack: nullableNumber(item.pricePerPack),
    units_per_pack: nullableNumber(item.unitsPerPack),
    units_per_product: nullableNumber(item.unitsPerProduct),
    category: item.category,
    position,
  }));
  if (variableRows.length > 0) {
    throwIfError(await client.from("variable_costs").upsert(variableRows, { onConflict: "product_id,id,owner_id" }));
  }
  await removeStaleRows(client, "variable_costs", product.id, variableRows.map((row) => row.id));

  throwIfError(await client.from("pricing_data").upsert({
    product_id: product.id,
    selling_price: nullableNumber(product.pricing.sellingPrice),
    units_per_month: nullableNumber(product.pricing.unitsPerMonth),
  }, { onConflict: "product_id,owner_id" }));

  const experiments = [
    product.pricingLab?.labDraft === undefined ? null : {
      id: `${product.id}:lab`, product_id: product.id, experiment_type: "lab", experiment_data: product.pricingLab.labDraft,
    },
    product.pricingLab?.strategyDraft === undefined ? null : {
      id: `${product.id}:strategy`, product_id: product.id, experiment_type: "strategy", experiment_data: product.pricingLab.strategyDraft,
    },
  ].filter((row): row is NonNullable<typeof row> => row !== null);
  throwIfError(await client.from("pricing_experiments").delete().eq("product_id", product.id));
  if (experiments.length > 0) {
    throwIfError(await client.from("pricing_experiments").upsert(experiments, { onConflict: "id,owner_id" }));
  }

  if (product.results) {
    throwIfError(await client.from("ai_results").upsert({
      id: `${product.id}:results`,
      product_id: product.id,
      result_type: "business-results",
      context_key: product.results.contextKey,
      payload: product.results,
      generated_at: new Date(product.results.cachedAt).toISOString(),
    }, { onConflict: "id,owner_id" }));
  } else {
    throwIfError(await client.from("ai_results").delete().eq("product_id", product.id));
  }
}

export function enqueueProductSave(product: SavedProduct) {
  if (!supabase) {
    markPersistenceLocal();
    return;
  }
  enqueue(`product:${product.id}`, () => saveProductRemote(product));
}

export async function deleteProductRemote(productId: string, clientOverride?: SupabaseClient) {
  const client = await authenticatedClient(clientOverride ?? supabase);
  throwIfError(await client.from("products").delete().eq("id", productId));
}

export function enqueueProductDelete(productId: string) {
  if (!supabase) {
    markPersistenceLocal();
    return;
  }
  enqueue(`product:${productId}`, () => deleteProductRemote(productId));
}

export async function listProductsRemote(clientOverride?: SupabaseClient): Promise<SavedProduct[]> {
  const client = await authenticatedClient(clientOverride ?? supabase);
  const [productsResult, fixedResult, variableResult, pricingResult, experimentsResult, aiResult] = await Promise.all([
    client.from("products").select("*").order("updated_at", { ascending: false }),
    client.from("fixed_costs").select("*").order("position"),
    client.from("variable_costs").select("*").order("position"),
    client.from("pricing_data").select("*"),
    client.from("pricing_experiments").select("*"),
    client.from("ai_results").select("*"),
  ]);
  [productsResult, fixedResult, variableResult, pricingResult, experimentsResult, aiResult].forEach(throwIfError);

  const products = (productsResult.data ?? []) as ProductRow[];
  const fixed = (fixedResult.data ?? []) as FixedCostRow[];
  const variable = (variableResult.data ?? []) as VariableCostRow[];
  const pricing = (pricingResult.data ?? []) as PricingRow[];
  const experiments = (experimentsResult.data ?? []) as ExperimentRow[];
  const results = (aiResult.data ?? []) as AIResultRow[];

  return products.map((row) => {
    const productExperiments = experiments.filter((item) => item.product_id === row.id);
    const pricingLab: SavedProductPricingLabData = {};
    productExperiments.forEach((item) => {
      if (item.experiment_type === "lab") pricingLab.labDraft = item.experiment_data;
      if (item.experiment_type === "strategy") pricingLab.strategyDraft = item.experiment_data;
    });
    const pricingRow = pricing.find((item) => item.product_id === row.id);
    const resultRow = results.find((item) => item.product_id === row.id);
    return {
      id: row.id,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      journeyMode: row.journey_mode,
      productInfo: {
        id: row.product_info_id,
        productName: row.product_name,
        productDescription: row.product_description,
        targetCustomer: row.target_customer,
        specialFeature: row.special_feature,
        category: row.category,
        currentChallenge: row.current_challenge,
        improvementGoal: row.improvement_goal,
        inspiration: row.inspiration,
      },
      fixedCosts: fixed.filter((item) => item.product_id === row.id).map((item) => ({
        id: item.id,
        name: item.name,
        totalCost: item.total_cost ?? "",
        type: item.cost_type,
        monthsOfUse: item.months_of_use ?? "",
        category: item.category,
      })),
      variableCosts: variable.filter((item) => item.product_id === row.id).map((item) => ({
        id: item.id,
        name: item.name,
        pricePerPack: item.price_per_pack ?? "",
        unitsPerPack: item.units_per_pack ?? "",
        unitsPerProduct: item.units_per_product ?? "",
        category: item.category,
      })),
      pricing: {
        sellingPrice: pricingRow?.selling_price ?? "",
        unitsPerMonth: pricingRow?.units_per_month ?? "",
      },
      pricingLab: Object.keys(pricingLab).length > 0 ? pricingLab : undefined,
      results: resultRow?.payload,
      summary: row.summary,
      improvementDraft: row.improvement_draft ?? undefined,
    } satisfies SavedProduct;
  });
}

export async function saveDraftRemote(
  ownerId: string,
  state: AppState,
  sidecars: { lab?: unknown; strategy?: unknown; results?: unknown },
  clientOverride?: SupabaseClient
) {
  const client = await authenticatedClient(clientOverride ?? supabase);
  throwIfError(await client.from("product_drafts").upsert({
    id: `${ownerId}:active-draft`,
    editing_product_id: state.activeSavedProductId,
    app_state: state,
    pricing_lab_draft: sidecars.lab ?? null,
    pricing_strategy_draft: sidecars.strategy ?? null,
    results_cache: sidecars.results ?? null,
    schema_version: 1,
  }, { onConflict: "id,owner_id" }));
}

export function enqueueDraftSave(ownerId: string, state: AppState, sidecars: { lab?: unknown; strategy?: unknown; results?: unknown }) {
  if (!supabase) {
    markPersistenceLocal();
    return;
  }
  enqueue(`draft:${ownerId}`, async () => {
    await saveDraftRemote(ownerId, state, sidecars);
    markDraftCacheSynced();
  });
}

export async function loadDraftRemote(
  ownerId: string,
  clientOverride?: SupabaseClient
): Promise<{ state: AppState; sidecars: { lab?: unknown; strategy?: unknown; results?: unknown } } | null> {
  const client = await authenticatedClient(clientOverride ?? supabase);
  const result = await client
    .from("product_drafts")
    .select("app_state, pricing_lab_draft, pricing_strategy_draft, results_cache")
    .eq("id", `${ownerId}:active-draft`)
    .maybeSingle();
  throwIfError(result);
  if (!result.data) return null;
  return {
    state: result.data.app_state as AppState,
    sidecars: {
      lab: result.data.pricing_lab_draft ?? undefined,
      strategy: result.data.pricing_strategy_draft ?? undefined,
      results: result.data.results_cache ?? undefined,
    },
  };
}

export function mergeRemoteAndCachedProducts(remote: SavedProduct[]): SavedProduct[] {
  const byId = new Map(remote.map((product) => [product.id, product]));
  cachedProducts().forEach((local) => {
    const cloud = byId.get(local.id);
    if (!cloud || new Date(local.updatedAt).getTime() > new Date(cloud.updatedAt).getTime()) {
      byId.set(local.id, local);
    }
  });
  return [...byId.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
