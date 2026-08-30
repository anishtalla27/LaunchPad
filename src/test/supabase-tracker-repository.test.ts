import { describe, expect, it } from "vitest";
import type { TrackerData } from "@/context/TrackerContext";
import { sanitizeTrackerRelationships, saveTrackerRemote } from "@/lib/supabase/tracker-repository";
import { FakeSupabase } from "@/test/supabase-fake";

function trackerWithLegacyDanglingLinks(): TrackerData {
  return {
    inventory: [
      { id: "inventory-valid", savedProductId: "product-valid", name: "Bracelet", quantityMade: 4, quantitySold: 1, costPerItem: 1, sellingPrice: 6, lowStockAt: 1 },
      { id: "inventory-unlinked", savedProductId: "product-missing", name: "Charm", quantityMade: 2, quantitySold: 0, costPerItem: 1, sellingPrice: 4, lowStockAt: 1 },
    ],
    materials: [
      { id: "material-valid", name: "Cord", quantityAvailable: 10, unitType: "yards", cost: 5, supplier: "", usedForProductId: "inventory-valid", usedForProductName: "Bracelet", lowStockAt: 2 },
      { id: "material-unlinked", name: "Tags", quantityAvailable: 4, unitType: "pieces", cost: 2, supplier: "", usedForProductId: "inventory-missing", usedForProductName: "Missing", lowStockAt: 1 },
    ],
    productionRecords: [
      { id: "production-1", producedAt: "2026-08-12T12:00:00.000Z", trackerProductId: "inventory-missing", savedProductId: "product-missing", productName: "Legacy", quantityMade: 1, suppliesUsed: [{ materialId: "material-valid", quantityUsed: 1 }, { materialId: "material-missing", quantityUsed: 1 }] },
    ],
    sales: [
      { id: "sale-1", date: "2026-08-12", productName: "Legacy", savedProductId: "product-missing", inventoryItemId: "inventory-missing", quantity: 1, pricePerUnit: 5, note: "" },
    ],
    expenses: [],
    goals: [],
    events: [],
    feedback: [],
  };
}

describe("tracker relationship persistence", () => {
  it("clears legacy dangling links while preserving valid relationships", () => {
    const sanitized = sanitizeTrackerRelationships(trackerWithLegacyDanglingLinks(), new Set(["product-valid"]));

    expect(sanitized.inventory[0].savedProductId).toBe("product-valid");
    expect(sanitized.inventory[1].savedProductId).toBeNull();
    expect(sanitized.materials[1]).toMatchObject({ usedForProductId: null, usedForProductName: "" });
    expect(sanitized.productionRecords[0]).toMatchObject({ trackerProductId: null, savedProductId: null });
    expect(sanitized.productionRecords[0].suppliesUsed).toEqual([{ materialId: "material-valid", quantityUsed: 1 }]);
    expect(sanitized.sales[0]).toMatchObject({ inventoryItemId: null, savedProductId: null });
  });

  it("never writes a material-usage row for a missing material", async () => {
    const fake = new FakeSupabase();
    fake.tables.set("products", [{ id: "product-valid", owner_id: fake.userId }]);

    await saveTrackerRemote(trackerWithLegacyDanglingLinks(), fake.asClient());

    expect(fake.tables.get("production_material_usage")).toEqual([
      expect.objectContaining({ material_id: "material-valid", owner_id: fake.userId }),
    ]);
    expect(fake.tables.get("tracker_products")?.find((row) => row.id === "inventory-unlinked")?.saved_product_id).toBeNull();
  });
});
