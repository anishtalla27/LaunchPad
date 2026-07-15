import { useEffect } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { act, render } from "@testing-library/react";
import { isValidExpenseAmount } from "@/lib/tracker-validation";
import { TrackerProvider, useTracker } from "@/context/TrackerContext";

type TrackerContextValue = ReturnType<typeof useTracker>;

// Regression tests for QA report H2: negative/zero/NaN expense amounts were
// accepted and reduced "Total Spent". The data layer must reject them even if
// a caller skips the form validation.

describe("isValidExpenseAmount", () => {
  it("accepts finite amounts greater than zero", () => {
    expect(isValidExpenseAmount(5)).toBe(true);
    expect(isValidExpenseAmount(0.01)).toBe(true);
  });

  it("rejects zero, negative, and nonfinite amounts", () => {
    expect(isValidExpenseAmount(0)).toBe(false);
    expect(isValidExpenseAmount(-5)).toBe(false);
    expect(isValidExpenseAmount(NaN)).toBe(false);
    expect(isValidExpenseAmount(Infinity)).toBe(false);
  });
});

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

describe("TrackerContext expense data-layer validation (H2)", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("records a valid positive expense", () => {
    const tracker = captureTracker();
    act(() => {
      tracker.current!.addExpense({ date: "2026-07-15", name: "Beads", amount: 12.5, category: "Materials", note: "" });
    });
    expect(tracker.current!.data.expenses).toHaveLength(1);
    expect(tracker.current!.data.expenses[0].amount).toBe(12.5);
  });

  it("rejects a negative expense so Total Spent cannot be reduced", () => {
    const tracker = captureTracker();
    act(() => {
      tracker.current!.addExpense({ date: "2026-07-15", name: "Negative test expense", amount: -5, category: "Other", note: "" });
    });
    expect(tracker.current!.data.expenses).toHaveLength(0);
  });

  it("rejects a zero-amount expense", () => {
    const tracker = captureTracker();
    act(() => {
      tracker.current!.addExpense({ date: "2026-07-15", name: "Free thing", amount: 0, category: "Other", note: "" });
    });
    expect(tracker.current!.data.expenses).toHaveLength(0);
  });

  it("rejects an update that would set a non-positive amount", () => {
    const tracker = captureTracker();
    act(() => {
      tracker.current!.addExpense({ date: "2026-07-15", name: "Beads", amount: 10, category: "Materials", note: "" });
    });
    const id = tracker.current!.data.expenses[0].id;
    act(() => {
      tracker.current!.updateExpense(id, { amount: -3 });
    });
    expect(tracker.current!.data.expenses[0].amount).toBe(10);
  });
});
