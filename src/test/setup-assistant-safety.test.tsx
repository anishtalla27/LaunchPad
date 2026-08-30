import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import {
  APP_STATE_STORAGE_KEY,
  AppStateProvider,
  useAppState,
  type AppState,
} from "@/context/AppStateContext";
import { SetupFlowAssistant } from "@/components/ui/setup-flow-assistant";
import { SetupAssistantTrigger } from "@/components/ui/setup-assistant-trigger";
import { fixedCostAnswer } from "@/lib/setup-assistant-grounding";

function seedSetupState() {
  const state: AppState = {
    journeyMode: "create",
    activeSavedProductId: null,
    productInfo: {
      id: "product-assistant-safety",
      productName: "Friendship Bracelets",
      productDescription: "Colorful bracelets made for friends.",
      targetCustomer: "Kids who want small gifts",
      specialFeature: "Custom colors",
      category: "Handmade accessories",
      currentChallenge: "",
      improvementGoal: "",
      inspiration: "",
    },
    fixedCosts: [],
    variableCosts: [],
    pricing: { sellingPrice: 6, unitsPerMonth: 20 },
    improvementDraft: {
      currentProblem: "",
      currentPrice: "",
      currentCosts: "",
      proposedChange: "",
      expectedBenefit: "",
    },
  };
  window.localStorage.setItem(APP_STATE_STORAGE_KEY, JSON.stringify(state));
}

function SetupStateProbe() {
  const { state } = useAppState();
  return (
    <>
      <output aria-label="Current fixed costs">{state.fixedCosts.map((item) => item.name).join(", ")}</output>
      <output aria-label="Current pricing">{`${state.pricing.sellingPrice}|${state.pricing.unitsPerMonth}`}</output>
    </>
  );
}

function renderSetupAssistant() {
  return render(
    <AppStateProvider>
      <MemoryRouter initialEntries={["/setup/fixed-costs"]}>
        <SetupFlowAssistant />
        <SetupStateProbe />
      </MemoryRouter>
    </AppStateProvider>
  );
}

describe("Setup assistant safety controls", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    seedSetupState();
  });

  it("answers the reported fixed-cost total from deterministic monthly equivalents", () => {
    const state = JSON.parse(window.localStorage.getItem(APP_STATE_STORAGE_KEY) ?? "{}") as AppState;
    state.fixedCosts = [
      { id: "monthly", name: "Booth rent", totalCost: 55, type: "monthly", monthsOfUse: "", category: "Rent" },
      { id: "annual", name: "Website", totalCost: 120, type: "one-time", monthsOfUse: 12, category: "Other" },
      { id: "equipment", name: "Tools", totalCost: 30, type: "one-time", monthsOfUse: 10, category: "Equipment" },
    ];

    expect(fixedCostAnswer("What are all my fixed costs each month?", state)).toContain("$55.00 + $10.00 + $3.00 = $68.00");
  });

  it("submits the setup helper with Enter exactly once", async () => {
    const user = userEvent.setup();
    renderSetupAssistant();
    await user.click(screen.getByRole("button", { name: /open assistant chat/i }));
    const input = screen.getByPlaceholderText("Type a message...");
    await user.type(input, "Add table fee as a monthly fixed cost for $12 Rent");
    await user.keyboard("{Enter}");

    await waitFor(() => expect(screen.getByLabelText("Current fixed costs")).toHaveTextContent("table fee"));
    expect(screen.getAllByText("Add table fee as a monthly fixed cost for $12 Rent")).toHaveLength(1);
  });

  it("shows the privacy summary and undoes a fixed-cost change", async () => {
    const user = userEvent.setup();
    renderSetupAssistant();
    await user.click(screen.getByRole("button", { name: /open assistant chat/i }));

    expect(screen.getByText(/planning helper, not professional advice/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /open ai and privacy information/i }));
    expect(screen.getByRole("dialog", { name: /ai and privacy/i })).toBeInTheDocument();
    expect(screen.getByText(/do not share your full name/i)).toBeInTheDocument();
    expect(screen.getByText(/does not replace a full privacy policy/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /close ai and privacy/i }));

    await user.type(screen.getByPlaceholderText("Type a message..."), "Add table fee as a monthly fixed cost for $12 Rent");
    await user.click(screen.getByRole("button", { name: /send message to helper/i }));
    await waitFor(() => expect(screen.getByLabelText("Current fixed costs")).toHaveTextContent("table fee"));

    await user.click(screen.getByRole("button", { name: /open ai change history/i }));
    expect(screen.getByRole("dialog", { name: /ai changes this session/i })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /undo added table fee/i }));
    await waitFor(() => expect(screen.getByLabelText("Current fixed costs")).toBeEmptyDOMElement());
    expect(screen.getAllByText(/undid: added table fee/i)).not.toHaveLength(0);
  });

  // Regression: while collapsed the panel was only faded out, so its message box and
  // buttons still took keyboard focus and were announced by screen readers.
  it("keeps the collapsed panel out of the keyboard and screen-reader path", async () => {
    const user = userEvent.setup();
    const { container } = renderSetupAssistant();

    const panel = container.querySelector("div[aria-hidden]");
    expect(panel).toHaveAttribute("inert");
    expect(panel).toHaveAttribute("aria-hidden", "true");
    expect(document.documentElement).not.toHaveAttribute("data-assistant-open");

    await user.click(screen.getByRole("button", { name: /open assistant chat/i }));
    expect(container.querySelector("div[aria-hidden]")).not.toHaveAttribute("inert");
    // Signals the page to reserve room so the panel cannot cover a clickable control.
    expect(document.documentElement).toHaveAttribute("data-assistant-open", "true");

    await user.click(screen.getByRole("button", { name: /close assistant/i }));
    expect(document.documentElement).not.toHaveAttribute("data-assistant-open");
    expect(screen.getByRole("button", { name: /open assistant chat/i })).toHaveFocus();
  });

  it("opens from the mobile workspace trigger and restores focus when closed", async () => {
    const user = userEvent.setup();
    render(
      <AppStateProvider>
        <MemoryRouter initialEntries={["/setup/costs"]}>
          <SetupAssistantTrigger />
          <SetupFlowAssistant />
        </MemoryRouter>
      </AppStateProvider>
    );

    const trigger = screen.getAllByRole("button", { name: /open assistant chat/i })[0];
    await user.click(trigger);
    expect(screen.getByRole("dialog", { name: "LaunchPad Helper" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /close assistant/i }));
    expect(trigger).toHaveFocus();
  });

  it("executes both parts of a compound pricing request and records both changes", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify({ message: { tool_calls: [
        { id: "price-call", function: { name: "update_selling_price", arguments: JSON.stringify({ price: 9.5 }) } },
        { id: "sales-call", function: { name: "update_monthly_sales", arguments: JSON.stringify({ units: 45 }) } },
      ] } }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ message: { content: "Both changes are ready." } }), { status: 200 }));
    const user = userEvent.setup();
    renderSetupAssistant();
    await user.click(screen.getByRole("button", { name: /open assistant chat/i }));

    await user.type(
      screen.getByPlaceholderText("Type a message..."),
      "Set the price to $9.50 and monthly sales to 45 per month"
    );
    await user.click(screen.getByRole("button", { name: /send message to helper/i }));

    await waitFor(() => expect(screen.getByLabelText("Current pricing")).toHaveTextContent("9.5|45"));
    expect(globalThis.fetch).toHaveBeenCalledTimes(2);
    expect(screen.getByText(/succeeded: updated selling price/i)).toBeInTheDocument();
    expect(screen.getByText(/succeeded: updated expected monthly sales/i)).toBeInTheDocument();
    const historyButton = screen.getByRole("button", { name: /open ai change history/i });
    expect(historyButton).toHaveAccessibleName(/2 active changes/i);
    await user.click(historyButton);
    const history = screen.getByRole("dialog", { name: /ai changes this session/i });
    expect(history).toBeInTheDocument();
    expect(within(history).getByText(/updated selling price/i)).toBeInTheDocument();
    expect(within(history).getByText(/updated expected monthly sales/i)).toBeInTheDocument();
  });

  it("answers a clear improvement question before asking for more details", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const user = userEvent.setup();
    renderSetupAssistant();
    await user.click(screen.getByRole("button", { name: /open assistant chat/i }));

    await user.type(
      screen.getByPlaceholderText("Type a message..."),
      "I sell brownie flights to classmates. What one practical improvement should I test first?"
    );
    await user.click(screen.getByRole("button", { name: /send message to helper/i }));

    expect(await screen.findByText(/ask 3 classmates to compare/i)).toBeInTheDocument();
    expect(screen.getByText(/keeping the price the same/i)).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("does not give authoritative food-safety timing advice", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const user = userEvent.setup();
    renderSetupAssistant();
    await user.click(screen.getByRole("button", { name: /open assistant chat/i }));

    await user.type(
      screen.getByPlaceholderText("Type a message..."),
      "Can I leave brownie flights unrefrigerated all day at a school event?"
    );
    await user.click(screen.getByRole("button", { name: /send message to helper/i }));

    expect(await screen.findByText(/can't confirm that food is safe/i)).toBeInTheDocument();
    expect(screen.getByText(/parent or teacher and the event organizer/i)).toBeInTheDocument();
    expect(screen.queryByText(/two hours/i)).not.toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
