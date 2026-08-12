import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AppStateProvider } from "@/context/AppStateContext";
import { TrackerProvider } from "@/context/TrackerContext";
import { buildSampleSavedProducts } from "@/lib/sample-business";
import { readSavedProducts, writeSavedProducts } from "@/lib/saved-products";
import TrackerPage from "@/pages/TrackerPage";

function renderProducts() {
  return render(
    <AppStateProvider>
      <TrackerProvider>
        <MemoryRouter initialEntries={["/tracker?tab=products"]}>
          <Routes>
            <Route path="/tracker" element={<TrackerPage />} />
            <Route path="/setup" element={<div>Product editor</div>} />
            <Route path="/" element={<div>LaunchPad home</div>} />
          </Routes>
        </MemoryRouter>
      </TrackerProvider>
    </AppStateProvider>
  );
}

describe("Integrated tracker products tab", () => {
  beforeEach(() => {
    window.localStorage.clear();
    writeSavedProducts([buildSampleSavedProducts("2026-08-02")[0]]);
  });

  it("shows real saved-product details and repeat-safe management actions", () => {
    renderProducts();
    expect(screen.getByRole("heading", { name: "Products" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Sunshine Friendship Bracelets" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /view details/i }));
    expect(screen.getByText(/kids and families shopping/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /duplicate/i }));
    expect(screen.getByRole("heading", { name: "Sunshine Friendship Bracelets Copy" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /delete sunshine friendship bracelets copy/i }));
    fireEvent.click(screen.getByRole("button", { name: "Delete?" }));
    expect(screen.queryByRole("heading", { name: "Sunshine Friendship Bracelets Copy" })).not.toBeInTheDocument();
  });

  it("opens the existing product editor from inside the tracker", () => {
    renderProducts();
    fireEvent.click(screen.getByRole("button", { name: /edit product/i }));
    expect(screen.getByText("Product editor")).toBeInTheDocument();
  });

  it("uses LaunchPad as the home button", () => {
    renderProducts();
    fireEvent.click(screen.getByRole("button", { name: "LaunchPad" }));
    expect(screen.getByText("LaunchPad home")).toBeInTheDocument();
  });

  it("does not offer cloud login in a device-only release", () => {
    renderProducts();
    expect(screen.queryByRole("button", { name: "Log in" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "GuestSaving locally" })).toBeInTheDocument();
  });

  it("masks every derived cost and break-even value for an incomplete saved plan", () => {
    const product = buildSampleSavedProducts("2026-08-02")[0];
    product.variableCosts[0].name = "";
    writeSavedProducts([product]);

    renderProducts();
    expect(screen.getAllByText("Add costs to calculate")).toHaveLength(3);

    fireEvent.click(screen.getByRole("button", { name: /view details/i }));
    expect(screen.getAllByText("Add costs to calculate")).toHaveLength(4);
    expect(screen.queryByText(`${product.summary.breakEvenUnits} units`)).not.toBeInTheDocument();
  });

  it("clears tracker references before deleting a saved product", async () => {
    const product = readSavedProducts()[0];
    window.localStorage.setItem("launchpad_tracker_v1", JSON.stringify({
      inventory: [{ id: "inv-linked", savedProductId: product.id, name: "Bracelet", quantityMade: 2, quantitySold: 0, costPerItem: 1, sellingPrice: 6, lowStockAt: 1 }],
      materials: [],
      sales: [{ id: "sale-linked", date: "2026-08-01", productName: "Bracelet", savedProductId: product.id, inventoryItemId: "inv-linked", quantity: 1, pricePerUnit: 6, note: "" }],
      expenses: [],
      goals: [],
      productionRecords: [{ id: "production-linked", producedAt: "2026-08-01", trackerProductId: "inv-linked", savedProductId: product.id, productName: "Bracelet", quantityMade: 2, suppliesUsed: [] }],
      events: [],
      feedback: [],
    }));

    renderProducts();
    fireEvent.click(screen.getByRole("button", { name: /delete sunshine friendship bracelets/i }));
    fireEvent.click(screen.getByRole("button", { name: "Delete?" }));

    await waitFor(() => {
      const tracker = JSON.parse(window.localStorage.getItem("launchpad_tracker_v1") ?? "{}") as {
        inventory: Array<{ savedProductId: string | null }>;
        sales: Array<{ savedProductId: string | null }>;
        productionRecords: Array<{ savedProductId: string | null }>;
      };
      expect(tracker.inventory[0].savedProductId).toBeNull();
      expect(tracker.sales[0].savedProductId).toBeNull();
      expect(tracker.productionRecords[0].savedProductId).toBeNull();
    });
  });
});
