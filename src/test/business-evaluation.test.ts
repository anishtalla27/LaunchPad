import { describe, expect, it } from "vitest";
import type {
  FixedCostItem,
  ImprovementDraft,
  JourneyMode,
  ProductInfo,
  VariableCostItem,
} from "@/context/AppStateContext";
import {
  applyRewrites,
  evaluateBusinessPlan,
  preservesAnchors,
  scoreRubric,
  type EvaluationInput,
} from "@/lib/business-evaluation";
import { calculatePricingMetrics } from "@/lib/pricing-math";
import { hasRecordedCosts } from "@/lib/results-presentation";

const product: ProductInfo = {
  id: "p1",
  productName: "Sunshine Friendship Bracelets",
  productDescription: "Handmade colorful bracelets with custom color patterns and a small initial charm.",
  targetCustomer: "Kids ages 8 to 13",
  specialFeature: "Customers pick their colors",
  category: "Handmade accessories",
  currentChallenge: "",
  improvementGoal: "",
  inspiration: "",
};

const emptyDraft: ImprovementDraft = {
  currentProblem: "",
  currentPrice: "",
  currentCosts: "",
  proposedChange: "",
  expectedBenefit: "",
};

function fixed(id: string, name: string, totalCost: number): FixedCostItem {
  return { id, name, totalCost, type: "monthly", monthsOfUse: "", category: "Supplies" };
}

function variable(id: string, name: string, pricePerPack: number, unitsPerPack: number): VariableCostItem {
  return { id, name, pricePerPack, unitsPerPack, unitsPerProduct: 1, category: "Materials" };
}

function buildInput(overrides: Partial<EvaluationInput> & {
  sellingPrice?: number;
  unitsPerMonth?: number;
} = {}): EvaluationInput {
  const fixedCosts = overrides.fixedCosts ?? [fixed("f1", "Craft table fee", 20)];
  const variableCosts = overrides.variableCosts ?? [variable("v1", "Thread", 9, 30)];
  const pricing = {
    sellingPrice: overrides.sellingPrice ?? 6,
    unitsPerMonth: overrides.unitsPerMonth ?? 40,
  };
  return {
    mode: (overrides.mode ?? "create") as JourneyMode,
    productInfo: overrides.productInfo ?? product,
    fixedCosts,
    variableCosts,
    improvementDraft: overrides.improvementDraft ?? emptyDraft,
    metrics: calculatePricingMetrics({ fixedCosts, variableCosts, pricing }),
    costsRecorded: overrides.costsRecorded ?? hasRecordedCosts(fixedCosts, variableCosts),
  };
}

/** The score for a plan whose only varying input is the margin. */
function ratingForMargin(marginPct: number, profitPerUnit = 1): number {
  return scoreRubric({
    costsRecorded: true,
    marginPct,
    profitPerUnit,
    breakEvenUnits: 4,
    unitsPerMonth: 40,
    monthlyFixedCost: 20,
    costEntryCount: 3,
    productClarity: 1,
  }).rating;
}

describe("business evaluation — cross-account consistency", () => {
  // The reported bug: the same project built by two different accounts came back
  // with different feedback and a different score.
  it("gives two accounts the same rating, findings, and fingerprint for the same plan", () => {
    const accountA = buildInput({
      fixedCosts: [fixed("a-1", "Craft table fee", 20), fixed("a-2", "Storage box", 6)],
      variableCosts: [variable("a-3", "Thread", 9, 30), variable("a-4", "Charms", 12, 40)],
    });
    // Same plan, entered in a different order, with different capitalisation,
    // stray whitespace, and different record ids.
    const accountB = buildInput({
      fixedCosts: [fixed("b-9", "  storage BOX ", 6), fixed("b-8", "Craft  table fee", 20)],
      variableCosts: [variable("b-7", "CHARMS", 12, 40), variable("b-6", " thread ", 9, 30)],
    });

    const a = evaluateBusinessPlan(accountA);
    const b = evaluateBusinessPlan(accountB);

    expect(b.rating).toBe(a.rating);
    expect(b.verdict).toBe(a.verdict);
    expect(b.fingerprint).toBe(a.fingerprint);
    expect(b.strengths.map((item) => item.text)).toEqual(a.strengths.map((item) => item.text));
    expect(b.improvements.map((item) => item.text)).toEqual(a.improvements.map((item) => item.text));
    expect(b.nextSteps.map((item) => item.text)).toEqual(a.nextSteps.map((item) => item.text));
  });

  it("changes the fingerprint when the plan actually changes", () => {
    const base = evaluateBusinessPlan(buildInput());
    const pricier = evaluateBusinessPlan(buildInput({ sellingPrice: 9 }));
    expect(pricier.fingerprint).not.toBe(base.fingerprint);
  });

  it("is stable across repeated evaluations of one plan", () => {
    const input = buildInput();
    const runs = Array.from({ length: 5 }, () => evaluateBusinessPlan(input));
    for (const run of runs) {
      expect(run).toEqual(runs[0]);
    }
  });
});

describe("business evaluation — rubric", () => {
  // The old rubric jumped a full star between a 24.9% and a 25.0% margin, so two
  // kids with effectively the same product could see very different scores.
  it("has no cliff at the healthy-margin boundary", () => {
    expect(Math.abs(ratingForMargin(24.9) - ratingForMargin(25.1))).toBeLessThanOrEqual(0.5);
  });

  it("never scores a worse margin above a better one", () => {
    const margins = [1, 5, 10, 15, 20, 25, 30, 40, 60, 90];
    const ratings = margins.map((margin) => ratingForMargin(margin));
    for (let index = 1; index < ratings.length; index += 1) {
      expect(ratings[index]).toBeGreaterThanOrEqual(ratings[index - 1]);
    }
  });

  it("caps a plan that has not been sold to anyone at 4.5", () => {
    expect(ratingForMargin(95)).toBe(4.5);
  });

  it("keeps a losing plan at or below 2 no matter how complete it is", () => {
    expect(ratingForMargin(-50, -3)).toBeLessThanOrEqual(2);
  });

  it("withholds a rating until costs are recorded", () => {
    const evaluation = evaluateBusinessPlan(
      buildInput({ fixedCosts: [], variableCosts: [], costsRecorded: false })
    );
    expect(evaluation.rating).toBe(2.5);
    expect(evaluation.verdict).toMatch(/not ready for a profitability rating yet/i);
    expect(evaluation.band).toBe("not-rated");
  });

  it("rewards break-even headroom, not just margin", () => {
    const roomy = scoreRubric({
      costsRecorded: true, marginPct: 30, profitPerUnit: 2,
      breakEvenUnits: 5, unitsPerMonth: 100, monthlyFixedCost: 20,
      costEntryCount: 3, productClarity: 1,
    });
    const tight = scoreRubric({
      costsRecorded: true, marginPct: 30, profitPerUnit: 2,
      breakEvenUnits: 95, unitsPerMonth: 100, monthlyFixedCost: 400,
      costEntryCount: 3, productClarity: 1,
    });
    expect(roomy.rating).toBeGreaterThan(tight.rating);
  });
});

describe("business evaluation — findings", () => {
  it("leads with recording costs, and praises nothing about profit, when no costs exist", () => {
    const evaluation = evaluateBusinessPlan(
      buildInput({ fixedCosts: [], variableCosts: [], costsRecorded: false })
    );
    expect(evaluation.improvements[0].text).toMatch(/record every material, fee, and other cost/i);
    expect(evaluation.nextSteps[0].text).toMatch(/^Record every material/);
    expect(evaluation.strengths.map((item) => item.text).join(" ")).not.toMatch(/profit|margin/i);
  });

  it("names the exact price that would reach a healthy margin on a losing plan", () => {
    // $10.00 of material against a $6.00 price.
    const evaluation = evaluateBusinessPlan(
      buildInput({ fixedCosts: [], variableCosts: [variable("v", "Costly material", 10, 1)], sellingPrice: 6 })
    );
    expect(evaluation.rating).toBeLessThanOrEqual(2);
    expect(evaluation.improvements[0].text).toContain("$13.35");
    expect(evaluation.verdict).toMatch(/costs more to make than its selling price/i);
  });

  it("hands the model the break-even it used to have to work out itself", () => {
    const evaluation = evaluateBusinessPlan(buildInput());
    // $20 of monthly fixed costs against a $5.70 contribution per bracelet.
    expect(evaluation.diagnostics).toContain("Break-even sales per month: 4 (plan expects 40)");
    expect(evaluation.strengths.map((item) => item.text).join(" ")).toContain("4 sales");
  });

  it("points at the single input that dominates the per-item cost", () => {
    const evaluation = evaluateBusinessPlan({
      ...buildInput({
        fixedCosts: [],
        variableCosts: [variable("v1", "Silver charm", 30, 10), variable("v2", "Thread", 3, 30)],
        sellingPrice: 5,
      }),
    });
    const improvements = evaluation.improvements.map((item) => item.text).join(" ");
    expect(improvements).toContain("Silver charm");
    expect(evaluation.diagnostics).toContain("Biggest per-item input: Silver charm at $3.00");
  });

  it("credits a margin gain when an improvement plan beats the original product", () => {
    const evaluation = evaluateBusinessPlan(
      buildInput({
        mode: "improve",
        improvementDraft: { ...emptyDraft, currentPrice: 4, currentCosts: 3.5 },
        sellingPrice: 6,
      })
    );
    expect(evaluation.strengths[0].text).toMatch(/lifts the margin/i);
    expect(evaluation.diagnostics).toContain("Before the change: price $4.00");
  });

  it("keeps every next step starting with a verb", () => {
    for (const input of [buildInput(), buildInput({ sellingPrice: 1 }), buildInput({ fixedCosts: [], variableCosts: [], costsRecorded: false })]) {
      for (const step of evaluateBusinessPlan(input).nextSteps) {
        expect(step.text).toMatch(/^(Record|Change|Test|Compare|Show|Track|Sell|Make|Ask|Fill)\b/);
      }
    }
  });
});

describe("business evaluation — AI rewrite verification", () => {
  it("accepts a faithful rewrite and rejects one that changed a number", () => {
    expect(preservesAnchors("You earn $4.00 on each sale!", ["$4.00"])).toBe(true);
    expect(preservesAnchors("You earn $4 on each sale!", ["$4.00"])).toBe(true);
    expect(preservesAnchors("You earn $4.50 on each sale!", ["$4.00"])).toBe(false);
    expect(preservesAnchors("You earn a lot on each sale!", ["$4.00"])).toBe(false);
    expect(preservesAnchors("A 66.7% margin is strong.", ["66.7%"])).toBe(true);
    expect(preservesAnchors("A 70% margin is strong.", ["66.7%"])).toBe(false);
  });

  it("keeps LaunchPad's sentence for any line the model drifted on", () => {
    const evaluation = evaluateBusinessPlan(buildInput());
    const original = evaluation.strengths.map((item) => item.text);
    const applied = applyRewrites(evaluation.strengths, [
      "Nice work! Every bracelet you sell keeps about $5.20 after the $0.80 it costs to make one.",
      "Your business makes tons of money on every single sale, way more than you spent.",
      42,
    ]);

    // The faithful rewrite is used; the invented one and the non-string both
    // fall back to the grounded original.
    expect(applied.text[0]).toMatch(/Nice work!/);
    expect(applied.text[1]).toBe(original[1]);
    expect(applied.text[2]).toBe(original[2]);
    expect(applied.usedCount).toBe(1);
  });

  it("never lets a rewrite change how many findings there are", () => {
    const evaluation = evaluateBusinessPlan(buildInput());
    const applied = applyRewrites(evaluation.improvements, ["one rewrite only, and it is long enough to pass"]);
    expect(applied.text).toHaveLength(evaluation.improvements.length);
  });

  it("rejects a rewrite the safety check turns down", () => {
    const evaluation = evaluateBusinessPlan(buildInput());
    const applied = applyRewrites(
      evaluation.strengths,
      evaluation.strengths.map((item) => `${item.text} It is a great downloadable product.`),
      (text) => !/downloadable/i.test(text)
    );
    expect(applied.usedCount).toBe(0);
    expect(applied.text).toEqual(evaluation.strengths.map((item) => item.text));
  });
});
