import { describe, expect, it } from "vitest";
import { buildGuestImport, type PendingGuestImport } from "@/lib/guest-import";
import type { TrackerData } from "@/context/TrackerContext";

const emptyTracker: TrackerData = { inventory: [], materials: [], sales: [], expenses: [], events: [], goals: [], feedback: [], productionRecords: [] };

describe("guest account import", () => {
  it("remaps IDs and repairs tracker relationships", () => {
    const snapshot: PendingGuestImport = {
      importId: "12345678-aaaa-bbbb-cccc-123456789012",
      sourceUserId: "guest-user",
      createdAt: new Date().toISOString(),
      appState: null,
      sidecars: {},
      savedProducts: [{
        id: "product-1", createdAt: "2026-01-01", updatedAt: "2026-01-01", journeyMode: "create",
        productInfo: { id: "info-1", productName: "Bracelet", productDescription: "", targetCustomer: "", specialFeature: "", category: "", currentChallenge: "", improvementGoal: "", inspiration: "" },
        fixedCosts: [], variableCosts: [], pricing: { sellingPrice: 5, unitsPerMonth: 10 },
        summary: { sellingPrice: 5, costPerUnit: 1, profitPerUnit: 4, monthlyRevenue: 50, monthlyProfit: 40, profitMargin: 80, breakEvenUnits: 1 },
      }],
      tracker: {
        ...emptyTracker,
        inventory: [{ id: "inv-1", savedProductId: "product-1", name: "Bracelet", quantityMade: 5, quantitySold: 0, costPerItem: 1, sellingPrice: 5 }],
        sales: [{ id: "sale-1", date: "2026-08-01", productName: "Bracelet", savedProductId: "product-1", inventoryItemId: "inv-1", quantity: 1, pricePerUnit: 5, note: "" }],
      },
    };

    const result = buildGuestImport(snapshot, "account-user", [], emptyTracker, true);
    expect(result.imported).toBe(true);
    expect(result.products[0].id).not.toBe("product-1");
    expect(result.tracker.inventory[0].savedProductId).toBe(result.products[0].id);
    expect(result.tracker.sales[0].inventoryItemId).toBe(result.tracker.inventory[0].id);
    expect(result.tracker.sales[0].savedProductId).toBe(result.products[0].id);
  });
});
