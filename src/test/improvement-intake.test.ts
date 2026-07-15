import { describe, expect, it } from "vitest";
import {
  IMPROVEMENT_FIELDS,
  isValidIntakeValue,
  makeEmptyIntakeValues,
  nextIncompleteField,
  isIntakeComplete,
  splitIntakeValues,
  intakeValuesFromAppState,
} from "@/lib/improvement-intake";

// Regression tests for the QA report's "Improve a Current Product" bugs:
// the old AI-gated interview repeatedly rejected valid free-text answers
// (only advancing on near-exact chip wording) and looped on the same
// question. These tests assert the new deterministic validator accepts a
// child's own wording and never re-asks a completed field.
describe("improvement intake — deterministic field recognition", () => {
  it("accepts realistic free-text answers in a child's own words, not just chip wording", () => {
    expect(isValidIntakeValue("targetCustomer", "Students and teachers at my school")).toBe(true);
    expect(isValidIntakeValue("targetCustomer", "kids who like bracelets")).toBe(true);
    expect(isValidIntakeValue("currentProblem", "Not enough people know about it yet")).toBe(true);
    expect(isValidIntakeValue("currentDescription", "It's bracelets I make")).toBe(true);
  });

  it("does not reject answers that start with a question word (the old isUnrelatedQuestion trap)", () => {
    expect(isValidIntakeValue("targetCustomer", "Who buys it? Mostly parents and kids at fairs")).toBe(true);
    expect(isValidIntakeValue("currentProblem", "Why sales are low is unclear, maybe the price")).toBe(true);
  });

  it("accepts short but real answers instead of requiring a word-count minimum", () => {
    expect(isValidIntakeValue("currentDescription", "Bracelets for kids")).toBe(true);
    expect(isValidIntakeValue("proposedChange", "Add charms")).toBe(true);
  });

  it("rejects only genuinely empty input", () => {
    expect(isValidIntakeValue("currentProblem", "")).toBe(false);
    expect(isValidIntakeValue("currentProblem", "   ")).toBe(false);
  });

  it("validates money fields as non-negative numbers", () => {
    expect(isValidIntakeValue("currentPrice", "8.25")).toBe(true);
    expect(isValidIntakeValue("currentPrice", "0")).toBe(true);
    expect(isValidIntakeValue("currentPrice", "not sure")).toBe(false);
    expect(isValidIntakeValue("currentPrice", "-5")).toBe(false);
  });

  it("walks through every field exactly once, in order, without repeats", () => {
    let values = makeEmptyIntakeValues();
    const seen: string[] = [];
    const answers: Record<string, string> = {
      productName: "PocketPlan Cards",
      currentDescription: "Cards that help kids plan their allowance",
      targetCustomer: "Students and teachers",
      currentProblem: "Not enough sales at school fairs",
      currentPrice: "5",
      currentCosts: "2",
      proposedChange: "Add a waterproof coating",
      expectedBenefit: "More repeat customers",
    };

    for (let i = 0; i < IMPROVEMENT_FIELDS.length; i += 1) {
      const key = nextIncompleteField(values);
      expect(key).not.toBeNull();
      expect(seen).not.toContain(key); // never asked before
      seen.push(key!);
      values = { ...values, [key!]: answers[key!] };
    }

    expect(seen).toEqual(IMPROVEMENT_FIELDS.map((f) => f.key));
    expect(isIntakeComplete(values)).toBe(true);
    expect(nextIncompleteField(values)).toBeNull();
  });

  it("splits completed values into productInfo and improvementDraft slices", () => {
    const values = {
      productName: "PocketPlan Cards",
      currentDescription: "Cards that help kids plan their allowance",
      targetCustomer: "Students and teachers",
      currentProblem: "Not enough sales",
      currentPrice: "5",
      currentCosts: "2",
      proposedChange: "Add a waterproof coating",
      expectedBenefit: "More repeat customers",
    };

    const { productInfoUpdates, draftUpdates } = splitIntakeValues(values);

    expect(productInfoUpdates.productName).toBe("PocketPlan Cards");
    expect(productInfoUpdates.productDescription).toBe("Cards that help kids plan their allowance");
    expect(productInfoUpdates.currentChallenge).toBe("Not enough sales");
    expect(productInfoUpdates.improvementGoal).toBe("Add a waterproof coating");

    expect(draftUpdates.currentPrice).toBe(5);
    expect(draftUpdates.currentCosts).toBe(2);
    expect(draftUpdates.currentProblem).toBe("Not enough sales");
    expect(draftUpdates.proposedChange).toBe("Add a waterproof coating");
    expect(draftUpdates.expectedBenefit).toBe("More repeat customers");
  });

  it("rehydrates wizard values from AppState so a draft survives a refresh", () => {
    const productInfo = {
      productName: "PocketPlan Cards",
      productDescription: "Cards for allowance planning",
      targetCustomer: "Students",
    };
    const draft = {
      currentProblem: "Low sales",
      currentPrice: 5 as const,
      currentCosts: 2 as const,
      proposedChange: "Add coating",
      expectedBenefit: "More sales",
    };

    const values = intakeValuesFromAppState(productInfo, draft);
    expect(values.productName).toBe("PocketPlan Cards");
    expect(values.currentPrice).toBe("5");
    expect(values.currentCosts).toBe("2");
    expect(nextIncompleteField(values)).toBeNull();
  });
});
