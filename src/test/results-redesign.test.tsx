import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AppStateProvider } from "@/context/AppStateContext";
import ResultsPage from "@/pages/ResultsPage";

const APP_STATE_STORAGE_KEY = "launchpad_app_state_v1";
const SAVED_PRODUCTS_STORAGE_KEY = "launchpad_saved_products_v1";

const aiMocks = vi.hoisted(() => ({ generateAI: vi.fn() }));

vi.mock("@/lib/ai-provider", () => ({
  AI_PROVIDER: "openrouter",
  generateAI: aiMocks.generateAI,
}));

function seedCreateState(overrides: Record<string, unknown> = {}) {
  window.localStorage.setItem(APP_STATE_STORAGE_KEY, JSON.stringify({
    journeyMode: "create",
    activeSavedProductId: null,
    productInfo: {
      id: "product-results-test",
      productName: "Neighborhood Plant Markers",
      productDescription: "Reusable painted markers that help families remember what is growing in a garden.",
      targetCustomer: "Families with small gardens",
      specialFeature: "Custom colors and plant names",
      category: "Physical Product",
      currentChallenge: "",
      improvementGoal: "",
      inspiration: "Community gardens",
    },
    fixedCosts: [{ id: "fixed-1", name: "Paint brushes", totalCost: 20, type: "monthly", monthsOfUse: "", category: "Supplies" }],
    variableCosts: [{ id: "variable-1", name: "Wood marker", pricePerPack: 12, unitsPerPack: 12, unitsPerProduct: 1, category: "Materials" }],
    pricing: { sellingPrice: 6, unitsPerMonth: 20 },
    improvementDraft: {},
    ...overrides,
  }));
}

function renderResults() {
  return render(
    <AppStateProvider>
      <MemoryRouter initialEntries={["/results"]}>
        <Routes>
          <Route path="/results" element={<ResultsPage />} />
          <Route path="/setup" element={<div>Setup</div>} />
          <Route path="/pricing" element={<div>Pricing</div>} />
          <Route path="/setup/pricing" element={<div>Pricing</div>} />
          <Route path="/tracker" element={<div>Tracker</div>} />
          <Route path="/create" element={<div>Create</div>} />
        </Routes>
      </MemoryRouter>
    </AppStateProvider>
  );
}

describe("ResultsPage redesigned report", () => {
  beforeEach(() => {
    window.localStorage.clear();
    aiMocks.generateAI.mockReset().mockImplementation(async (options: { template: () => string }) => ({
      text: options.template(),
      provider: "template",
    }));
  });

  it("shows real financial values and an explicit profitable status", async () => {
    seedCreateState();
    renderResults();

    expect(screen.getByText("Profitable plan")).toBeInTheDocument();
    expect(screen.getAllByText("$6.00").length).toBeGreaterThan(0);
    expect(screen.getAllByText("$2.00").length).toBeGreaterThan(0);
    expect(screen.getAllByText("+$4.00").length).toBeGreaterThan(0);
    expect(screen.getAllByText("+$80.00").length).toBeGreaterThan(0);
    expect(screen.getAllByText("66.7%").length).toBeGreaterThan(0);
    expect(screen.getByRole("img", { name: /monthly money flow/i })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /full cost per item/i })).toBeInTheDocument();

    await waitFor(() => expect(aiMocks.generateAI).toHaveBeenCalledTimes(1));
  });

  it("keeps the numeric rating on LaunchPad's fixed rubric even when AI returns another score", async () => {
    aiMocks.generateAI.mockResolvedValue({
      text: JSON.stringify({
        rating: { rating: 1, verdict: "A model-generated score that must be ignored." },
        feedback: { praises: ["Clear customer", "Known price", "Recorded costs"], improvements: ["Test demand", "Track costs", "Ask customers"] },
        reviews: Array.from({ length: 10 }, (_, index) => ({ name: `Tester ${index + 1}`, age: 12, rating: 4, text: "A fictional reaction to the product idea.", tag: index < 7 ? "Love it ❤️" : "Needs work 🔧" })),
        nextSteps: ["Test the product.", "Record each cost.", "Ask customers.", "Review the plan."],
      }),
      provider: "openrouter",
    });
    seedCreateState();
    renderResults();

    expect(await screen.findByRole("img", { name: "4.5 out of 5 stars" })).toBeInTheDocument();
    expect(screen.queryByText(/model-generated score/i)).not.toBeInTheDocument();
    expect(screen.getByText(/same costs, price, and margin always use the same scoring rules/i)).toBeInTheDocument();
  });

  it("shows losses plainly and keeps the signed loss in the chart summary", async () => {
    seedCreateState({
      fixedCosts: [],
      variableCosts: [{ id: "variable-loss", name: "Costly material", pricePerPack: 10, unitsPerPack: 1, unitsPerProduct: 1, category: "Materials" }],
      pricing: { sellingPrice: 6, unitsPerMonth: 20 },
    });
    renderResults();

    expect(screen.getByText("Losing money")).toBeInTheDocument();
    expect(screen.getAllByText("−$4.00").length).toBeGreaterThan(0);
    expect(screen.getAllByText("−$80.00").length).toBeGreaterThan(0);
    expect(screen.getByRole("img", { name: /and loss \$80.00/i })).toBeInTheDocument();
  });

  it("does not call a zero-cost physical plan profitable", async () => {
    seedCreateState({ fixedCosts: [], variableCosts: [] });
    renderResults();

    expect(screen.getByText("Costs missing")).toBeInTheDocument();
    expect((await screen.findAllByText(/not ready for a profitability rating yet/i)).length).toBeGreaterThan(0);
    expect(screen.queryByText("Profitable plan")).not.toBeInTheDocument();
  });

  // Regression: the report headline said "Costs missing" while the summary tiles and
  // the financial breakdown underneath still printed a 100% margin and a full profit
  // figure computed from an empty cost list.
  it("replaces every profit figure with Add costs when no costs are recorded", async () => {
    seedCreateState({ fixedCosts: [], variableCosts: [], pricing: { sellingPrice: 0.75, unitsPerMonth: 3 } });
    const { container } = renderResults();

    expect(await screen.findByText("Costs missing")).toBeInTheDocument();
    // The 100% margin and the per-item profit were the two figures that read as a
    // real result while no costs existed.
    expect(screen.queryAllByText("100.0%")).toHaveLength(0);
    expect(screen.queryAllByText("+$0.75")).toHaveLength(0);
    expect(screen.getAllByText("Add costs to calculate").length).toBeGreaterThanOrEqual(12);
    // Revenue is still a real figure: it needs only the price and the sales goal.
    expect(screen.getAllByText("$2.25").length).toBeGreaterThan(0);
    expect(screen.getByRole("img", { name: /costs and profit cannot be calculated until costs are added/i })).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: /full cost per item/i })).not.toBeInTheDocument();

    const printRows = [...container.querySelectorAll(".results-print-row")];
    for (const label of [
      "Monthly fixed costs", "Monthly variable costs", "Total monthly costs",
      "Monthly profit or loss", "Variable cost per item", "Fixed cost per item",
      "Full cost per item", "Profit or loss per item", "Profit margin", "Break-even sales",
    ]) {
      const row = printRows.find((candidate) => candidate.querySelector("strong")?.textContent === label);
      expect(row?.querySelector("span")).toHaveTextContent("Add costs to calculate");
    }

    const analysisPrompt = String((aiMocks.generateAI.mock.calls[0]?.[0] as { messages?: Array<{ content?: string }> })?.messages?.[0]?.content ?? "");
    expect(analysisPrompt).toContain("Full cost per item: not calculated (no costs recorded)");
    expect(analysisPrompt).not.toContain("Profit margin: 100.0%");
  });

  it("forces no-cost mentor coaching to lead with costs and strips profitability praise", async () => {
    const user = userEvent.setup();
    seedCreateState({ fixedCosts: [], variableCosts: [] });
    renderResults();
    await waitFor(() => expect(aiMocks.generateAI).toHaveBeenCalledTimes(1));
    aiMocks.generateAI.mockResolvedValueOnce({
      text: "Your profit margin is excellent and your earnings look strong.",
      provider: "openrouter",
    });

    await user.click(screen.getByRole("button", { name: /ask your ai mentor/i }));
    await user.type(screen.getByLabelText("Ask your AI mentor"), "Am I profitable?");
    await user.click(screen.getByRole("button", { name: /send message to ai mentor/i }));

    const answer = await screen.findByText(/^First, record every material, fee, and other cost/i);
    expect(answer).toHaveTextContent(/cannot be confirmed/i);
    expect(answer).not.toHaveTextContent(/excellent|strong/i);
  });

  it("keeps showing real profit figures once any cost is recorded", async () => {
    seedCreateState();
    renderResults();

    expect(await screen.findByText("Profitable plan")).toBeInTheDocument();
    expect(screen.queryByText("Add costs to calculate")).not.toBeInTheDocument();
    expect(screen.getAllByText("66.7%").length).toBeGreaterThan(0);
  });

  it("shows only three reactions first and expands all ten", async () => {
    const user = userEvent.setup();
    seedCreateState();
    renderResults();

    await screen.findByRole("button", { name: /view all 10 reactions/i });
    expect(screen.getAllByText("Fictional")).toHaveLength(3);
    expect(screen.getByText(/not real customer reviews or evidence of sales/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /view all 10 reactions/i }));
    expect(screen.getAllByText("Fictional")).toHaveLength(10);
    expect(screen.getByRole("button", { name: /show representative reactions/i })).toHaveAttribute("aria-expanded", "true");
  });

  it("updates the same saved product on repeated saves", async () => {
    const user = userEvent.setup();
    seedCreateState();
    renderResults();
    await waitFor(() => expect(aiMocks.generateAI).toHaveBeenCalledTimes(1));

    await user.click(screen.getByRole("button", { name: "Save Product" }));
    await screen.findByText(/future saves will update this product/i);
    let saved = JSON.parse(window.localStorage.getItem(SAVED_PRODUCTS_STORAGE_KEY) ?? "[]") as unknown[];
    expect(saved).toHaveLength(1);

    await user.click(screen.getByRole("button", { name: "Saved" }));
    await waitFor(() => {
      saved = JSON.parse(window.localStorage.getItem(SAVED_PRODUCTS_STORAGE_KEY) ?? "[]") as unknown[];
      expect(saved).toHaveLength(1);
    });
  });

  it("keeps the mentor secondary and offers retry when offline guidance is used", async () => {
    const user = userEvent.setup();
    seedCreateState();
    renderResults();
    await waitFor(() => expect(aiMocks.generateAI).toHaveBeenCalledTimes(1));

    const mentorToggle = screen.getByRole("button", { name: /ask your ai mentor/i });
    expect(mentorToggle).toHaveAttribute("aria-expanded", "false");
    await user.click(mentorToggle);
    await user.type(screen.getByLabelText("Ask your AI mentor"), "Should I change my price?");
    await user.click(screen.getByRole("button", { name: /send message to ai mentor/i }));

    await screen.findByRole("button", { name: /try again/i });
    expect(aiMocks.generateAI).toHaveBeenCalledTimes(2);
    await user.click(screen.getByRole("button", { name: /try again/i }));
    await waitFor(() => expect(aiMocks.generateAI).toHaveBeenCalledTimes(3));
  });

  it("submits the results mentor with Enter exactly once", async () => {
    const user = userEvent.setup();
    seedCreateState();
    renderResults();
    await waitFor(() => expect(aiMocks.generateAI).toHaveBeenCalledTimes(1));

    await user.click(screen.getByRole("button", { name: /ask your ai mentor/i }));
    await user.type(screen.getByLabelText("Ask your AI mentor"), "What should I test first?");
    await user.keyboard("{Enter}");

    await waitFor(() => expect(aiMocks.generateAI).toHaveBeenCalledTimes(2));
    expect(screen.getAllByText("What should I test first?")).toHaveLength(1);
  });

  it("renders complete print content while keeping controls screen-only", async () => {
    seedCreateState();
    const { container } = renderResults();
    await waitFor(() => expect(aiMocks.generateAI).toHaveBeenCalledTimes(1));

    const printReport = container.querySelector(".results-print");
    expect(printReport).toHaveTextContent("Financial plan");
    expect(printReport).toHaveTextContent("Business rating");
    expect(printReport).toHaveTextContent("What is working");
    expect(printReport).toHaveTextContent("Next steps");
    expect(printReport?.querySelector("button")).toBeNull();
    expect(screen.getByRole("button", { name: /print business plan/i }).parentElement).toHaveClass("results-screen-only");
  });

  it("reuses a matching cached report without making new AI requests", async () => {
    seedCreateState();
    const firstRender = renderResults();
    await waitFor(() => expect(aiMocks.generateAI).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(window.localStorage.getItem("launchpad_results_analysis_cache_v1")).not.toBeNull());
    firstRender.unmount();
    aiMocks.generateAI.mockClear();

    renderResults();
    await screen.findByText("Neighborhood Plant Markers");
    expect(aiMocks.generateAI).not.toHaveBeenCalled();
  });

  it("rejects legacy cached advice created before the financial-completeness guard", async () => {
    seedCreateState();
    const firstRender = renderResults();
    await waitFor(() => expect(aiMocks.generateAI).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(window.localStorage.getItem("launchpad_results_analysis_cache_v1")).not.toBeNull());
    const cache = JSON.parse(window.localStorage.getItem("launchpad_results_analysis_cache_v1") ?? "{}") as { contextKey?: string };
    cache.contextKey = cache.contextKey?.replace(/^v6:/, "v5:");
    window.localStorage.setItem("launchpad_results_analysis_cache_v1", JSON.stringify(cache));
    firstRender.unmount();
    aiMocks.generateAI.mockClear();

    renderResults();
    await waitFor(() => expect(aiMocks.generateAI).toHaveBeenCalledTimes(1));
  });

  it("shows a recoverable error when browser storage rejects a save", async () => {
    const user = userEvent.setup();
    seedCreateState();
    renderResults();
    await waitFor(() => expect(aiMocks.generateAI).toHaveBeenCalledTimes(1));

    const originalSetItem = Storage.prototype.setItem;
    const setItemSpy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (key, value) {
      if (String(key).includes(SAVED_PRODUCTS_STORAGE_KEY)) throw new Error("Storage full");
      return originalSetItem.call(this, key, value);
    });
    await user.click(screen.getByRole("button", { name: "Save Product" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/report is still open/i);
    setItemSpy.mockRestore();
  });

  it("redirects incomplete reports to the relevant setup page", async () => {
    seedCreateState({ pricing: { sellingPrice: "", unitsPerMonth: "" } });
    const firstRender = renderResults();
    expect(await screen.findByText("Pricing")).toBeInTheDocument();
    firstRender.unmount();

    window.localStorage.clear();
    seedCreateState({
      productInfo: {
        id: "incomplete",
        productName: "",
        productDescription: "",
        targetCustomer: "",
        specialFeature: "",
        category: "",
        currentChallenge: "",
        improvementGoal: "",
        inspiration: "",
      },
    });
    renderResults();
    expect(await screen.findByText("Setup")).toBeInTheDocument();
  });
});
