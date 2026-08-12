import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AppStateProvider } from "@/context/AppStateContext";
import SetupPage from "@/pages/SetupPage";

const APP_STATE_STORAGE_KEY = "launchpad_app_state_v1";

function renderSetupPage() {
  return render(
    <AppStateProvider>
      <MemoryRouter initialEntries={["/setup"]}>
        <SetupPage />
      </MemoryRouter>
    </AppStateProvider>
  );
}

// Regression tests for the reported bug: "Open / Edit" on a saved product
// opened a blank new-product AI interview at /setup instead of restoring the
// product. SetupPage must detect an already-loaded saved product (via
// activeSavedProductId + populated productInfo, as set by loadSavedProduct)
// and skip straight to an editable, "complete" state instead of restarting
// the chat from scratch.
describe("SetupPage saved-product restoration", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("starts a fresh interview with Continue disabled when there is no saved product", async () => {
    renderSetupPage();

    await waitFor(() => {
      expect(screen.getByText(/product idea/i)).toBeInTheDocument();
    });

    expect(screen.getByRole("button", { name: /continue/i })).toBeDisabled();
  });

  it("restores a saved product's state and enables Continue immediately instead of showing a blank interview", async () => {
    window.localStorage.setItem(
      APP_STATE_STORAGE_KEY,
      JSON.stringify({
        journeyMode: "create",
        activeSavedProductId: "saved-product-123",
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
      })
    );

    renderSetupPage();

    await waitFor(() => {
      expect(screen.getByText(/NovaKnots/)).toBeInTheDocument();
    });

    // The blank/fresh interview's opening question must never appear.
    expect(screen.queryByText(/Do you already have a product idea/i)).not.toBeInTheDocument();

    expect(screen.getByRole("button", { name: /continue/i })).toBeEnabled();
  });
});
