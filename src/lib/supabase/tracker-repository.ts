import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  FeedbackCategory,
  GoalType,
  TrackerData,
} from "@/context/TrackerContext";
import { supabase } from "@/lib/supabase/client";
import {
  markPersistenceLocal,
  markPersistencePaused,
  markPersistenceRetrying,
  markPersistenceSaved,
  markPersistenceSaving,
} from "@/lib/supabase/sync-status";
import { withPersistenceRetry } from "@/lib/supabase/retry-policy";
import { markTrackerCacheSynced } from "@/lib/supabase/cache-meta";

const trackerQueues = new Map<string, Promise<void>>();

function nullableNumber(value: number | "" | undefined): number | null {
  return value === "" || value === undefined ? null : value;
}

function nullableDate(value: string): string | null {
  return value.trim() ? value : null;
}

async function authenticatedClient(client: SupabaseClient | null): Promise<SupabaseClient> {
  if (!client) throw new Error("SUPABASE_NOT_CONFIGURED");
  const { data, error } = await client.auth.getSession();
  if (error) throw error;
  if (!data.session) throw new Error("SUPABASE_SESSION_UNAVAILABLE");
  return client;
}

function throwIfError(result: { error: unknown }) {
  if (result.error) throw result.error;
}

async function replaceTable(
  client: SupabaseClient,
  table: string,
  rows: Array<Record<string, unknown>>,
  conflict = "id,owner_id"
) {
  if (rows.length > 0) {
    throwIfError(await client.from(table).upsert(rows, { onConflict: conflict }));
  }
  const existing = await client.from(table).select("id");
  throwIfError(existing);
  const retained = new Set(rows.map((row) => String(row.id)));
  const stale = (existing.data ?? []).map((row) => String(row.id)).filter((id) => !retained.has(id));
  if (stale.length > 0) throwIfError(await client.from(table).delete().in("id", stale));
}

export function sanitizeTrackerRelationships(data: TrackerData, savedProductIds: ReadonlySet<string>): TrackerData {
  const trackerProductIds = new Set(data.inventory.map((item) => item.id));
  const materialIds = new Set(data.materials.map((item) => item.id));
  const validSavedProductId = (id: string | null | undefined): string | null =>
    typeof id === "string" && savedProductIds.has(id) ? id : null;
  const validTrackerProductId = (id: string | null | undefined): string | null =>
    typeof id === "string" && trackerProductIds.has(id) ? id : null;

  return {
    ...data,
    inventory: data.inventory.map((item) => ({
      ...item,
      savedProductId: validSavedProductId(item.savedProductId),
    })),
    materials: data.materials.map((item) => {
      const usedForProductId = validTrackerProductId(item.usedForProductId);
      return {
        ...item,
        usedForProductId,
        usedForProductName: usedForProductId ? item.usedForProductName : "",
      };
    }),
    productionRecords: data.productionRecords.map((record) => ({
      ...record,
      trackerProductId: validTrackerProductId(record.trackerProductId),
      savedProductId: validSavedProductId(record.savedProductId),
      suppliesUsed: record.suppliesUsed.filter((usage) => materialIds.has(usage.materialId)),
    })),
    sales: data.sales.map((sale) => ({
      ...sale,
      inventoryItemId: validTrackerProductId(sale.inventoryItemId),
      savedProductId: validSavedProductId(sale.savedProductId),
    })),
  };
}

export async function saveTrackerRemote(data: TrackerData, clientOverride?: SupabaseClient) {
  const client = await authenticatedClient(clientOverride ?? supabase);
  const productsResult = await client.from("products").select("id");
  throwIfError(productsResult);
  const savedProductIds = new Set((productsResult.data ?? []).map((row) => String(row.id)));
  const sanitized = sanitizeTrackerRelationships(data, savedProductIds);

  await replaceTable(client, "tracker_products", sanitized.inventory.map((item) => ({
    id: item.id,
    saved_product_id: item.savedProductId ?? null,
    name: item.name,
    quantity_made: item.quantityMade,
    quantity_sold: item.quantitySold,
    cost_per_item: nullableNumber(item.costPerItem),
    selling_price: nullableNumber(item.sellingPrice),
    low_stock_at: nullableNumber(item.lowStockAt),
  })));

  await replaceTable(client, "inventory_materials", sanitized.materials.map((item) => ({
    id: item.id,
    name: item.name,
    quantity_available: item.quantityAvailable,
    unit_type: item.unitType,
    cost: nullableNumber(item.cost),
    supplier: item.supplier,
    used_for_product_id: item.usedForProductId,
    used_for_product_name: item.usedForProductName,
    low_stock_at: nullableNumber(item.lowStockAt),
  })));

  await replaceTable(client, "production_records", sanitized.productionRecords.map((item) => ({
    id: item.id,
    tracker_product_id: item.trackerProductId,
    saved_product_id: item.savedProductId ?? null,
    product_name: item.productName,
    quantity_made: item.quantityMade,
    produced_at: item.producedAt,
  })));

  await replaceTable(client, "production_material_usage", sanitized.productionRecords.flatMap((record) =>
    record.suppliesUsed.map((usage) => ({
      id: `${record.id}:${usage.materialId}`,
      production_record_id: record.id,
      material_id: usage.materialId,
      quantity_used: usage.quantityUsed,
    }))
  ));

  await replaceTable(client, "sales", sanitized.sales.map((item) => ({
    id: item.id,
    sale_date: nullableDate(item.date),
    product_name: item.productName,
    saved_product_id: item.savedProductId ?? null,
    tracker_product_id: item.inventoryItemId,
    quantity: item.quantity,
    price_per_unit: item.pricePerUnit,
    buyer: item.buyer ?? null,
    note: item.note,
  })));

  await replaceTable(client, "expenses", sanitized.expenses.map((item) => ({
    id: item.id,
    expense_date: nullableDate(item.date),
    name: item.name,
    amount: item.amount,
    category: item.category,
    note: item.note,
  })));

  await replaceTable(client, "goals", sanitized.goals.map((item) => ({
    id: item.id,
    name: item.name,
    goal_type: item.type,
    target: nullableNumber(item.target),
    deadline: nullableDate(item.deadline),
    unit_label: item.unitLabel ?? null,
    current_value: item.currentValue ?? null,
  })));

  await replaceTable(client, "events", sanitized.events.map((item) => ({
    id: item.id,
    name: item.name,
    event_date: nullableDate(item.date),
    location: item.location,
    expected_customers: nullableNumber(item.expectedCustomers),
    booth_fee: nullableNumber(item.boothFee),
    event_goal: item.eventGoal,
    completed: item.completed,
    units_sold: nullableNumber(item.unitsSold),
    revenue_actual: nullableNumber(item.revenueActual),
    expenses_actual: nullableNumber(item.expensesActual),
    what_went_well: item.whatWentWell,
    improvements: item.improvements,
  })));

  await replaceTable(client, "feedback", sanitized.feedback.map((item) => ({
    id: item.id,
    feedback_date: nullableDate(item.date),
    source: item.source,
    comment: item.comment,
    category: item.category,
  })));
}

export function enqueueTrackerSync(data: TrackerData) {
  if (!supabase) {
    markPersistenceLocal();
    return;
  }
  markPersistenceSaving();
  const key = "tracker";
  const previous = trackerQueues.get(key) ?? Promise.resolve();
  const next = previous
    .catch(() => undefined)
    .then(async () => {
      await withPersistenceRetry(() => saveTrackerRemote(data), ({ error, retryCount, delayMs }) => {
        markPersistenceRetrying(error, retryCount, delayMs);
      });
      markTrackerCacheSynced();
    })
    .then(markPersistenceSaved)
    .catch(markPersistencePaused)
    .finally(() => {
      if (trackerQueues.get(key) === next) trackerQueues.delete(key);
    });
  trackerQueues.set(key, next);
}

export async function loadTrackerRemote(clientOverride?: SupabaseClient): Promise<TrackerData> {
  const client = await authenticatedClient(clientOverride ?? supabase);
  const tableNames = [
    "tracker_products", "inventory_materials", "production_records",
    "production_material_usage", "sales", "expenses", "goals", "events", "feedback",
  ] as const;
  const results = await Promise.all(tableNames.map((table) => client.from(table).select("*")));
  results.forEach(throwIfError);
  const byTable = Object.fromEntries(tableNames.map((table, index) => [table, results[index].data ?? []])) as Record<string, Array<Record<string, unknown>>>;
  const usages = byTable.production_material_usage;

  return {
    inventory: byTable.tracker_products.map((row) => ({
      id: String(row.id),
      savedProductId: row.saved_product_id ? String(row.saved_product_id) : null,
      name: String(row.name ?? ""),
      quantityMade: Number(row.quantity_made) || 0,
      quantitySold: Number(row.quantity_sold) || 0,
      costPerItem: row.cost_per_item == null ? "" : Number(row.cost_per_item),
      sellingPrice: row.selling_price == null ? "" : Number(row.selling_price),
      lowStockAt: row.low_stock_at == null ? "" : Number(row.low_stock_at),
    })),
    materials: byTable.inventory_materials.map((row) => ({
      id: String(row.id),
      name: String(row.name ?? ""),
      quantityAvailable: Number(row.quantity_available) || 0,
      unitType: String(row.unit_type ?? "pieces"),
      cost: row.cost == null ? "" : Number(row.cost),
      supplier: String(row.supplier ?? ""),
      usedForProductId: row.used_for_product_id ? String(row.used_for_product_id) : null,
      usedForProductName: String(row.used_for_product_name ?? ""),
      lowStockAt: row.low_stock_at == null ? "" : Number(row.low_stock_at),
    })),
    productionRecords: byTable.production_records.map((row) => ({
      id: String(row.id),
      producedAt: String(row.produced_at),
      trackerProductId: row.tracker_product_id ? String(row.tracker_product_id) : null,
      savedProductId: row.saved_product_id ? String(row.saved_product_id) : null,
      productName: String(row.product_name ?? ""),
      quantityMade: Number(row.quantity_made) || 0,
      suppliesUsed: usages.filter((usage) => usage.production_record_id === row.id).map((usage) => ({
        materialId: String(usage.material_id),
        quantityUsed: Number(usage.quantity_used) || 0,
      })),
    })),
    sales: byTable.sales.map((row) => ({
      id: String(row.id), date: String(row.sale_date ?? ""), productName: String(row.product_name ?? ""),
      savedProductId: row.saved_product_id ? String(row.saved_product_id) : null,
      inventoryItemId: row.tracker_product_id ? String(row.tracker_product_id) : null,
      quantity: Number(row.quantity), pricePerUnit: Number(row.price_per_unit),
      buyer: row.buyer ? String(row.buyer) : undefined, note: String(row.note ?? ""),
    })),
    expenses: byTable.expenses.map((row) => ({
      id: String(row.id), date: String(row.expense_date ?? ""), name: String(row.name ?? ""),
      amount: Number(row.amount), category: String(row.category) as TrackerData["expenses"][number]["category"], note: String(row.note ?? ""),
    })),
    goals: byTable.goals.map((row) => ({
      id: String(row.id), name: String(row.name ?? ""), type: String(row.goal_type) as GoalType,
      target: row.target == null ? "" : Number(row.target), deadline: String(row.deadline ?? ""),
      unitLabel: row.unit_label ? String(row.unit_label) : undefined,
      currentValue: row.current_value == null ? undefined : Number(row.current_value),
    })),
    events: byTable.events.map((row) => ({
      id: String(row.id), name: String(row.name ?? ""), date: String(row.event_date ?? ""), location: String(row.location ?? ""),
      expectedCustomers: row.expected_customers == null ? "" : Number(row.expected_customers),
      boothFee: row.booth_fee == null ? "" : Number(row.booth_fee), eventGoal: String(row.event_goal ?? ""),
      completed: Boolean(row.completed), unitsSold: row.units_sold == null ? "" : Number(row.units_sold),
      revenueActual: row.revenue_actual == null ? "" : Number(row.revenue_actual),
      expensesActual: row.expenses_actual == null ? "" : Number(row.expenses_actual),
      whatWentWell: String(row.what_went_well ?? ""), improvements: String(row.improvements ?? ""),
    })),
    feedback: byTable.feedback.map((row) => ({
      id: String(row.id), date: String(row.feedback_date ?? ""), source: String(row.source ?? ""),
      comment: String(row.comment ?? ""), category: String(row.category) as FeedbackCategory,
    })),
  };
}
