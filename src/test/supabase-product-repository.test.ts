import { beforeEach, describe, expect, it } from "vitest";
import type { AppState } from "@/context/AppStateContext";
import { calculateSavedProductSummary, saveCurrentProduct, type SavedProduct } from "@/lib/saved-products";
import { listProductsRemote, saveProductRemote } from "@/lib/supabase/product-repository";
import { migrateLocalStorageOnce } from "@/lib/supabase/migration";
import { FakeSupabase } from "@/test/supabase-fake";

function makeState(): AppState {
  return {
    journeyMode: "create",
    activeSavedProductId: "product-one",
    productInfo: {
      id: "info-one", productName: "Bracelets", productDescription: "Colorful bracelets",
      targetCustomer: "Friends", specialFeature: "Custom colors", category: "Crafts",
      currentChallenge: "", improvementGoal: "", inspiration: "Summer",
    },
    fixedCosts: [{ id: "fixed-one", name: "Tools", totalCost: 12, type: "one-time", monthsOfUse: 6, category: "Equipment" }],
    variableCosts: [{ id: "variable-one", name: "Thread", pricePerPack: 5, unitsPerPack: 10, unitsPerProduct: 2, category: "Materials" }],
    pricing: { sellingPrice: 6, unitsPerMonth: 20 },
    improvementDraft: { currentProblem: "", currentPrice: "", currentCosts: "", proposedChange: "", expectedBenefit: "" },
  };
}

function makeProduct(): SavedProduct {
  const state = makeState();
  return {
    id: "product-one", createdAt: "2026-07-15T12:00:00.000Z", updatedAt: "2026-07-15T12:00:00.000Z",
    journeyMode: state.journeyMode, productInfo: state.productInfo, fixedCosts: state.fixedCosts,
    variableCosts: state.variableCosts, pricing: state.pricing, improvementDraft: state.improvementDraft,
    summary: calculateSavedProductSummary(state),
  };
}

beforeEach(() => window.localStorage.clear());

describe("Supabase product persistence", () => {
  it("saves, reopens, edits, and re-saves the same stable product without duplication", async () => {
    const fake = new FakeSupabase();
    const product = makeProduct();
    await saveProductRemote(product, fake.asClient());
    await saveProductRemote({
      ...product,
      updatedAt: "2026-07-15T13:00:00.000Z",
      productInfo: { ...product.productInfo, productName: "Better Bracelets" },
    }, fake.asClient());

    const reopened = await listProductsRemote(fake.asClient());
    expect(reopened).toHaveLength(1);
    expect(reopened[0].id).toBe("product-one");
    expect(reopened[0].productInfo.productName).toBe("Better Bracelets");
    expect(reopened[0].fixedCosts).toEqual(product.fixedCosts);
  });

  it("imports localStorage only once and retries through stable upserts", async () => {
    const fake = new FakeSupabase();
    const product = makeProduct();
    window.localStorage.setItem("launchpad_saved_products_v1", JSON.stringify([product]));
    window.localStorage.setItem("launchpad_app_state_v1", JSON.stringify(makeState()));
    window.localStorage.setItem("launchpad_tracker_v1", JSON.stringify({}));

    const first = await migrateLocalStorageOnce(fake.asClient(), fake.userId);
    const second = await migrateLocalStorageOnce(fake.asClient(), fake.userId);

    expect(first).toEqual({ migrated: true, productCount: 1 });
    expect(second).toEqual({ migrated: false, productCount: 0 });
    expect(fake.tables.get("products")).toHaveLength(1);
    expect(fake.tables.get("user_data_migrations")).toHaveLength(1);
  });

  it("allows a duplicated product to retain copied cost IDs without overwriting the source", async () => {
    const fake = new FakeSupabase();
    const source = makeProduct();
    const duplicate: SavedProduct = {
      ...source,
      id: "product-two",
      productInfo: { ...source.productInfo, id: "info-two", productName: "Bracelets Copy" },
    };
    await saveProductRemote(source, fake.asClient());
    await saveProductRemote(duplicate, fake.asClient());

    const products = await listProductsRemote(fake.asClient());
    expect(products).toHaveLength(2);
    expect(fake.tables.get("fixed_costs")).toHaveLength(2);
    expect(products.every((product) => product.fixedCosts[0].id === "fixed-one")).toBe(true);
  });

  it("keeps a complete local recovery copy when cloud persistence is unavailable", () => {
    const saved = saveCurrentProduct(makeState());
    expect(saved).not.toBeNull();
    const cached = JSON.parse(window.localStorage.getItem("launchpad_saved_products_v1") ?? "[]") as SavedProduct[];
    expect(cached).toHaveLength(1);
    expect(cached[0].productInfo.productName).toBe("Bracelets");
  });
});
