import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { APP_STATE_STORAGE_KEY, AppStateProvider } from "@/context/AppStateContext";
import VariableCostsPage from "@/pages/VariableCostsPage";

describe("service variable-cost language", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem(APP_STATE_STORAGE_KEY, JSON.stringify({
      journeyMode: "create",
      activeSavedProductId: null,
      productInfo: {
        id: "service-plan", productName: "Math tutoring", productDescription: "One hour math tutoring sessions",
        targetCustomer: "Students", specialFeature: "Personal lessons", category: "Service",
        currentChallenge: "", improvementGoal: "", inspiration: "",
      },
      fixedCosts: [],
      variableCosts: [],
      pricing: { sellingPrice: 20, unitsPerMonth: 8 },
      improvementDraft: { currentProblem: "", currentPrice: "", currentCosts: "", proposedChange: "", expectedBenefit: "" },
    }));
  });

  it("uses session and paid-input examples without changing the stored cost fields", () => {
    render(<AppStateProvider><MemoryRouter><VariableCostsPage /></MemoryRouter></AppStateProvider>);
    expect(screen.getByText(/fee, travel cost, helper cost/i)).toBeInTheDocument();
    expect(screen.getByText("No per-session inputs added.")).toBeInTheDocument();
    expect(screen.getByText("Total input cost")).toBeInTheDocument();
    expect(screen.getByText("Sessions covered")).toBeInTheDocument();
    expect(screen.getByText("Used per session")).toBeInTheDocument();
    expect(screen.getByText(/divide the total input cost by the sessions it covers/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /add input/i }));

    expect(screen.getByText("Service input details")).toBeInTheDocument();
    expect(screen.getAllByText("Total input cost").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("Sessions covered").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("Used per session").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByPlaceholderText(/travel, booking fee, helper time/i)).toBeInTheDocument();
  });

  it("lets an existing misclassified record be corrected before cost entry", () => {
    window.localStorage.clear();
    window.localStorage.setItem(APP_STATE_STORAGE_KEY, JSON.stringify({
      journeyMode: "create",
      activeSavedProductId: null,
      productInfo: {
        id: "bracelet-plan", productName: "Friendship bracelets", productDescription: "Bracelets that help friends celebrate",
        targetCustomer: "Students", specialFeature: "Custom colors", category: "Service",
        currentChallenge: "", improvementGoal: "", inspiration: "",
      },
      fixedCosts: [], variableCosts: [], pricing: { sellingPrice: 6, unitsPerMonth: 20 },
      improvementDraft: { currentProblem: "", currentPrice: "", currentCosts: "", proposedChange: "", expectedBenefit: "" },
    }));

    render(<AppStateProvider><MemoryRouter><VariableCostsPage /></MemoryRouter></AppStateProvider>);
    const typeControl = screen.getByRole("combobox", { name: /product or service/i });
    expect(typeControl).toHaveValue("service");
    fireEvent.change(typeControl, { target: { value: "product" } });
    expect(typeControl).toHaveValue("product");
    expect(screen.getByText("No per-product inputs added.")).toBeInTheDocument();
  });
});
