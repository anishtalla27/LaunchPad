import { useEffect } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { act, render } from "@testing-library/react";
import { isValidCountableQuantity } from "@/lib/tracker-validation";
import { TrackerProvider, useTracker } from "@/context/TrackerContext";

type TrackerContextValue = ReturnType<typeof useTracker>;

function captureTracker() {
  const trackerRef: { current: TrackerContextValue | null } = { current: null };
  function Capture() {
    const tracker = useTracker();
    useEffect(() => {
      trackerRef.current = tracker;
    });
    return null;
  }
  render(
    <TrackerProvider>
      <Capture />
    </TrackerProvider>
  );
  return trackerRef;
}

describe("isValidCountableQuantity", () => {
  it("accepts positive whole numbers only", () => {
    expect(isValidCountableQuantity(1)).toBe(true);
    expect(isValidCountableQuantity(25)).toBe(true);
    expect(isValidCountableQuantity(1.5)).toBe(false);
    expect(isValidCountableQuantity(0)).toBe(false);
    expect(isValidCountableQuantity(-2)).toBe(false);
    expect(isValidCountableQuantity(NaN)).toBe(false);
  });
});

describe("inventory data-layer validation", () => {
  beforeEach(() => window.localStorage.clear());

  it("rejects negative, fractional, and non-finite inventory values", () => {
    const tracker = captureTracker();
    act(() => {
      tracker.current!.addInventoryItem({
        name: "Bad stock",
        quantityMade: -2,
        costPerItem: -1,
        sellingPrice: Number.NaN,
        lowStockAt: 1.5,
      });
    });
    expect(tracker.current!.data.inventory).toHaveLength(0);
  });

  it("accepts zero stock with optional non-negative prices", () => {
    const tracker = captureTracker();
    act(() => {
      tracker.current!.addInventoryItem({
        name: "Valid stock",
        quantityMade: 0,
        costPerItem: "",
        sellingPrice: 0,
        lowStockAt: 0,
      });
    });
    expect(tracker.current!.data.inventory).toHaveLength(1);
  });

  it("clears material links when their inventory product is deleted", () => {
    const tracker = captureTracker();
    act(() => {
      tracker.current!.addInventoryItem({
        name: "Glow Bracelet",
        quantityMade: 2,
        costPerItem: 1,
        sellingPrice: 5,
      });
    });
    const inventoryItemId = tracker.current!.data.inventory[0].id;
    act(() => {
      tracker.current!.buySupplies({
        date: "2026-07-15",
        name: "Glow cord",
        quantityAdded: 20,
        unitType: "pieces",
        cost: 8,
        supplier: "",
        usedForProductId: inventoryItemId,
        usedForProductName: "Glow Bracelet",
      });
      tracker.current!.deleteInventoryItem(inventoryItemId);
    });

    expect(tracker.current!.data.materials[0]).toMatchObject({
      usedForProductId: null,
      usedForProductName: "",
    });
  });
});

// Regression tests for QA report H5: producing with more material than exists.
describe("makeProduct material-availability guard (H5)", () => {
  beforeEach(() => window.localStorage.clear());

  it("blocks production that uses more material than is available", () => {
    const tracker = captureTracker();
    act(() => {
      tracker.current!.buySupplies({
        date: "2026-07-15",
        name: "Glow cord",
        quantityAdded: 25,
        unitType: "pieces",
        cost: 10,
        supplier: "",
      });
    });
    const materialId = tracker.current!.data.materials[0].id;

    act(() => {
      tracker.current!.makeProduct({
        productName: "Glow Bracelet",
        quantityMade: 5,
        suppliesUsed: [{ materialId, quantityUsed: 30 }],
      });
    });

    // Nothing made, and material stock is untouched (not clamped to zero).
    expect(tracker.current!.data.inventory).toHaveLength(0);
    expect(tracker.current!.data.materials[0].quantityAvailable).toBe(25);
  });

  it("allows production within available material and subtracts it", () => {
    const tracker = captureTracker();
    act(() => {
      tracker.current!.buySupplies({
        date: "2026-07-15",
        name: "Glow cord",
        quantityAdded: 25,
        unitType: "pieces",
        cost: 10,
        supplier: "",
      });
    });
    const materialId = tracker.current!.data.materials[0].id;

    act(() => {
      tracker.current!.makeProduct({
        productName: "Glow Bracelet",
        quantityMade: 5,
        suppliesUsed: [{ materialId, quantityUsed: 20 }],
      });
    });

    expect(tracker.current!.data.inventory).toHaveLength(1);
    expect(tracker.current!.data.inventory[0].quantityMade).toBe(5);
    expect(tracker.current!.data.materials[0].quantityAvailable).toBe(5);
  });

  it("removes deleted materials from historical production references", () => {
    const tracker = captureTracker();
    act(() => {
      tracker.current!.buySupplies({
        date: "2026-07-15",
        name: "Glow cord",
        quantityAdded: 25,
        unitType: "pieces",
        cost: 10,
        supplier: "",
      });
    });
    const materialId = tracker.current!.data.materials[0].id;
    act(() => {
      tracker.current!.makeProduct({
        productName: "Glow Bracelet",
        quantityMade: 5,
        suppliesUsed: [{ materialId, quantityUsed: 20 }],
      });
      tracker.current!.deleteMaterialItem(materialId);
    });

    expect(tracker.current!.data.materials).toHaveLength(0);
    expect(tracker.current!.data.productionRecords[0].suppliesUsed).toEqual([]);
  });
});

// Regression tests for QA report H6: fractional quantities for countable products.
describe("addSale integer-quantity guard (H6)", () => {
  beforeEach(() => window.localStorage.clear());

  function seedInventory(tracker: { current: TrackerContextValue | null }) {
    act(() => {
      tracker.current!.addInventoryItem({
        name: "NovaKnots",
        quantityMade: 20,
        costPerItem: 1,
        sellingPrice: 8,
      });
    });
    return tracker.current!.data.inventory[0].id;
  }

  it("rejects a fractional quantity for an inventory-backed product", () => {
    const tracker = captureTracker();
    const inventoryItemId = seedInventory(tracker);

    act(() => {
      tracker.current!.addSale({
        date: "2026-07-15",
        productName: "NovaKnots",
        inventoryItemId,
        quantity: 1.5,
        pricePerUnit: 8,
        note: "",
      });
    });

    expect(tracker.current!.data.sales).toHaveLength(0);
    expect(tracker.current!.data.inventory[0].quantitySold).toBe(0);
  });

  it("accepts a whole-number quantity for an inventory-backed product", () => {
    const tracker = captureTracker();
    const inventoryItemId = seedInventory(tracker);

    act(() => {
      tracker.current!.addSale({
        date: "2026-07-15",
        productName: "NovaKnots",
        inventoryItemId,
        quantity: 2,
        pricePerUnit: 8,
        note: "",
      });
    });

    expect(tracker.current!.data.sales).toHaveLength(1);
    expect(tracker.current!.data.inventory[0].quantitySold).toBe(2);
  });

  it("rejects zero or negative quantities regardless of product type", () => {
    const tracker = captureTracker();

    act(() => {
      tracker.current!.addSale({
        date: "2026-07-15",
        productName: "Custom order",
        inventoryItemId: null,
        quantity: 0,
        pricePerUnit: 8,
        note: "",
      });
    });

    expect(tracker.current!.data.sales).toHaveLength(0);
  });
});
