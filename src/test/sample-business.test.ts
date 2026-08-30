import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TrackerData } from "@/context/TrackerContext";
import {
  buildSampleSavedProducts,
  buildSampleTrackerData,
  isSampleBusinessId,
  mergeSampleSavedProducts,
  mergeSampleTrackerData,
  SAMPLE_NAMESPACE_STORAGE_KEY,
  namespaceSampleIds,
  sampleNamespace,
} from "@/lib/sample-business";
import { setActiveStorageScope, storageGetItem } from "@/lib/identity-storage";

const REFERENCE_DATE = "2026-08-02";

function existingTracker(): TrackerData {
  return {
    inventory: [{ id: "real-inventory", name: "My real product", quantityMade: 3, quantitySold: 1, costPerItem: 2, sellingPrice: 7, lowStockAt: 1 }],
    materials: [],
    sales: [],
    expenses: [],
    goals: [],
    productionRecords: [],
    events: [{ id: "legacy-event", name: "Saved fair", date: "2026-07-01", location: "Park", expectedCustomers: "", boothFee: "", eventGoal: "", completed: false, unitsSold: "", revenueActual: "", expensesActual: "", whatWentWell: "", improvements: "" }],
    feedback: [{ id: "legacy-feedback", date: "2026-07-02", source: "Customer", comment: "Nice colors", category: "Loved it" }],
  };
}

describe("sample business fixture", () => {
  it("builds the complete linked sample business", () => {
    const products = buildSampleSavedProducts(REFERENCE_DATE);
    const tracker = buildSampleTrackerData(REFERENCE_DATE);

    expect(products).toHaveLength(4);
    expect(tracker.inventory).toHaveLength(4);
    expect(tracker.materials).toHaveLength(3);
    expect(tracker.productionRecords).toHaveLength(4);
    expect(tracker.sales).toHaveLength(12);
    expect(tracker.expenses).toHaveLength(5);
    expect(tracker.goals).toHaveLength(3);

    const productIds = new Set(products.map((product) => product.id));
    const inventoryIds = new Set(tracker.inventory.map((item) => item.id));
    for (const sale of tracker.sales) {
      expect(productIds.has(sale.savedProductId ?? "")).toBe(true);
      expect(inventoryIds.has(sale.inventoryItemId ?? "")).toBe(true);
    }
    for (const item of tracker.inventory) {
      const unitsSold = tracker.sales
        .filter((sale) => sale.inventoryItemId === item.id)
        .reduce((sum, sale) => sum + sale.quantity, 0);
      expect(item.quantitySold).toBe(unitsSold);
    }
  });

  it("preserves real and legacy records while replacing old sample records", () => {
    const current = existingTracker();
    current.inventory.push({ id: "sample-inventory-old", name: "Old sample", quantityMade: 99, quantitySold: 0, costPerItem: 1, sellingPrice: 2, lowStockAt: 1 });

    const merged = mergeSampleTrackerData(current, buildSampleTrackerData(REFERENCE_DATE));

    expect(merged.inventory.some((item) => item.id === "real-inventory")).toBe(true);
    expect(merged.inventory.some((item) => item.id === "sample-inventory-old")).toBe(false);
    expect(merged.events).toEqual(current.events);
    expect(merged.feedback).toEqual(current.feedback);
  });

  it("is idempotent across repeated tracker and saved-product merges", () => {
    const sampleTracker = buildSampleTrackerData(REFERENCE_DATE);
    const once = mergeSampleTrackerData(existingTracker(), sampleTracker);
    const twice = mergeSampleTrackerData(once, sampleTracker);
    const sampleProducts = buildSampleSavedProducts(REFERENCE_DATE);
    const realProduct = { ...sampleProducts[0], id: "real-saved-product" };
    const mergedProducts = mergeSampleSavedProducts(mergeSampleSavedProducts([realProduct], sampleProducts), sampleProducts);

    expect(twice).toEqual(once);
    expect(new Set(twice.sales.map((sale) => sale.id)).size).toBe(twice.sales.length);
    expect(mergedProducts).toHaveLength(5);
    expect(mergedProducts.filter((product) => product.id === "real-saved-product")).toHaveLength(1);
  });
});

// Regression: the sample records used to ship globally fixed primary keys
// ("sample-saved-bracelets"). Because those ids are also the cloud primary keys,
// the second user to save the sample hit another owner's row, row-level security
// rejected the whole snapshot, and the user's own tracker records stopped syncing.
describe("sample business cloud-id safety", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("gives each identity its own sample record ids", () => {
    setActiveStorageScope("user:alice");
    const alice = buildSampleTrackerData(REFERENCE_DATE);
    const aliceProducts = buildSampleSavedProducts(REFERENCE_DATE);

    setActiveStorageScope("user:bruno");
    const bruno = buildSampleTrackerData(REFERENCE_DATE);
    const brunoProducts = buildSampleSavedProducts(REFERENCE_DATE);

    const aliceIds = [
      ...alice.inventory.map((item) => item.id),
      ...alice.expenses.map((item) => item.id),
      ...alice.goals.map((item) => item.id),
      ...aliceProducts.map((item) => item.id),
    ];
    const brunoIds = new Set([
      ...bruno.inventory.map((item) => item.id),
      ...bruno.expenses.map((item) => item.id),
      ...bruno.goals.map((item) => item.id),
      ...brunoProducts.map((item) => item.id),
    ]);

    expect(aliceIds.length).toBeGreaterThan(0);
    for (const id of aliceIds) {
      expect(brunoIds.has(id)).toBe(false);
    }
  });

  it("keeps ids stable for the same identity so re-loading the sample stays idempotent", () => {
    setActiveStorageScope("user:alice");
    const first = buildSampleTrackerData(REFERENCE_DATE);
    const second = buildSampleTrackerData(REFERENCE_DATE);

    expect(second.inventory.map((item) => item.id)).toEqual(first.inventory.map((item) => item.id));
    expect(storageGetItem(SAMPLE_NAMESPACE_STORAGE_KEY)).toBeTruthy();
  });

  it("keeps every sample cross-reference pointing at the namespaced record", () => {
    setActiveStorageScope("user:alice");
    const tracker = buildSampleTrackerData(REFERENCE_DATE);
    const inventoryIds = new Set(tracker.inventory.map((item) => item.id));
    const materialIds = new Set(tracker.materials.map((item) => item.id));

    for (const sale of tracker.sales) {
      expect(inventoryIds.has(sale.inventoryItemId ?? "")).toBe(true);
    }
    for (const record of tracker.productionRecords) {
      expect(inventoryIds.has(record.trackerProductId ?? "")).toBe(true);
      for (const supply of record.suppliesUsed) {
        expect(materialIds.has(supply.materialId)).toBe(true);
      }
    }
    for (const material of tracker.materials) {
      expect(inventoryIds.has(material.usedForProductId ?? "")).toBe(true);
    }
  });

  it("still recognises namespaced ids as sample records so merges replace them", () => {
    setActiveStorageScope("user:alice");
    const tracker = buildSampleTrackerData(REFERENCE_DATE);
    for (const item of tracker.inventory) {
      expect(isSampleBusinessId(item.id)).toBe(true);
    }

    const merged = mergeSampleTrackerData(
      { ...existingTracker(), inventory: [...existingTracker().inventory, ...tracker.inventory] },
      tracker
    );
    expect(merged.inventory.filter((item) => isSampleBusinessId(item.id))).toHaveLength(tracker.inventory.length);
    expect(merged.inventory.some((item) => item.id === "real-inventory")).toBe(true);
  });

  it("leaves non-sample ids and human text untouched", () => {
    const result = namespaceSampleIds(
      { id: "real-inventory", note: "Sold at the sample fair", child: { id: "sample-goal-revenue" } },
      "abc123"
    );
    expect(result.id).toBe("real-inventory");
    expect(result.note).toBe("Sold at the sample fair");
    expect(result.child.id).toBe("sample-goal-revenue-abc123");
  });

  it("uses a stable random session namespace when browser storage is unavailable", () => {
    const getItem = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("Storage blocked", "SecurityError");
    });
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Storage blocked", "SecurityError");
    });

    const first = sampleNamespace();
    const second = sampleNamespace();

    expect(first).toBe(second);
    expect(first).not.toBe("local");
    expect(first.length).toBeGreaterThan(8);
    getItem.mockRestore();
    setItem.mockRestore();
  });
});
