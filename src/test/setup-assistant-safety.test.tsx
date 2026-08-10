import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import {
  APP_STATE_STORAGE_KEY,
  AppStateProvider,
  useAppState,
  type AppState,
} from "@/context/AppStateContext";
import { SetupFlowAssistant } from "@/components/ui/setup-flow-assistant";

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
  return <output aria-label="Current fixed costs">{state.fixedCosts.map((item) => item.name).join(", ")}</output>;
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
    window.localStorage.clear();
    seedSetupState();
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
  });
});
