import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AppStateProvider, useAppState } from "@/context/AppStateContext";
import FixedCostsPage from "@/pages/FixedCostsPage";
import PricingPage from "@/pages/PricingPage";
import PricingLabPage from "@/pages/PricingLabPage";
import { calculatePricingMetrics } from "@/lib/pricing-math";

const APP_STATE_STORAGE_KEY = "launchpad_app_state_v1";
const PRICING_LAB_DRAFT_KEY = "launchpad_pricing_lab_draft_v1";

function seedState(overrides: Record<string, unknown> = {}) {
  window.localStorage.setItem(
    APP_STATE_STORAGE_KEY,
    JSON.stringify({
      journeyMode: "create",
      activeSavedProductId: null,
      productInfo: {
        id: "product-1",
        productName: "Long-form custom product name that should wrap without being cut off",
        productDescription: "A real product description",
        targetCustomer: "Students",
        specialFeature: "Custom colors",
        category: "Accessories",
        currentChallenge: "",
        improvementGoal: "",
        inspiration: "",
      },
      fixedCosts: [
        { id: "fc-1", name: "Monthly table", totalCost: 20, type: "monthly", monthsOfUse: "", category: "Rent" },
      ],
      variableCosts: [
        { id: "vc-1", name: "Cord", pricePerPack: 6, unitsPerPack: 20, unitsPerProduct: 2, category: "Materials" },
      ],
      pricing: { sellingPrice: 8.25, unitsPerMonth: 52 },
      improvementDraft: {},
      ...overrides,
    })
  );
}

function PricingStateProbe() {
  const { state } = useAppState();
  return <output data-testid="pricing-state">{`${state.pricing.sellingPrice}|${state.pricing.unitsPerMonth}`}</output>;
}

describe("Stitch pricing redesign behavior", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("uses one shared calculation model for costs, profit, margin, and break-even", () => {
    seedState();
    const raw = JSON.parse(window.localStorage.getItem(APP_STATE_STORAGE_KEY) ?? "{}") as Parameters<typeof calculatePricingMetrics>[0];
    const metrics = calculatePricingMetrics(raw);

    expect(metrics.monthlyFixedCost).toBe(20);
    expect(metrics.variableCostPerUnit).toBeCloseTo(0.6, 6);
    expect(metrics.fixedCostPerUnit).toBeCloseTo(20 / 52, 6);
    expect(metrics.fullCostPerUnit).toBeCloseTo(0.6 + 20 / 52, 6);
    expect(metrics.monthlyRevenue).toBeCloseTo(429, 6);
    expect(metrics.monthlyProfit).toBeCloseTo(429 - 31.2 - 20, 6);
    expect(metrics.breakEvenUnits).toBe(3);
  });

  it("guards forward setup tabs when the current fixed-cost row is incomplete", () => {
    seedState({
      fixedCosts: [
        { id: "fc-1", name: "", totalCost: "", type: "one-time", monthsOfUse: "", category: "Equipment" },
      ],
      variableCosts: [],
    });

    render(
      <AppStateProvider>
        <MemoryRouter initialEntries={["/setup/costs"]}>
          <FixedCostsPage />
        </MemoryRouter>
      </AppStateProvider>
    );

    for (const label of ["Variable Costs", "Pricing", "Pricing Lab"]) {
      expect(screen.getAllByRole("button", { name: label }).every((button) => button.getAttribute("aria-disabled") === "true")).toBe(true);
    }

    const mobileNavigation = screen.getAllByRole("navigation", { name: "Pricing setup" })[1];
    expect(within(mobileNavigation).getByRole("button", { name: "Fixed Costs" })).toHaveTextContent("Fixed");
    expect(within(mobileNavigation).getByRole("button", { name: "Variable Costs" })).toHaveTextContent("Variable");
    expect(within(mobileNavigation).getByRole("button", { name: "Pricing Lab" })).toHaveTextContent("Lab");
  });

  it("uses the Pricing page space for a single Lab invitation instead of section tabs", () => {
    seedState();

    render(
      <AppStateProvider>
        <MemoryRouter initialEntries={["/setup/pricing"]}>
          <PricingPage />
        </MemoryRouter>
      </AppStateProvider>
    );

    expect(screen.queryByRole("navigation", { name: "Page sections" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Open Pricing Lab" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /try the pricing lab/i })).toBeInTheDocument();
  });

  it("keeps redirect guidance visible after clearing navigation history state", async () => {
    seedState();

    render(
      <AppStateProvider>
        <MemoryRouter initialEntries={[{ pathname: "/setup/pricing", state: { message: "Finish your costs before choosing a pricing method." } }]}>
          <PricingPage />
        </MemoryRouter>
      </AppStateProvider>
    );

    await waitFor(() => expect(screen.getByText("Finish your costs before choosing a pricing method.")).toBeInTheDocument());
  });

  it("warns that profit is only a guess when no costs are recorded", () => {
    seedState({ fixedCosts: [], variableCosts: [] });

    render(
      <AppStateProvider>
        <MemoryRouter initialEntries={["/setup/pricing"]}>
          <PricingPage />
        </MemoryRouter>
      </AppStateProvider>
    );

    expect(screen.getByRole("heading", { name: /add costs before trusting profit/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /costs need checking/i })).toBeInTheDocument();
    expect(screen.getByText(/profit stays hidden until every cost row is finished/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /review item costs/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /review business costs/i })).toBeInTheDocument();
    expect(screen.getAllByText("Add costs to calculate").length).toBeGreaterThanOrEqual(8);
    expect(screen.getByRole("spinbutton", { name: "Selling price per item" })).toBeInTheDocument();
    expect(screen.getByRole("spinbutton", { name: "Planned units sold monthly" })).toBeInTheDocument();
    expect(screen.queryByText("100.0%")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Looking good" })).not.toBeInTheDocument();
  });

  it("does not leak partial cost calculations through Pricing controls", () => {
    seedState({
      fixedCosts: [],
      variableCosts: [
        { id: "vc-partial", name: "", pricePerPack: 100, unitsPerPack: 1, unitsPerProduct: 1, category: "Materials" },
      ],
    });

    render(
      <AppStateProvider>
        <MemoryRouter initialEntries={["/setup/pricing"]}>
          <PricingPage />
        </MemoryRouter>
      </AppStateProvider>
    );

    expect(screen.queryByText(/below your \$100\.00 full cost/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/loses \$91\.75 per sale/i)).not.toBeInTheDocument();
    expect(screen.getByRole("slider", { name: /selling price slider/i })).toHaveAttribute("max", "50");
    expect(screen.getAllByText("Add costs to calculate").length).toBeGreaterThanOrEqual(8);
  });

  it("hides per-sale claims until a sales goal exists while retaining the monthly loss", () => {
    seedState({ pricing: { sellingPrice: 8.25, unitsPerMonth: 0 } });

    render(
      <AppStateProvider>
        <MemoryRouter initialEntries={["/setup/pricing"]}>
          <PricingPage />
        </MemoryRouter>
      </AppStateProvider>
    );

    expect(screen.getAllByText("Add a sales goal").length).toBeGreaterThanOrEqual(4);
    expect(screen.getByText("−$20.00")).toBeInTheDocument();
    expect(screen.queryByText(/profit per item.*\$/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/full cost per item.*\$/i)).not.toBeInTheDocument();
  });

  it("does not use partial costs to block or size a Pricing Lab experiment", () => {
    seedState({
      fixedCosts: [],
      variableCosts: [
        { id: "vc-partial", name: "", pricePerPack: 100, unitsPerPack: 1, unitsPerProduct: 1, category: "Materials" },
      ],
    });

    render(
      <AppStateProvider>
        <MemoryRouter initialEntries={["/pricing-lab"]}>
          <PricingLabPage />
        </MemoryRouter>
      </AppStateProvider>
    );

    expect(screen.getByRole("button", { name: /use test price/i })).toBeEnabled();
    expect(screen.queryByText(/below the \$100\.00 full cost/i)).not.toBeInTheDocument();
    expect(screen.getByRole("slider", { name: /lab selling price/i })).toHaveAttribute("max", "50");
    expect(screen.getAllByText("Add costs to calculate").length).toBeGreaterThanOrEqual(7);
  });

  it("keeps experiments isolated, resets to the saved plan, and applies both values explicitly", async () => {
    seedState();

    render(
      <AppStateProvider>
        <MemoryRouter initialEntries={["/pricing-lab"]}>
          <PricingLabPage />
          <PricingStateProbe />
        </MemoryRouter>
      </AppStateProvider>
    );

    const [priceField, salesField] = screen.getAllByRole("spinbutton") as HTMLInputElement[];
    expect(screen.getByLabelText("Experimental selling price")).toBe(priceField);
    expect(screen.getByLabelText("Expected monthly sales")).toBe(salesField);
    fireEvent.change(priceField, { target: { value: "9.43" } });
    fireEvent.change(salesField, { target: { value: "47" } });

    expect(screen.getByTestId("pricing-state")).toHaveTextContent("8.25|52");

    fireEvent.click(screen.getByRole("button", { name: /reset test/i }));
    expect(Number(priceField.value)).toBe(8.25);
    expect(Number(salesField.value)).toBe(52);
    expect(screen.getByTestId("pricing-state")).toHaveTextContent("8.25|52");

    await waitFor(() => {
      expect(JSON.parse(window.localStorage.getItem(PRICING_LAB_DRAFT_KEY) ?? "{}"))
        .toMatchObject({ labPrice: 8.25, expectedSales: 52 });
    });

    fireEvent.change(priceField, { target: { value: "5" } });
    fireEvent.change(salesField, { target: { value: "20" } });
    fireEvent.click(screen.getByRole("button", { name: /use test price/i }));
    expect(screen.getByTestId("pricing-state")).toHaveTextContent("5|20");
  });

  it("uses the deterministic reset formula and gates Results on the saved plan", () => {
    seedState({
      fixedCosts: [
        { id: "fc-1", name: "Workshop", totalCost: 200, type: "monthly", monthsOfUse: "", category: "Rent" },
      ],
      variableCosts: [
        { id: "vc-1", name: "Material kit", pricePerPack: 20, unitsPerPack: 10, unitsPerProduct: 1, category: "Materials" },
      ],
      pricing: { sellingPrice: "", unitsPerMonth: "" },
    });

    render(
      <AppStateProvider>
        <MemoryRouter initialEntries={["/pricing-lab"]}>
          <PricingLabPage />
        </MemoryRouter>
      </AppStateProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: /reset test/i }));
    const [priceField, salesField] = screen.getAllByRole("spinbutton") as HTMLInputElement[];

    // $2 variable cost + ($200 fixed / 20 sales) + $2 cushion.
    expect(Number(priceField.value)).toBe(14);
    expect(Number(salesField.value)).toBe(20);
    expect(screen.getByRole("button", { name: /see my results/i })).toBeDisabled();
  });
});
