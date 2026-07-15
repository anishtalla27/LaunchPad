import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { TrackerProvider } from "@/context/TrackerContext";
import TrackerPage from "@/pages/TrackerPage";

const STORAGE_KEY = "priceit_tracker_v1";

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

    expect(await screen.findByText(/Recorded 2 Glow Bracelets sold/i)).toBeInTheDocument();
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

    expect(await screen.findByText(/Deleted the duplicate table fee/i)).toBeInTheDocument();
    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}") as { expenses: Array<{ id: string }> };
      expect(saved.expenses.map((item) => item.id)).toEqual(["exp-keep"]);
    });
  });
});
