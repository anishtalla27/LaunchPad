import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AppStateProvider } from "@/context/AppStateContext";
import PricingStrategyPage from "@/pages/PricingStrategyPage";

const APP_STATE_STORAGE_KEY = "launchpad_app_state_v1";

function seedPlan() {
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
      fixedCosts: [],
      variableCosts: [
        { id: "vc-1", name: "Cord", pricePerPack: 6, unitsPerPack: 20, unitsPerProduct: 2, category: "Materials" },
      ],
      pricing: { sellingPrice: 8, unitsPerMonth: 40 },
    })
  );
}

function renderStrategy(strategy: string) {
  return render(
    <AppStateProvider>
      <MemoryRouter initialEntries={[`/setup/pricing-lab/${strategy}`]}>
        <Routes>
          <Route path="/setup/pricing-lab/:strategy" element={<PricingStrategyPage />} />
          <Route path="/setup/pricing-lab" element={<div>PRICING_LAB</div>} />
        </Routes>
      </MemoryRouter>
    </AppStateProvider>
  );
}

describe("PricingStrategyPage market ordering (M4)", () => {
  beforeEach(() => window.localStorage.clear());

  it("warns when competitor prices are out of order and can auto-sort them", () => {
    seedPlan();
    renderStrategy("market");

    const low = screen.getByLabelText(/low competitor price/i) as HTMLInputElement;
    const avg = screen.getByLabelText(/average competitor price/i) as HTMLInputElement;
    const high = screen.getByLabelText(/high competitor price/i) as HTMLInputElement;

    // Out of order: Low 15, Average 10, High 5.
    fireEvent.change(low, { target: { value: "15" } });
    fireEvent.change(avg, { target: { value: "10" } });
    fireEvent.change(high, { target: { value: "5" } });

    expect(screen.getByText(/out of order/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /sort them low/i }));

    expect(screen.queryByText(/out of order/i)).not.toBeInTheDocument();
    expect(Number(low.value)).toBe(5);
    expect(Number(avg.value)).toBe(10);
    expect(Number(high.value)).toBe(15);
  });
});

describe("PricingStrategyPage value price choice (M5)", () => {
  beforeEach(() => window.localStorage.clear());

  it("labels the apply button with the exact amount and lets the user pick low/mid/high", () => {
    seedPlan();
    renderStrategy("value");

    // The apply button names the concrete price, not a vague "Use This Price".
    const useButton = screen.getByRole("button", { name: /^Use \$\d/i });
    const midPrice = useButton.textContent;

    // Selecting "Higher" changes the applied price the button will use.
    fireEvent.click(screen.getByRole("button", { name: /Higher/i }));
    const highButton = screen.getByRole("button", { name: /^Use \$\d/i });
    expect(highButton.textContent).not.toBe(midPrice);
  });
});

describe("PricingStrategyPage financial completeness", () => {
  beforeEach(() => window.localStorage.clear());

  it("redirects incomplete-cost plans before rendering cost-derived advice", () => {
    seedPlan();
    const state = JSON.parse(window.localStorage.getItem(APP_STATE_STORAGE_KEY) ?? "{}") as { variableCosts: Array<{ name: string }> };
    state.variableCosts[0].name = "";
    window.localStorage.setItem(APP_STATE_STORAGE_KEY, JSON.stringify(state));

    render(
      <AppStateProvider>
        <MemoryRouter initialEntries={["/setup/pricing-lab/cost-plus"]}>
          <Routes>
            <Route path="/setup/pricing-lab/:strategy" element={<PricingStrategyPage />} />
            <Route path="/setup/pricing" element={<div>Finish costs before choosing a pricing method</div>} />
          </Routes>
        </MemoryRouter>
      </AppStateProvider>
    );

    expect(screen.getByText(/finish costs before choosing a pricing method/i)).toBeInTheDocument();
    expect(screen.queryByText(/cost per product/i)).not.toBeInTheDocument();
  });
});
