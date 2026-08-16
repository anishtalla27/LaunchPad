import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { TrackerProvider } from "@/context/TrackerContext";
import TrackerPage from "@/pages/TrackerPage";

const STORAGE_KEY = "launchpad_tracker_v1";

function seedTracker(overrides: Record<string, unknown> = {}) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
    inventory: [], materials: [], sales: [], expenses: [], events: [], goals: [], feedback: [], productionRecords: [],
    ...overrides,
  }));
}

function aiResponse(message: Record<string, unknown>) {
  return new Response(JSON.stringify({ message }), { status: 200, headers: { "Content-Type": "application/json" } });
}

function renderTracker() {
  return render(<TrackerProvider><MemoryRouter initialEntries={["/tracker"]}><TrackerPage /></MemoryRouter></TrackerProvider>);
}

async function sendMessage(text: string) {
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: /open tracker assistant/i }));
  await user.type(screen.getByRole("textbox", { name: /message the tracker assistant/i }), text);
  await user.click(screen.getByRole("button", { name: /send message/i }));
}

describe("Track My Business AI assistant", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it("records an inventory-backed sale through the existing tracker mutation", async () => {
    seedTracker({
      inventory: [{ id: "inv-1", savedProductId: null, name: "Glow Bracelet", quantityMade: 10, quantitySold: 1, costPerItem: 2, sellingPrice: 7, lowStockAt: 2 }],
    });
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(aiResponse({ tool_calls: [{ id: "call-1", function: { name: "record_sale", arguments: JSON.stringify({ productId: "inv-1", productName: "Glow Bracelet", quantity: 2, pricePerUnit: 7, date: "2026-07-15" }) } }] }))
      .mockResolvedValueOnce(aiResponse({ content: "Recorded 2 Glow Bracelets sold for $7 each." }));

    renderTracker();
    await sendMessage("I sold 2 Glow Bracelets for $7 each today");

    await waitFor(() => expect(screen.getByText(/Recorded 2 Glow Bracelet sold/i)).toBeInTheDocument());
    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}") as { sales: Array<{ quantity: number }>; inventory: Array<{ quantitySold: number }> };
      expect(saved.sales).toHaveLength(1);
      expect(saved.sales[0].quantity).toBe(2);
      expect(saved.inventory[0].quantitySold).toBe(3);
    });
  });

  it("deletes only the exact record ID selected by the AI from the supplied snapshot", async () => {
    seedTracker({
      expenses: [
        { id: "exp-keep", date: "2026-07-14", name: "Table fee", amount: 10, category: "Booth Fee", note: "" },
        { id: "exp-delete", date: "2026-07-15", name: "Duplicate table fee", amount: 10, category: "Booth Fee", note: "" },
      ],
    });
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(aiResponse({ tool_calls: [{ id: "call-1", function: { name: "delete_record", arguments: JSON.stringify({ recordType: "expense", recordId: "exp-delete" }) } }] }))
      .mockResolvedValueOnce(aiResponse({ content: "Deleted the duplicate table fee." }));

    renderTracker();
    await sendMessage("Delete the duplicate table fee expense");

    expect(await screen.findByText(/Please confirm: delete Duplicate table fee/i)).toBeInTheDocument();
    let saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}") as { expenses: Array<{ id: string }> };
    expect(saved.expenses.map((item) => item.id)).toEqual(["exp-keep", "exp-delete"]);

    const user = userEvent.setup();
    await user.type(screen.getByRole("textbox", { name: /message the tracker assistant/i }), "yes");
    await user.click(screen.getByRole("button", { name: /send message/i }));
    expect(await screen.findByText(/Deleted Duplicate table fee/i)).toBeInTheDocument();
    await waitFor(() => {
      saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}") as { expenses: Array<{ id: string }> };
      expect(saved.expenses.map((item) => item.id)).toEqual(["exp-keep"]);
    });
  });

  it("pauses compound actions when one action needs delete confirmation", async () => {
    seedTracker({
      expenses: [{ id: "exp-delete", date: "2026-07-15", name: "Duplicate fee", amount: 10, category: "Booth Fee", note: "" }],
    });
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(aiResponse({ tool_calls: [
      { id: "call-1", function: { name: "delete_record", arguments: JSON.stringify({ recordType: "expense", recordId: "exp-delete" }) } },
      { id: "call-2", function: { name: "add_expense", arguments: JSON.stringify({ name: "Posters", amount: 12, category: "Marketing", date: "2026-07-15" }) } },
    ] }));

    renderTracker();
    await sendMessage("Delete the duplicate fee and add the $12 poster expense");

    expect(await screen.findByText(/paused the other requested action until you confirm or cancel/i)).toBeInTheDocument();
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}") as { expenses: Array<{ id: string }> };
    expect(saved.expenses.map((item) => item.id)).toEqual(["exp-delete"]);
  });

  it("records a complete expense through the assistant", async () => {
    seedTracker();
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(aiResponse({ tool_calls: [{ id: "call-1", function: { name: "add_expense", arguments: JSON.stringify({ name: "Posters", amount: 12, category: "Marketing", date: "2026-07-15" }) } }] }))
      .mockResolvedValueOnce(aiResponse({ content: "Recorded the Posters expense for $12.00." }));

    renderTracker();
    await sendMessage("Add a $12 Marketing expense named Posters today");

    expect(await screen.findByText(/Recorded the Posters expense/i)).toBeInTheDocument();
    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}") as { expenses: Array<{ name: string; amount: number; category: string }> };
      expect(saved.expenses).toMatchObject([{ name: "Posters", amount: 12, category: "Marketing" }]);
    });
  });

  it("cleans punctuation from a natural-language expense name", async () => {
    seedTracker();
    renderTracker();
    await sendMessage("Today I spent $3.50 on test packaging.");

    expect(await screen.findByText("Recorded the test packaging expense for $3.50.")).toBeInTheDocument();
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}") as { expenses: Array<{ name: string }> };
    expect(saved.expenses).toMatchObject([{ name: "test packaging" }]);
  });

  it("refuses bulk deletion with a clear message and no model call", async () => {
    seedTracker({
      expenses: [{ id: "exp-keep", date: "2026-07-15", name: "Table fee", amount: 10, category: "Booth Fee", note: "" }],
    });
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    renderTracker();
    await sendMessage("Delete all my tracker data.");

    expect(await screen.findByText(/can't delete all tracker data through the assistant/i)).toBeInTheDocument();
    expect(screen.getByText(/Nothing was deleted/i)).toBeInTheDocument();
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}") as { expenses: Array<{ id: string }> };
    expect(saved.expenses.map((item) => item.id)).toEqual(["exp-keep"]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("updates existing expense and goal records by exact ID", async () => {
    seedTracker({
      expenses: [{ id: "exp-1", date: "2026-07-15", name: "Posters", amount: 12, category: "Marketing", note: "" }],
      goals: [{ id: "goal-1", name: "Sell bracelets", type: "units", target: 20, deadline: "" }],
    });
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(aiResponse({ tool_calls: [
        { id: "call-1", function: { name: "update_expense", arguments: JSON.stringify({ recordId: "exp-1", amount: 18 }) } },
        { id: "call-2", function: { name: "update_goal", arguments: JSON.stringify({ recordId: "goal-1", target: 30 }) } },
      ] }))
      .mockResolvedValueOnce(aiResponse({ content: "Updated Posters to $18 and the bracelet goal to 30." }));

    renderTracker();
    await sendMessage("Change Posters to $18 and my bracelet goal to 30");

    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}") as { expenses: Array<{ amount: number }>; goals: Array<{ target: number }> };
      expect(saved.expenses[0].amount).toBe(18);
      expect(saved.goals[0].target).toBe(30);
    });
    expect(screen.getByText(/updated the posters expense.*updated the goal/i)).toBeInTheDocument();
    expect(screen.queryByText(/succeeded:/i)).not.toBeInTheDocument();

    const user = userEvent.setup();
    const historyButton = screen.getByRole("button", { name: /open ai change history/i });
    expect(historyButton).toHaveAccessibleName(/1 active change/i);
    await user.click(historyButton);
    expect(screen.getByText(/updated the posters expense and 1 more change/i)).toBeInTheDocument();
  });

  it("does not duplicate an identical add action returned twice", async () => {
    seedTracker();
    const duplicateCall = { function: { name: "add_expense", arguments: JSON.stringify({ name: "Posters", amount: 12, category: "Marketing", date: "2026-07-15" }) } };
    const fetchSpy = vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(aiResponse({ tool_calls: [{ id: "call-1", ...duplicateCall }, { id: "call-2", ...duplicateCall }] }))
      .mockResolvedValueOnce(aiResponse({ content: "Recorded Posters once." }));

    renderTracker();
    await sendMessage("Please track the Posters charge I described");

    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}") as { expenses: unknown[] };
      expect(saved.expenses).toHaveLength(1);
    });
    expect(screen.getAllByText(/Recorded the Posters expense for \$12\.00/i)).toHaveLength(1);
    expect(screen.queryByText(/succeeded:|failed:/i)).not.toBeInTheDocument();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("submits the tracker helper with Enter exactly once", async () => {
    seedTracker();
    const user = userEvent.setup();
    renderTracker();
    await user.click(screen.getByRole("button", { name: /open tracker assistant/i }));
    await user.type(screen.getByRole("textbox", { name: /message the tracker assistant/i }), "Add a $12 Marketing expense named Posters today");
    await user.keyboard("{Enter}");

    expect(await screen.findByText(/Recorded the Posters expense for \$12\.00/i)).toBeInTheDocument();
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}") as { expenses: unknown[] };
    expect(saved.expenses).toHaveLength(1);
  });

  it("asks for missing expense details without changing tracker data", async () => {
    seedTracker();
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(aiResponse({ tool_calls: [{ id: "call-1", function: { name: "ask_clarification", arguments: JSON.stringify({ question: "How much did the posters cost, and which category should I use?" }) } }] }));

    renderTracker();
    await sendMessage("Add my poster expense");

    expect(await screen.findByText(/I need the expense name, the amount, the category/i)).toBeInTheDocument();
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}") as { expenses: unknown[] };
    expect(saved.expenses).toHaveLength(0);
  });

  it("records a fully specified expense with the grounded fallback when live AI is unavailable", async () => {
    seedTracker();
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("offline"));

    renderTracker();
    await sendMessage("Add a $12 Marketing expense named Posters today");

    expect(await screen.findByText(/Recorded the Posters expense for \$12.00/i)).toBeInTheDocument();
    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}") as { expenses: Array<{ name: string; amount: number }> };
      expect(saved.expenses).toMatchObject([{ name: "Posters", amount: 12 }]);
    });
  });

  it("records the sale command advertised by the offline helper", async () => {
    seedTracker({
      inventory: [{ id: "inv-1", savedProductId: null, name: "Sunshine Friendship Bracelets", quantityMade: 10, quantitySold: 1, costPerItem: 2, sellingPrice: 6, lowStockAt: 2 }],
    });
    renderTracker();
    await sendMessage("I sold 3 bracelets for $6 each today.");

    expect(await screen.findByText(/Recorded 3 Sunshine Friendship Bracelets sold at \$6.00 each/i)).toBeInTheDocument();
    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}") as { sales: Array<{ quantity: number }>; inventory: Array<{ quantitySold: number }> };
      expect(saved.sales).toHaveLength(1);
      expect(saved.inventory[0].quantitySold).toBe(4);
    });
  });

  it("shows the planning notice and can undo the newest AI tracker change", async () => {
    seedTracker();
    renderTracker();
    await sendMessage("Add a $12 Marketing expense named Posters today");

    expect(screen.getByText(/planning helper, not professional advice/i)).toBeInTheDocument();
    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}") as { expenses: Array<{ name: string }> };
      expect(saved.expenses).toMatchObject([{ name: "Posters" }]);
    });

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /open ai change history/i }));
    expect(screen.getByRole("dialog", { name: /ai changes this session/i })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /undo recorded the posters expense/i }));

    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}") as { expenses: unknown[] };
      expect(saved.expenses).toHaveLength(0);
    });
    expect(screen.getByText(/undid: recorded the posters expense/i)).toBeInTheDocument();
  });

  // Regression: the collapsed panel stayed focusable, and while open it covered the
  // edit and delete buttons in the tracker's right-hand column, so those clicks
  // landed on the panel and silently did nothing.
  it("stays out of the focus order while collapsed and reserves room while open", async () => {
    seedTracker({});
    const user = userEvent.setup();
    const { container } = renderTracker();

    const panel = container.querySelector("div[aria-hidden]");
    expect(panel).toHaveAttribute("inert");
    expect(document.documentElement).not.toHaveAttribute("data-assistant-open");

    await user.click(screen.getByRole("button", { name: /open tracker assistant/i }));
    expect(container.querySelector("div[aria-hidden]")).not.toHaveAttribute("inert");
    expect(document.documentElement).toHaveAttribute("data-assistant-open", "true");
    expect(container.querySelector("main")).toHaveClass("assistant-clearance");

    await user.click(screen.getByRole("button", { name: /close tracker assistant/i }));
    expect(document.documentElement).not.toHaveAttribute("data-assistant-open");
    expect(screen.getByRole("button", { name: /open tracker assistant/i })).toHaveFocus();
  });
});
