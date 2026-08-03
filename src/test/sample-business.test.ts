import { describe, expect, it } from "vitest";
import type { TrackerData } from "@/context/TrackerContext";
import {
  buildSampleSavedProducts,
  buildSampleTrackerData,
  mergeSampleSavedProducts,
  mergeSampleTrackerData,
} from "@/lib/sample-business";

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
