import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { TrackerProvider } from "@/context/TrackerContext";
import TrackerPage from "@/pages/TrackerPage";

const TRACKER_STORAGE_KEY = "launchpad_tracker_v1";

function renderTab(tab: string) {
  return render(
    <TrackerProvider>
      <MemoryRouter initialEntries={[`/tracker?tab=${tab}`]}>
        <TrackerPage />
      </MemoryRouter>
    </TrackerProvider>
  );
}

function seedTracker(data: Record<string, unknown>) {
  window.localStorage.setItem(
    TRACKER_STORAGE_KEY,
    JSON.stringify({
      inventory: [],
      materials: [],
      sales: [],
      expenses: [],
      events: [],
      goals: [],
      feedback: [],
      ...data,
    })
  );
}

// Regression tests for the H5 (over-production) and H6 (fractional sales)
// UI guards, exercised through the real Tracker page.
describe("Tracker inventory & sales form guards (H5, H6)", () => {
  beforeEach(() => window.localStorage.clear());

  it("H6: disables Save Sale and shows an error for a fractional inventory quantity", () => {
    seedTracker({
      inventory: [
        { id: "inv-1", savedProductId: null, name: "NovaKnots", quantityMade: 20, quantitySold: 0, costPerItem: 1, sellingPrice: 8, lowStockAt: "" },
      ],
    });
    renderTab("sales");

    fireEvent.click(screen.getByRole("button", { name: /record a sale/i }));

    fireEvent.change(screen.getByRole("combobox"), { target: { value: "inv:inv-1" } });
    const quantityInput = screen.getByPlaceholderText("1");
    fireEvent.change(quantityInput, { target: { value: "1.5" } });

    expect(screen.getByText(/whole number of NovaKnots/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /save sale/i })).toBeDisabled();

    // A whole number clears the error and enables saving.
    fireEvent.change(quantityInput, { target: { value: "2" } });
    expect(screen.queryByText(/whole number of NovaKnots/i)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /save sale/i })).toBeEnabled();
  });

  it("labels remaining retail inventory as Revenue if sold", () => {
    seedTracker({
      inventory: [
        { id: "inv-value", savedProductId: null, name: "Bracelet", quantityMade: 10, quantitySold: 3, costPerItem: 1, sellingPrice: 5, lowStockAt: 1 },
      ],
    });
    renderTab("inventory");

    expect(screen.getByText("Revenue if sold")).toBeInTheDocument();
    expect(screen.getByText("$35.00")).toBeInTheDocument();
    expect(screen.queryByText("Inventory value")).not.toBeInTheDocument();
  });

  it("gives tracker icon-only edit and delete controls a 44px target", () => {
    seedTracker({
      materials: [
        { id: "mat-target", name: "Beads", quantityAvailable: 20, unitType: "beads", cost: 4, supplier: "", usedForProductId: null, usedForProductName: "", lowStockAt: 5 },
      ],
    });
    renderTab("inventory");

    expect(screen.getByRole("button", { name: "Edit material Beads" })).toHaveClass("min-h-11", "min-w-11");
    expect(screen.getByRole("button", { name: "Delete material Beads" })).toHaveClass("min-h-11", "min-w-11");
    expect(screen.getByRole("button", { name: "Account settings" })).toHaveClass("h-11", "w-11", "shrink-0");
  });

  it("H5: disables Add Made Products and shows a shortage when using more material than exists", () => {
    seedTracker({
      inventory: [
        { id: "inv-1", savedProductId: null, name: "Glow Bracelet", quantityMade: 0, quantitySold: 0, costPerItem: "", sellingPrice: "", lowStockAt: "" },
      ],
      materials: [
        { id: "mat-1", name: "Glow cord", quantityAvailable: 25, unitType: "pieces", cost: 10, supplier: "", usedForProductId: null, usedForProductName: "", lowStockAt: "" },
      ],
    });
    renderTab("inventory");

    fireEvent.click(screen.getByRole("button", { name: /make product/i }));

    const makeForm = screen.getByText("Make Product").closest("div")!;
    // First combobox = which product; second = material used.
    const productSelect = within(makeForm).getAllByRole("combobox")[0];
    fireEvent.change(productSelect, { target: { value: "inv:inv-1" } });

    // Two inputs share the "e.g. 10" placeholder: [0] = how many made, [1] = amount used.
    const qtyInputs = within(makeForm).getAllByPlaceholderText("e.g. 10");
    fireEvent.change(qtyInputs[0], { target: { value: "5" } });

    const materialSelect = within(makeForm).getAllByRole("combobox")[1];
    fireEvent.change(materialSelect, { target: { value: "mat-1" } });

    fireEvent.change(qtyInputs[1], { target: { value: "30" } });

    expect(screen.getByText(/only have 25 pieces of Glow cord/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /add made products/i })).toBeDisabled();

    // Reducing usage to within available stock re-enables the button.
    fireEvent.change(qtyInputs[1], { target: { value: "20" } });
    expect(screen.queryByText(/only have 25 pieces of Glow cord/i)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /add made products/i })).toBeEnabled();
  });

  it("blocks negative inventory and supply values with visible guidance", () => {
    renderTab("inventory");

    fireEvent.click(screen.getByRole("button", { name: /add product/i }));
    fireEvent.change(screen.getByPlaceholderText(/friendship bracelet/i), { target: { value: "Negative product" } });
    fireEvent.change(screen.getByPlaceholderText("e.g. 20"), { target: { value: "-3" } });
    expect(screen.getByText(/whole numbers of 0 or more/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /save product/i })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: /cancel/i }));
    fireEvent.click(screen.getAllByRole("button", { name: /buy supplies/i })[0]);
    fireEvent.change(screen.getByPlaceholderText(/beads, paper bags/i), { target: { value: "Bad beads" } });
    fireEvent.change(screen.getByPlaceholderText("e.g. 50"), { target: { value: "5" } });
    fireEvent.change(screen.getByPlaceholderText("0.00"), { target: { value: "-9" } });
    expect(screen.getByText(/total cost of \$0 or more/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /save supplies/i })).toBeDisabled();
  });

  it("resets quantity and price when switching from inventory to another product", () => {
    seedTracker({
      inventory: [
        { id: "inv-1", savedProductId: null, name: "NovaKnots", quantityMade: 20, quantitySold: 0, costPerItem: 1, sellingPrice: 8.5, lowStockAt: "" },
      ],
    });
    renderTab("sales");

    const product = screen.getByRole("combobox");
    fireEvent.change(product, { target: { value: "inv:inv-1" } });
    fireEvent.change(screen.getByPlaceholderText("1"), { target: { value: "999" } });
    fireEvent.change(product, { target: { value: "other" } });

    expect(screen.getByPlaceholderText("1")).toHaveValue(1);
    expect(screen.getByPlaceholderText("0.00")).toHaveValue(null);
  });
});
