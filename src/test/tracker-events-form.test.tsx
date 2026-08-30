import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { TrackerProvider } from "@/context/TrackerContext";
import TrackerPage from "@/pages/TrackerPage";

function renderTab(tab: string) {
  return render(
    <TrackerProvider>
      <MemoryRouter initialEntries={[`/tracker?tab=${tab}`]}>
        <TrackerPage />
      </MemoryRouter>
    </TrackerProvider>
  );
}

describe("Tracker navigation without Events or Insights", () => {
  beforeEach(() => window.localStorage.clear());

  it("renders only the six supported tracker sections", () => {
    renderTab("overview");
    const expected = ["Overview", "Products", "Inventory", "Sales", "Expenses", "Goals"];
    const desktop = within(screen.getByRole("navigation", { name: "Business tracker sections" }));
    const mobile = within(screen.getByRole("navigation", { name: "Mobile business tracker sections" }));

    for (const label of expected) {
      expect(desktop.getByRole("button", { name: label })).toBeInTheDocument();
      expect(mobile.getByRole("button", { name: label })).toBeInTheDocument();
    }
    expect(desktop.queryByRole("button", { name: /events|insights/i })).not.toBeInTheDocument();
    expect(mobile.queryByRole("button", { name: /events|insights/i })).not.toBeInTheDocument();
    expect(mobile.getByRole("button", { name: "Helper" })).toBeInTheDocument();
  });

  it("opens the mobile helper from the bottom navigation and restores focus", async () => {
    const user = userEvent.setup();
    renderTab("overview");
    const helper = screen.getByRole("button", { name: "Helper" });

    await user.click(helper);
    expect(screen.getByRole("dialog", { name: /track my business ai assistant/i })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /close tracker assistant/i }));
    expect(helper).toHaveFocus();
  });

  it.each(["events", "insights"])("falls back to Overview for the removed %s tab", (tab) => {
    renderTab(tab);
    expect(screen.getByRole("heading", { name: /hello, business owner/i })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Business tracker sections" })
      .querySelector('[aria-current="page"]')).toHaveTextContent("Overview");
  });
});
