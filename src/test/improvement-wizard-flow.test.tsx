import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AppStateProvider } from "@/context/AppStateContext";
import SetupPage from "@/pages/SetupPage";

const APP_STATE_STORAGE_KEY = "launchpad_app_state_v1";

function seedImproveJourney() {
  window.localStorage.setItem(
    APP_STATE_STORAGE_KEY,
    JSON.stringify({
      journeyMode: "improve",
      activeSavedProductId: null,
      productInfo: {
        id: "product-1",
        productName: "",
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
      improvementDraft: {
        currentProblem: "",
        currentPrice: "",
        currentCosts: "",
        proposedChange: "",
        expectedBenefit: "",
      },
    })
  );
}

function renderImproveSetup() {
  return render(
    <AppStateProvider>
      <MemoryRouter initialEntries={["/setup"]}>
        <Routes>
          <Route path="/setup" element={<SetupPage />} />
          <Route path="/setup/costs" element={<div>COSTS_PAGE_REACHED</div>} />
        </Routes>
      </MemoryRouter>
    </AppStateProvider>
  );
}

function continueWithText(fieldRoleName: RegExp, role: "textbox" | "spinbutton", text: string) {
  const input = screen.getByRole(role, { name: fieldRoleName });
  fireEvent.change(input, { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
}

// Regression tests for the QA report's "Improve a Current Product" bugs:
// the AI-gated interview repeatedly asked reworded variations of the same
// question and only advanced on near-exact chip wording. The new flow is a
// deterministic, locally-validated wizard — these tests drive it with real
// free-text answers (including ones that would have tripped the old
// question-word / word-count traps) and assert every question is asked
// exactly once, with no repeats, and that a final before/after-ready state
// is produced.
describe("Improve a Current Product — deterministic intake wizard", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("recognizes free-text answers in the child's own words and never repeats a question", async () => {
    seedImproveJourney();
    renderImproveSetup();

    expect(screen.getByText(/what's the name of the product you want to improve/i)).toBeInTheDocument();

    continueWithText(/product name/i, "textbox", "PocketPlan Cards");
    expect(screen.queryByText(/what's the name of the product you want to improve/i)).not.toBeInTheDocument();
    expect(screen.getByText(/in your own words, what does it do right now/i)).toBeInTheDocument();

    continueWithText(/what it is today/i, "textbox", "Cards that help kids plan their allowance");
    expect(screen.queryByText(/in your own words, what does it do right now/i)).not.toBeInTheDocument();
    expect(screen.getByText(/who buys it today/i)).toBeInTheDocument();

    // Deliberately starts with "Who" — the old isUnrelatedQuestion regex
    // treated any answer starting with a question word as an off-topic
    // question and rejected it. It must be accepted immediately here.
    continueWithText(/who buys it/i, "textbox", "Who buys it? Mostly students and teachers");
    expect(screen.queryByText(/^who buys it today\?$/i)).not.toBeInTheDocument();
    expect(screen.getByText(/what's the biggest problem with it right now/i)).toBeInTheDocument();

    continueWithText(/the problem/i, "textbox", "Not enough sales at school fairs");
    expect(screen.getByText(/what does it currently sell for/i)).toBeInTheDocument();

    continueWithText(/current price/i, "spinbutton", "5");
    expect(screen.getByText(/how much does it cost you to make one, today/i)).toBeInTheDocument();

    continueWithText(/current cost to make one/i, "spinbutton", "2");
    expect(screen.getByText(/what do you want to change or improve/i)).toBeInTheDocument();

    continueWithText(/your improvement idea/i, "textbox", "Add a waterproof coating");
    expect(screen.getByText(/what do you expect this change to do/i)).toBeInTheDocument();

    continueWithText(/expected benefit/i, "textbox", "More repeat customers and higher profit");

    await waitFor(() => {
      expect(screen.getByText("COSTS_PAGE_REACHED")).toBeInTheDocument();
    });

    const saved = JSON.parse(window.localStorage.getItem(APP_STATE_STORAGE_KEY) ?? "{}");
    expect(saved.productInfo.productName).toBe("PocketPlan Cards");
    expect(saved.productInfo.currentChallenge).toBe("Not enough sales at school fairs");
    expect(saved.productInfo.improvementGoal).toBe("Add a waterproof coating");
    expect(saved.improvementDraft.currentPrice).toBe(5);
    expect(saved.improvementDraft.currentCosts).toBe(2);
    expect(saved.improvementDraft.expectedBenefit).toBe("More repeat customers and higher profit");
  });

  it("shows a visible, editable summary of collected answers", () => {
    seedImproveJourney();
    renderImproveSetup();

    continueWithText(/product name/i, "textbox", "PocketPlan Cards");
    continueWithText(/what it is today/i, "textbox", "Cards that help kids plan their allowance");

    const summary = screen.getByText(/your answers so far/i).closest("div")!;
    expect(within(summary).getByText("PocketPlan Cards")).toBeInTheDocument();

    // Editing a previously-answered field jumps back to it without losing
    // the other already-collected answers.
    fireEvent.click(within(summary).getByRole("button", { name: /edit product name/i }));
    expect(screen.getByText(/what's the name of the product you want to improve/i)).toBeInTheDocument();
    const nameInput = screen.getByRole("textbox", { name: /product name/i }) as HTMLTextAreaElement;
    expect(nameInput.value).toBe("PocketPlan Cards");
  });

  it("provides a fallback to continue when local validation rejects a short-but-real answer", () => {
    seedImproveJourney();
    renderImproveSetup();

    continueWithText(/product name/i, "textbox", "PocketPlan Cards");

    const descriptionInput = screen.getByRole("textbox", { name: /what it is today/i });
    fireEvent.change(descriptionInput, { target: { value: "X" } });

    // Single-character input is below the permissive minimum — Continue is
    // disabled, but the fallback control lets the user proceed anyway.
    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();
    const fallback = screen.getByRole("button", { name: /this is my answer — continue anyway/i });
    fireEvent.click(fallback);

    expect(screen.getByText(/who buys it today/i)).toBeInTheDocument();
  });

  it("never offers the force-continue fallback for invalid money", () => {
    seedImproveJourney();
    renderImproveSetup();

    continueWithText(/product name/i, "textbox", "PocketPlan Cards");
    continueWithText(/what it is today/i, "textbox", "Cards for allowance plans");
    continueWithText(/who buys it/i, "textbox", "Students");
    continueWithText(/the problem/i, "textbox", "Costs are too high");

    fireEvent.change(screen.getByRole("spinbutton", { name: /current price/i }), { target: { value: "-5" } });
    expect(screen.getByText(/number that is 0 or greater/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /continue anyway/i })).not.toBeInTheDocument();
  });
});
