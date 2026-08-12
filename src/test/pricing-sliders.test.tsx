import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AppStateProvider } from "@/context/AppStateContext";
import PricingPage from "@/pages/PricingPage";
import PricingLabPage from "@/pages/PricingLabPage";
import PricingStrategyPage from "@/pages/PricingStrategyPage";
import FixedCostsPage from "@/pages/FixedCostsPage";

const APP_STATE_STORAGE_KEY = "launchpad_app_state_v1";
const PRICING_STRATEGY_DRAFT_KEY = "launchpad_pricing_strategy_draft_v1";

function seedAppState(overrides: Record<string, unknown> = {}) {
  window.localStorage.setItem(
    APP_STATE_STORAGE_KEY,
    JSON.stringify({
      journeyMode: "create",
      activeSavedProductId: null,
      productInfo: {
        id: "product-1",
        productName: "NovaKnots",
        productDescription: "",
        targetCustomer: "",
        specialFeature: "",
        category: "",
        currentChallenge: "",
        improvementGoal: "",
        inspiration: "",
      },
      fixedCosts: [
        { id: "fc-1", name: "Craft table", totalCost: 20, type: "monthly", monthsOfUse: "", category: "Rent" },
      ],
      variableCosts: [
        { id: "vc-1", name: "Cord", pricePerPack: 6, unitsPerPack: 20, unitsPerProduct: 2, category: "Materials" },
      ],
      pricing: { sellingPrice: 8.25, unitsPerMonth: 52 },
      ...overrides,
    })
  );
}

// Regression tests for the QA report's field/slider disagreement bugs:
//   - Monthly sales: field shows 47, slider shows 46 or 51
//   - Improvement pricing: field shows 20, slider shows 21
//   - Cost-plus markup: field accepts 125.5%, slider shows 125%
// Root cause: each slider used a coarser `step` (and, for cost-plus, a lower
// `max`) than its paired number input, so the native <input type="range">
// value-sanitization algorithm silently rounded/clamped the slider away from
// the field's actual value even though both read the same React state.
describe("number input / slider synchronization", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  describe("PricingPage — selling price & units per month", () => {
    function renderPricingPage() {
      return render(
        <AppStateProvider>
          <MemoryRouter initialEntries={["/pricing"]}>
            <PricingPage />
          </MemoryRouter>
        </AppStateProvider>
      );
    }

    it("initializes both sliders to exactly their loaded field values", () => {
      seedAppState();
      renderPricingPage();

      const [priceField, unitsField] = screen.getAllByRole("spinbutton") as HTMLInputElement[];
      const priceSlider = screen.getByRole("slider", { name: /selling price slider/i }) as HTMLInputElement;
      const unitsSlider = screen.getByRole("slider", { name: /units sold per month slider/i }) as HTMLInputElement;

      expect(Number(priceField.value)).toBe(8.25);
      expect(Number(priceSlider.value)).toBe(8.25);
      expect(Number(unitsField.value)).toBe(52);
      expect(Number(unitsSlider.value)).toBe(52);
    });

    it("keeps the units field and slider on the exact same integer after typing an off-grid value like 47", () => {
      seedAppState();
      renderPricingPage();

      const [, unitsField] = screen.getAllByRole("spinbutton") as HTMLInputElement[];
      const unitsSlider = screen.getByRole("slider", { name: /units sold per month slider/i }) as HTMLInputElement;

      fireEvent.change(unitsField, { target: { value: "47" } });

      expect(Number(unitsField.value)).toBe(47);
      expect(Number(unitsSlider.value)).toBe(47);
    });

    it("keeps the selling price field and slider on the exact same cents value after typing 12.37", () => {
      seedAppState();
      renderPricingPage();

      const [priceField] = screen.getAllByRole("spinbutton") as HTMLInputElement[];
      const priceSlider = screen.getByRole("slider", { name: /selling price slider/i }) as HTMLInputElement;

      fireEvent.change(priceField, { target: { value: "12.37" } });

      expect(Number(priceField.value)).toBeCloseTo(12.37, 2);
      expect(Number(priceSlider.value)).toBeCloseTo(12.37, 2);
    });

    it("dragging the units slider updates the field to the exact same value", () => {
      seedAppState();
      renderPricingPage();

      const [, unitsField] = screen.getAllByRole("spinbutton") as HTMLInputElement[];
      const unitsSlider = screen.getByRole("slider", { name: /units sold per month slider/i }) as HTMLInputElement;

      fireEvent.change(unitsSlider, { target: { value: "75" } });

      expect(Number(unitsSlider.value)).toBe(75);
      expect(Number(unitsField.value)).toBe(75);
    });

    it("widens the slider's max instead of clamping when the field value exceeds the default slider max", () => {
      seedAppState();
      renderPricingPage();

      const [, unitsField] = screen.getAllByRole("spinbutton") as HTMLInputElement[];
      const unitsSlider = screen.getByRole("slider", { name: /units sold per month slider/i }) as HTMLInputElement;

      fireEvent.change(unitsField, { target: { value: "9000" } });

      expect(Number(unitsField.value)).toBe(9000);
      expect(Number(unitsSlider.value)).toBe(9000);
      expect(Number(unitsSlider.max)).toBeGreaterThanOrEqual(9000);
    });
  });

  describe("PricingLabPage — lab price & expected sales", () => {
    function renderPricingLabPage() {
      return render(
        <AppStateProvider>
          <MemoryRouter initialEntries={["/pricing-lab"]}>
            <PricingLabPage />
          </MemoryRouter>
        </AppStateProvider>
      );
    }

    it("keeps expected-sales field and slider equal after typing an off-grid value like 47", () => {
      seedAppState();
      renderPricingLabPage();

      const [, salesField] = screen.getAllByRole("spinbutton") as HTMLInputElement[];
      const salesSlider = screen.getByRole("slider", { name: /expected sales volume/i }) as HTMLInputElement;

      fireEvent.change(salesField, { target: { value: "47" } });

      expect(Number(salesField.value)).toBe(47);
      expect(Number(salesSlider.value)).toBe(47);
    });

    it("keeps lab price field and slider equal after typing a two-decimal price", () => {
      seedAppState();
      renderPricingLabPage();

      const [priceField] = screen.getAllByRole("spinbutton") as HTMLInputElement[];
      const priceSlider = screen.getByRole("slider", { name: /lab selling price/i }) as HTMLInputElement;

      fireEvent.change(priceField, { target: { value: "9.43" } });

      expect(Number(priceField.value)).toBeCloseTo(9.43, 2);
      expect(Number(priceSlider.value)).toBeCloseTo(9.43, 2);
    });

    it("keeps a value equal to 20/21 in sync, matching the QA report's improvement-pricing example", () => {
      seedAppState();
      renderPricingLabPage();

      const [, salesField] = screen.getAllByRole("spinbutton") as HTMLInputElement[];
      const salesSlider = screen.getByRole("slider", { name: /expected sales volume/i }) as HTMLInputElement;

      fireEvent.change(salesField, { target: { value: "20" } });
      expect(Number(salesSlider.value)).toBe(20);

      fireEvent.change(salesSlider, { target: { value: "21" } });
      expect(Number(salesField.value)).toBe(21);
    });
  });

  describe("PricingStrategyPage — cost-plus markup %", () => {
    function renderCostPlusPage() {
      return render(
        <AppStateProvider>
          <MemoryRouter initialEntries={["/setup/pricing-lab/cost-plus"]}>
            <PricingStrategyPage />
          </MemoryRouter>
        </AppStateProvider>
      );
    }

    it("shares the same min/max/step range so every field value is reachable by the slider", () => {
      seedAppState();
      window.localStorage.setItem(PRICING_STRATEGY_DRAFT_KEY, JSON.stringify({ markupPct: 50 }));
      renderCostPlusPage();

      const markupField = screen.getAllByRole("spinbutton")[0] as HTMLInputElement;
      const markupSlider = screen.getByRole("slider") as HTMLInputElement;

      expect(Number(markupField.min)).toBe(Number(markupSlider.min));
      expect(Number(markupField.max)).toBe(Number(markupSlider.max));
      expect(Number(markupField.step)).toBe(Number(markupSlider.step));
    });

    it("rejects decimal markup values instead of letting the field diverge from the integer-stepped slider", () => {
      seedAppState();
      window.localStorage.setItem(PRICING_STRATEGY_DRAFT_KEY, JSON.stringify({ markupPct: 50 }));
      renderCostPlusPage();

      const markupField = screen.getAllByRole("spinbutton")[0] as HTMLInputElement;
      const markupSlider = screen.getByRole("slider") as HTMLInputElement;

      fireEvent.change(markupField, { target: { value: "125.5" } });

      expect(Number(markupField.value)).toBe(126);
      expect(Number(markupSlider.value)).toBe(126);
    });

    it("keeps a value above the old 200% slider cap in sync (field and slider both reach 300%)", () => {
      seedAppState();
      window.localStorage.setItem(PRICING_STRATEGY_DRAFT_KEY, JSON.stringify({ markupPct: 50 }));
      renderCostPlusPage();

      const markupField = screen.getAllByRole("spinbutton")[0] as HTMLInputElement;
      const markupSlider = screen.getByRole("slider") as HTMLInputElement;

      fireEvent.change(markupField, { target: { value: "300" } });

      expect(Number(markupField.value)).toBe(300);
      expect(Number(markupSlider.value)).toBe(300);
    });
  });

  describe("FixedCostsPage — months of use", () => {
    function renderFixedCostsPage() {
      return render(
        <AppStateProvider>
          <MemoryRouter initialEntries={["/setup/costs"]}>
            <FixedCostsPage />
          </MemoryRouter>
        </AppStateProvider>
      );
    }

    it("keeps a stable slider max so a value that used to exceed the old dynamic cap is not silently clamped", () => {
      seedAppState({
        fixedCosts: [
          { id: "fc-1", name: "Sewing machine", totalCost: 40, type: "one-time", monthsOfUse: 24, category: "Equipment" },
        ],
      });
      renderFixedCostsPage();

      fireEvent.click(screen.getByRole("button", { name: "Edit" }));

      const monthsField = screen.getByPlaceholderText("12") as HTMLInputElement;
      const monthsSlider = screen.getByLabelText(/months of use slider/i) as HTMLInputElement;

      fireEvent.change(monthsField, { target: { value: "150" } });

      // Field clamps to the shared 120-month cap instead of accepting an
      // unbounded value the slider could never represent.
      expect(Number(monthsField.value)).toBe(120);
      expect(Number(monthsSlider.value)).toBe(120);
      expect(Number(monthsSlider.max)).toBe(120);
    });

    it("keeps field and slider synchronized for a value within range", () => {
      seedAppState({
        fixedCosts: [
          { id: "fc-1", name: "Sewing machine", totalCost: 40, type: "one-time", monthsOfUse: 24, category: "Equipment" },
        ],
      });
      renderFixedCostsPage();

      fireEvent.click(screen.getByRole("button", { name: "Edit" }));

      const monthsField = screen.getByPlaceholderText("12") as HTMLInputElement;
      const monthsSlider = screen.getByLabelText(/months of use slider/i) as HTMLInputElement;

      fireEvent.change(monthsField, { target: { value: "47" } });

      expect(Number(monthsField.value)).toBe(47);
      expect(Number(monthsSlider.value)).toBe(47);
    });
  });
});
