import { useEffect } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { isValidGoalTarget } from "@/lib/tracker-validation";
import { TrackerProvider, useTracker } from "@/context/TrackerContext";
import TrackerPage from "@/pages/TrackerPage";

type TrackerContextValue = ReturnType<typeof useTracker>;

function captureTracker() {
  const trackerRef: { current: TrackerContextValue | null } = { current: null };
  function Capture() {
    const tracker = useTracker();
    useEffect(() => {
      trackerRef.current = tracker;
    });
    return null;
  }
  render(
    <TrackerProvider>
      <Capture />
    </TrackerProvider>
  );
  return trackerRef;
}

function renderGoals() {
  return render(
    <TrackerProvider>
      <MemoryRouter initialEntries={["/tracker?tab=goals"]}>
        <TrackerPage />
      </MemoryRouter>
    </TrackerProvider>
  );
}

describe("isValidGoalTarget (M7)", () => {
  it("allows an unset target but rejects zero/negative numbers", () => {
    expect(isValidGoalTarget("")).toBe(true);
    expect(isValidGoalTarget(100)).toBe(true);
    expect(isValidGoalTarget(0)).toBe(false);
    expect(isValidGoalTarget(-100)).toBe(false);
    expect(isValidGoalTarget(NaN)).toBe(false);
  });
});

describe("Goal data-layer validation (M7)", () => {
  beforeEach(() => window.localStorage.clear());

  it("rejects a goal with a negative target", () => {
    const tracker = captureTracker();
    act(() => {
      tracker.current!.addGoal({ name: "Bad goal", type: "money", target: -100, deadline: "" });
    });
    expect(tracker.current!.data.goals).toHaveLength(0);
  });

  it("accepts a goal with a positive target", () => {
    const tracker = captureTracker();
    act(() => {
      tracker.current!.addGoal({ name: "Save $100", type: "money", target: 100, deadline: "" });
    });
    expect(tracker.current!.data.goals).toHaveLength(1);
  });
});

describe("Goals form (M6, M7)", () => {
  beforeEach(() => window.localStorage.clear());

  it("M7: shows an error and does not save a negative target", () => {
    renderGoals();
    fireEvent.click(screen.getByRole("button", { name: /add goal/i }));

    fireEvent.change(screen.getByPlaceholderText(/save up \$100/i), { target: { value: "My goal" } });
    // money target field
    fireEvent.change(screen.getByPlaceholderText("100.00"), { target: { value: "-100" } });

    fireEvent.click(screen.getByRole("button", { name: /save goal/i }));

    expect(screen.getByText(/target greater than 0/i)).toBeInTheDocument();
    expect(screen.queryByText("My goal", { selector: "p.text-base" })).not.toBeInTheDocument();
  });

  it("M6: a custom goal captures a unit name and target, then supports manual progress", () => {
    renderGoals();
    fireEvent.click(screen.getByRole("button", { name: /add goal/i }));

    fireEvent.change(screen.getByPlaceholderText(/save up \$100/i), { target: { value: "Grow followers" } });
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "custom" } });

    fireEvent.change(screen.getByPlaceholderText(/followers, flyers/i), { target: { value: "followers" } });
    fireEvent.change(screen.getByPlaceholderText("e.g. 50"), { target: { value: "30" } });

    fireEvent.click(screen.getByRole("button", { name: /save goal/i }));

    // The saved custom goal appears with its unit and a manual updater.
    expect(screen.getByText("Grow followers")).toBeInTheDocument();
    const currentInput = screen.getByLabelText(/current followers for Grow followers/i) as HTMLInputElement;
    expect(currentInput).toBeInTheDocument();

    // Bump progress with +1 and confirm it reflects.
    fireEvent.change(currentInput, { target: { value: "15" } });
    fireEvent.click(screen.getByRole("button", { name: "Update" }));
    expect(screen.getByText(/15 of 30 followers/i)).toBeInTheDocument();
  });

  it("requires a unit before saving a custom goal", () => {
    renderGoals();
    fireEvent.click(screen.getByRole("button", { name: /add goal/i }));

    fireEvent.change(screen.getByPlaceholderText(/save up \$100/i), { target: { value: "Grow audience" } });
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "custom" } });
    fireEvent.change(screen.getByPlaceholderText("e.g. 50"), { target: { value: "30" } });
    fireEvent.click(screen.getByRole("button", { name: /save goal/i }));

    expect(screen.getByText(/name what this goal counts/i)).toBeInTheDocument();
    expect(screen.queryByText("Grow audience", { selector: "p.text-base" })).not.toBeInTheDocument();
  });
});
