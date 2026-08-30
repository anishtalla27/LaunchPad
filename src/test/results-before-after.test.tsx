import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AppStateProvider } from "@/context/AppStateContext";
import ResultsPage from "@/pages/ResultsPage";

const APP_STATE_STORAGE_KEY = "launchpad_app_state_v1";

const aiMocks = vi.hoisted(() => ({
  generateAI: vi.fn(),
}));

// Avoid any real network call — resolve every AI request with its own
// deterministic template fallback, exactly like the app's built-in
// "template" provider mode.
vi.mock("@/lib/ai-provider", () => ({
  AI_PROVIDER: "openrouter",
  generateAI: aiMocks.generateAI,
}));

function seedImproveResultsState() {
  window.localStorage.setItem(
    APP_STATE_STORAGE_KEY,
    JSON.stringify({
      journeyMode: "improve",
      activeSavedProductId: null,
      productInfo: {
        id: "product-1",
        productName: "PocketPlan Cards",
        productDescription: "Cards that help kids plan their allowance",
        targetCustomer: "Students and teachers",
        specialFeature: "Add a waterproof coating",
        category: "Physical Product",
        currentChallenge: "Not enough sales at school fairs",
        improvementGoal: "Add a waterproof coating",
        inspiration: "",
      },
      fixedCosts: [
        { id: "fc-1", name: "Craft table", totalCost: 20, type: "monthly", monthsOfUse: "", category: "Rent" },
      ],
      variableCosts: [
        { id: "vc-1", name: "Cardstock", pricePerPack: 10, unitsPerPack: 50, unitsPerProduct: 1, category: "Materials" },
      ],
      pricing: { sellingPrice: 8, unitsPerMonth: 40 },
      improvementDraft: {
        currentProblem: "Not enough sales at school fairs",
        currentPrice: 5,
        currentCosts: 3,
        proposedChange: "Add a waterproof coating",
        expectedBenefit: "More repeat customers and higher profit",
      },
    })
  );
}

function renderResults() {
  return render(
    <AppStateProvider>
      <MemoryRouter initialEntries={["/results"]}>
        <Routes>
          <Route path="/results" element={<ResultsPage />} />
          <Route path="/setup" element={<div>SETUP_PAGE</div>} />
          <Route path="/pricing" element={<div>PRICING_PAGE</div>} />
        </Routes>
      </MemoryRouter>
    </AppStateProvider>
  );
}

// Regression tests: the results report must clearly show before, after, and
// the difference for a completed Improve journey, and must not present
// AI-generated customer reactions as real/proven outcomes.
describe("ResultsPage — Improve journey before/after comparison", () => {
  beforeEach(() => {
    window.localStorage.clear();
    aiMocks.generateAI.mockReset().mockImplementation(async (options: { template: () => string }) => ({
      text: options.template(),
      provider: "template",
    }));
  });

  it("shows a before/after/difference comparison using the captured current-product data", async () => {
    seedImproveResultsState();
    renderResults();

    await waitFor(() => {
      expect(screen.getByText(/how this plan compares to what you have today/i)).toBeInTheDocument();
    });

    const heading = screen.getByText(/how this plan compares to what you have today/i);
    const section = heading.closest("section")!;

    // Before price ($5) and after price ($8, the pricing state) both present.
    expect(within(section).getByText("$5.00")).toBeInTheDocument();
    expect(within(section).getByText("$8.00")).toBeInTheDocument();

    // Problem / change / benefit callouts from the improvement draft.
    expect(within(section).getByText("Not enough sales at school fairs")).toBeInTheDocument();
    expect(within(section).getByText("Add a waterproof coating")).toBeInTheDocument();
    expect(within(section).getByText("More repeat customers and higher profit")).toBeInTheDocument();

    // Delta table includes a profit-margin row (H8), rendered as percentages.
    expect(within(section).getByText("Profit margin")).toBeInTheDocument();
    expect(within(section).getAllByText(/%$/).length).toBeGreaterThanOrEqual(2);
  });

  it("labels AI-generated reviews as fictional, not real customer feedback", async () => {
    seedImproveResultsState();
    renderResults();

    await waitFor(() => {
      expect(screen.getByText(/what people might say/i)).toBeInTheDocument();
    });

    expect(screen.getByText(/fictional scenario/i)).toBeInTheDocument();
    expect(screen.getAllByText("Fictional").length).toBeGreaterThan(0);
  });

  it("grounds the analysis request in the real product, cost, price, sales, and profit plan", async () => {
    seedImproveResultsState();
    renderResults();

    await waitFor(() => expect(aiMocks.generateAI).toHaveBeenCalledTimes(1));

    const prompts = aiMocks.generateAI.mock.calls
      .flatMap(([options]) => options.messages ?? [])
      .map((message: { content: string }) => message.content)
      .join("\n");

    expect(prompts).toContain("Product: PocketPlan Cards");
    expect(prompts).toContain("Description: Cards that help kids plan their allowance");
    expect(prompts).toContain("Materials and per-item inputs already listed: Cardstock");
    expect(prompts).toContain("Fixed costs already listed: Craft table");
    expect(prompts).toContain("Monthly fixed costs: $20.00");
    expect(prompts).toContain("Variable cost per item: $0.20");
    expect(prompts).toContain("Selling price: $8.00");
    expect(prompts).toContain("Profit per item: $7.30");
    expect(prompts).toContain("Profit margin: 91.3%");
    expect(prompts).toContain("Expected sales per month: 40");
    // The plan's break-even is computed by LaunchPad and handed to the model, so
    // it never has to derive it (and get it wrong) from the raw numbers.
    expect(prompts).toContain("Break-even sales per month: 3 (plan expects 40)");
  });
});
