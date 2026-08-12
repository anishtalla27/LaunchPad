import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AppStateProvider } from "@/context/AppStateContext";
import FixedCostsPage from "@/pages/FixedCostsPage";
import VariableCostsPage from "@/pages/VariableCostsPage";

const APP_STATE_STORAGE_KEY = "launchpad_app_state_v1";

function seedEmptyPlan() {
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
      variableCosts: [],
      pricing: { sellingPrice: "", unitsPerMonth: "" },
    })
  );
}

// Regression tests for QA report H3: invalid cost rows (all-zero values) could
// be finalized via "Done", creating rows with undefined per-item costs and a
// dead-end where "Next" stayed disabled. Done must be gated on row validity.
describe("cost row finalization validation (H3)", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  describe("FixedCostsPage", () => {
    function renderPage() {
      return render(
        <AppStateProvider>
          <MemoryRouter initialEntries={["/setup/costs"]}>
            <FixedCostsPage />
          </MemoryRouter>
        </AppStateProvider>
      );
    }

    it("keeps Done disabled for an empty/zero-value row", () => {
      seedEmptyPlan();
      renderPage();

      fireEvent.click(screen.getByRole("button", { name: /add.*cost|add fixed cost|add another/i }));

      const doneButton = screen.getByRole("button", { name: /done/i });
      expect(doneButton).toBeDisabled();
    });

    it("enables Done only once name, a positive cost, and months are valid", () => {
      seedEmptyPlan();
      renderPage();

      fireEvent.click(screen.getByRole("button", { name: /add.*cost|add fixed cost|add another/i }));

      const nameInput = screen.getByPlaceholderText(/sewing machine/i);
      fireEvent.change(nameInput, { target: { value: "Sewing machine" } });
      // Still invalid — cost is 0/blank.
      expect(screen.getByRole("button", { name: /done/i })).toBeDisabled();

      const costInput = screen.getByPlaceholderText("0.00");
      fireEvent.change(costInput, { target: { value: "40" } });
      // One-time default still needs months of use.
      expect(screen.getByRole("button", { name: /done/i })).toBeDisabled();

      const monthsInput = screen.getByPlaceholderText("12");
      fireEvent.change(monthsInput, { target: { value: "12" } });

      expect(screen.getByRole("button", { name: /done/i })).toBeEnabled();
    });
  });

  describe("VariableCostsPage", () => {
    function renderPage() {
      return render(
        <AppStateProvider>
          <MemoryRouter initialEntries={["/setup/variable-costs"]}>
            <VariableCostsPage />
          </MemoryRouter>
        </AppStateProvider>
      );
    }

    it("keeps Done disabled for an empty/zero-value row", () => {
      seedEmptyPlan();
      renderPage();

      fireEvent.click(screen.getByRole("button", { name: /add.*input|add.*cost|add another/i }));

      const doneButton = screen.getByRole("button", { name: /done/i });
      expect(doneButton).toBeDisabled();
    });

    it("enables Done only once name and all three pack-math fields are positive", () => {
      seedEmptyPlan();
      renderPage();

      fireEvent.click(screen.getByRole("button", { name: /add.*input|add.*cost|add another/i }));

      const nameInput = screen.getByPlaceholderText(/batteries, fabric, flour/i);
      fireEvent.change(nameInput, { target: { value: "Cardstock" } });
      expect(screen.getByRole("button", { name: /done/i })).toBeDisabled();

      // The three pack-math numeric inputs (spinbuttons), in order.
      const numberInputs = screen.getAllByRole("spinbutton") as HTMLInputElement[];
      expect(numberInputs.length).toBeGreaterThanOrEqual(3);
      fireEvent.change(numberInputs[0], { target: { value: "10" } });
      fireEvent.change(numberInputs[1], { target: { value: "50" } });
      // Two of three filled — still invalid.
      expect(screen.getByRole("button", { name: /done/i })).toBeDisabled();

      fireEvent.change(numberInputs[2], { target: { value: "1" } });

      expect(screen.getByRole("button", { name: /done/i })).toBeEnabled();
    });
  });
});
