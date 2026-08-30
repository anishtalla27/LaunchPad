import { beforeEach, describe, expect, it } from "vitest";
import type { AppState } from "@/context/AppStateContext";
import {
  SAVED_PRODUCTS_STORAGE_KEY,
  getSavedProductStatus,
  readSavedProducts,
  saveCurrentProduct,
} from "@/lib/saved-products";

function makeState(overrides: Partial<AppState> = {}): AppState {
  return {
    journeyMode: "create",
    activeSavedProductId: null,
    productInfo: {
      id: "product-novaknots",
      productName: "NovaKnots",
      productDescription: "Glow-in-the-dark friendship bracelets.",
      targetCustomer: "Kids ages 8-12",
      specialFeature: "Glows in the dark",
      category: "Accessories",
      currentChallenge: "",
      improvementGoal: "",
      inspiration: "",
    },
    fixedCosts: [
      { id: "fc-1", name: "Craft table fee", totalCost: 9, type: "monthly", monthsOfUse: "", category: "Rent" },
    ],
    variableCosts: [
      { id: "vc-1", name: "Glow cord", pricePerPack: 6, unitsPerPack: 20, unitsPerProduct: 2, category: "Materials" },
    ],
    pricing: { sellingPrice: 8.25, unitsPerMonth: 52 },
    ...overrides,
  };
}

// Regression test for the reported bug: clicking "Open / Edit" opened a blank
// setup flow instead of the saved product's data. This exercises the full
// save -> reopen -> edit -> save -> reopen cycle at the persistence layer.
describe("saved product persistence round trip", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("saves a new product under a stable id", () => {
    const state = makeState();
    const saved = saveCurrentProduct(state);

    expect(saved).not.toBeNull();
    expect(saved!.productInfo.productName).toBe("NovaKnots");

    const products = readSavedProducts();
    expect(products).toHaveLength(1);
    expect(products[0].id).toBe(saved!.id);
  });

  it("reopens with the complete saved state: product info, costs, pricing, and summary", () => {
    const state = makeState();
    const saved = saveCurrentProduct(state)!;

    const [reopened] = readSavedProducts();
    expect(reopened.id).toBe(saved.id);
    expect(reopened.productInfo).toEqual(state.productInfo);
    expect(reopened.fixedCosts).toEqual(state.fixedCosts);
    expect(reopened.variableCosts).toEqual(state.variableCosts);
    expect(reopened.pricing).toEqual(state.pricing);
    expect(reopened.summary.sellingPrice).toBe(8.25);
    expect(reopened.summary.monthlyRevenue).toBeCloseTo(8.25 * 52);
  });

  it("editing and re-saving with the same id updates in place without duplicating", () => {
    const state = makeState();
    const saved = saveCurrentProduct(state)!;

    const editedState = makeState({
      activeSavedProductId: saved.id,
      pricing: { sellingPrice: 9.5, unitsPerMonth: 52 },
    });
    const resaved = saveCurrentProduct(editedState, { existingId: saved.id })!;

    expect(resaved.id).toBe(saved.id);

    const products = readSavedProducts();
    expect(products).toHaveLength(1);
    expect(products[0].pricing.sellingPrice).toBe(9.5);
    expect(products[0].createdAt).toBe(saved.createdAt);
  });

  it("reopening after the edit reflects the updated value", () => {
    const state = makeState();
    const saved = saveCurrentProduct(state)!;
    saveCurrentProduct(
      makeState({ activeSavedProductId: saved.id, pricing: { sellingPrice: 9.5, unitsPerMonth: 52 } }),
      { existingId: saved.id }
    );

    const [reopened] = readSavedProducts();
    expect(reopened.pricing.sellingPrice).toBe(9.5);
    expect(reopened.summary.sellingPrice).toBe(9.5);
  });

  it("persists to localStorage under the documented key", () => {
    saveCurrentProduct(makeState());
    const raw = window.localStorage.getItem(SAVED_PRODUCTS_STORAGE_KEY);
    expect(raw).toBeTruthy();
    expect(JSON.parse(raw!)).toHaveLength(1);
  });

  it("does not label a saved plan profitable while any cost row is incomplete", () => {
    const saved = saveCurrentProduct(makeState({
      fixedCosts: [
        { id: "fc-1", name: "Table fee", totalCost: 9, type: "monthly", monthsOfUse: "", category: "Rent" },
        { id: "fc-blank", name: "", totalCost: "", type: "monthly", monthsOfUse: "", category: "Other" },
      ],
    }))!;

    expect(getSavedProductStatus(saved)).toBe("Missing costs");
  });
});
