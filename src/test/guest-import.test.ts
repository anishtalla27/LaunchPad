import { describe, expect, it } from "vitest";
import { buildGuestImport, type PendingGuestImport } from "@/lib/guest-import";
import type { TrackerData } from "@/context/TrackerContext";

const emptyTracker: TrackerData = { inventory: [], materials: [], sales: [], expenses: [], events: [], goals: [], feedback: [], productionRecords: [] };

describe("guest account import", () => {
  it("skips an active draft already represented by an identical saved plan", () => {
    const improvementDraft = { currentProblem: "", currentPrice: "" as const, currentCosts: "" as const, proposedChange: "", expectedBenefit: "" };
    const savedProduct = {
      id: "saved-bracelet",
      createdAt: "2026-08-12T10:00:00.000Z",
      updatedAt: "2026-08-12T10:00:00.000Z",
      journeyMode: "create" as const,
      productInfo: { id: "saved-info", productName: "Sunshine Friendship Bracelets", productDescription: "Colorful bracelets for friends", targetCustomer: "Students", specialFeature: "Custom colors", category: "Physical Product", currentChallenge: "", improvementGoal: "", inspiration: "" },
      fixedCosts: [{ id: "saved-fixed", name: "Tools", totalCost: 30, type: "one-time" as const, monthsOfUse: 10, category: "Equipment" as const }],
      variableCosts: [{ id: "saved-variable", name: "Beads", pricePerPack: 5, unitsPerPack: 100, unitsPerProduct: 12, category: "Materials" as const }],
      pricing: { sellingPrice: 6, unitsPerMonth: 20 },
      summary: { sellingPrice: 6, costPerUnit: 1, profitPerUnit: 5, monthlyRevenue: 120, monthlyProfit: 100, profitMargin: 83.3, breakEvenUnits: 1 },
      improvementDraft,
    };
    const snapshot: PendingGuestImport = {
      importId: "semantic-aaaa-bbbb-cccc-123456789012",
      sourceUserId: "guest-user",
      createdAt: new Date().toISOString(),
      savedProducts: [savedProduct],
      tracker: null,
      sidecars: {},
      appState: {
        journeyMode: "create",
        activeSavedProductId: null,
        productInfo: { ...savedProduct.productInfo, id: "draft-info" },
        fixedCosts: savedProduct.fixedCosts.map((item) => ({ ...item, id: "draft-fixed" })),
        variableCosts: savedProduct.variableCosts.map((item) => ({ ...item, id: "draft-variable" })),
        pricing: savedProduct.pricing,
        improvementDraft,
      },
    };

    const result = buildGuestImport(snapshot, "account-user", [], emptyTracker, true);
    expect(result.products).toHaveLength(1);

    snapshot.appState!.productInfo.specialFeature = "Glow-in-the-dark beads";
    const different = buildGuestImport(snapshot, "account-user", [], emptyTracker, true);
    expect(different.products).toHaveLength(2);
  });

  it("preserves a draft-only guest setup during account conversion", () => {
    const snapshot: PendingGuestImport = {
      importId: "draftonly-aaaa-bbbb-cccc-123456789012",
      sourceUserId: "guest-user",
      createdAt: new Date().toISOString(),
      savedProducts: [],
      tracker: null,
      sidecars: {},
      appState: {
        journeyMode: "create",
        activeSavedProductId: null,
        productInfo: { id: "info-draft", productName: "Draft cookies", productDescription: "", targetCustomer: "", specialFeature: "", category: "Food", currentChallenge: "", improvementGoal: "", inspiration: "" },
        fixedCosts: [],
        variableCosts: [],
        pricing: { sellingPrice: "", unitsPerMonth: "" },
        improvementDraft: { currentProblem: "", currentPrice: "", currentCosts: "", proposedChange: "", expectedBenefit: "" },
      },
    };

    const result = buildGuestImport(snapshot, "account-user", [], emptyTracker, false);
    expect(result.imported).toBe(true);
    expect(result.draft?.productInfo.productName).toBe("Draft cookies");
    expect(result.products).toHaveLength(0);
  });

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
        materials: [{ id: "material-1", name: "Beads", quantityAvailable: 100, unitType: "beads", cost: 5, supplier: "", usedForProductId: "inv-1", usedForProductName: "Bracelet", lowStockAt: 20 }],
        productionRecords: [{ id: "production-1", producedAt: "2026-08-01T12:00:00.000Z", trackerProductId: "inv-1", savedProductId: "product-1", productName: "Bracelet", quantityMade: 5, suppliesUsed: [{ materialId: "material-1", quantityUsed: 10 }, { materialId: "missing-material", quantityUsed: 1 }] }],
        sales: [{ id: "sale-1", date: "2026-08-01", productName: "Bracelet", savedProductId: "product-1", inventoryItemId: "inv-1", quantity: 1, pricePerUnit: 5, note: "" }],
        expenses: [{ id: "expense-1", date: "2026-08-01", name: "Table", amount: 10, category: "Booth Fee", note: "" }],
        events: [{ id: "event-1", name: "Market", date: "2026-08-02", location: "Park", expectedCustomers: "", boothFee: "", eventGoal: "", completed: false, unitsSold: "", revenueActual: "", expensesActual: "", whatWentWell: "", improvements: "" }],
        goals: [{ id: "goal-1", name: "Sell five", type: "units", target: 5, deadline: "" }],
        feedback: [{ id: "feedback-1", date: "2026-08-01", source: "Customer", comment: "Nice", category: "Loved it" }],
      },
    };

    const saved = snapshot.savedProducts[0];
    snapshot.appState = {
      journeyMode: saved.journeyMode,
      activeSavedProductId: saved.id,
      productInfo: saved.productInfo,
      fixedCosts: saved.fixedCosts,
      variableCosts: saved.variableCosts,
      pricing: saved.pricing,
      improvementDraft: saved.improvementDraft ?? { currentProblem: "", currentPrice: "", currentCosts: "", proposedChange: "", expectedBenefit: "" },
    };

    const result = buildGuestImport(snapshot, "account-user", [], emptyTracker, false);
    expect(result.imported).toBe(true);
    expect(result.products[0].id).not.toBe("product-1");
    expect(result.tracker.inventory[0].savedProductId).toBe(result.products[0].id);
    expect(result.tracker.sales[0].inventoryItemId).toBe(result.tracker.inventory[0].id);
    expect(result.tracker.sales[0].savedProductId).toBe(result.products[0].id);
    expect(result.tracker.materials[0].usedForProductId).toBe(result.tracker.inventory[0].id);
    expect(result.tracker.materials[0].usedForProductId).not.toBe(result.products[0].id);
    expect(result.tracker.productionRecords[0].trackerProductId).toBe(result.tracker.inventory[0].id);
    expect(result.tracker.productionRecords[0].savedProductId).toBe(result.products[0].id);
    expect(result.tracker.productionRecords[0].suppliesUsed).toEqual([{ materialId: result.tracker.materials[0].id, quantityUsed: 10 }]);
    expect(result.draft?.activeSavedProductId).toBe(result.products[0].id);
    for (const collection of ["inventory", "materials", "productionRecords", "sales", "expenses", "events", "goals", "feedback"] as const) {
      expect(result.tracker[collection][0].id).not.toBe(snapshot.tracker?.[collection][0].id);
      expect(result.tracker[collection][0].id).toMatch(/^import-12345678-/);
    }

    const retried = buildGuestImport(snapshot, "account-user", result.products, result.tracker, false);
    expect(retried.products).toHaveLength(result.products.length);
    for (const collection of ["inventory", "materials", "productionRecords", "sales", "expenses", "events", "goals", "feedback"] as const) {
      expect(retried.tracker[collection]).toHaveLength(result.tracker[collection].length);
      expect(new Set(retried.tracker[collection].map((item) => item.id)).size).toBe(retried.tracker[collection].length);
    }
  });
});
