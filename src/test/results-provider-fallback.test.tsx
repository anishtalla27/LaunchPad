import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const APP_STATE_STORAGE_KEY = "launchpad_app_state_v1";

const openRouterMocks = vi.hoisted(() => ({
  askOpenRouterText: vi.fn(),
}));

vi.mock("@/lib/openrouter-ai", () => ({
  askOpenRouterText: openRouterMocks.askOpenRouterText,
}));

import { AppStateProvider } from "@/context/AppStateContext";
import ResultsPage from "@/pages/ResultsPage";

function seedSampleSetup() {
  window.localStorage.setItem(
    APP_STATE_STORAGE_KEY,
    JSON.stringify({
      journeyMode: "create",
      activeSavedProductId: null,
      productInfo: {
        id: "test-product-friendship-bracelets",
        productName: "Sunshine Friendship Bracelets",
        productDescription: "Handmade colorful friendship bracelets with custom color patterns and a small initial charm.",
        targetCustomer: "Kids ages 8 to 13 who want affordable gifts.",
        specialFeature: "Customers can choose their colors and add one initial charm.",
        category: "Handmade accessories",
        currentChallenge: "Choosing a profitable price.",
        improvementGoal: "Earn at least $100 profit in one month.",
        inspiration: "Bright summer colors and friendship gifts.",
      },
      fixedCosts: [
        { id: "test-fc-kit", name: "Bracelet tool starter kit", totalCost: 24, type: "one-time", monthsOfUse: 6, category: "Equipment" },
        { id: "test-fc-table", name: "Craft fair table fee", totalCost: 15, type: "monthly", monthsOfUse: "", category: "Rent" },
      ],
      variableCosts: [
        { id: "test-vc-thread", name: "Embroidery thread", pricePerPack: 9, unitsPerPack: 30, unitsPerProduct: 3, category: "Materials" },
        { id: "test-vc-charms", name: "Initial charms", pricePerPack: 12, unitsPerPack: 40, unitsPerProduct: 1, category: "Materials" },
      ],
      pricing: { sellingPrice: 6, unitsPerMonth: 45 },
      improvementDraft: {},
    })
  );
}

describe("ResultsPage provider fallback", () => {
  beforeEach(() => {
    window.localStorage.clear();
    openRouterMocks.askOpenRouterText.mockReset();
  });

  it("renders the sample report when MODEL_UNAVAILABLE crosses the provider boundary as a plain error", async () => {
    const crossBundleError = Object.assign(new Error("MODEL_UNAVAILABLE"), {
      name: "AIServiceError",
      code: "MODEL_UNAVAILABLE",
    });
    openRouterMocks.askOpenRouterText.mockRejectedValue(crossBundleError);
    seedSampleSetup();

    render(
      <AppStateProvider>
        <MemoryRouter initialEntries={["/results"]}>
          <Routes>
            <Route path="/results" element={<ResultsPage />} />
            <Route path="/setup" element={<div>Setup</div>} />
            <Route path="/pricing" element={<div>Pricing</div>} />
          </Routes>
        </MemoryRouter>
      </AppStateProvider>
    );

    await waitFor(() => {
      expect(screen.getAllByText(/Sunshine Friendship Bracelets can earn/i).length).toBeGreaterThan(0);
    });

    expect(screen.queryByText(/couldn't load your report/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/check your internet connection/i)).not.toBeInTheDocument();
    expect(openRouterMocks.askOpenRouterText).toHaveBeenCalledTimes(1);
  });
});
