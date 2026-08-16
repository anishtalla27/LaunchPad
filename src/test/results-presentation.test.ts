import { describe, expect, it } from "vitest";
import type { PricingMetrics } from "@/lib/pricing-math";
import {
  breakEvenLabel,
  buildMonthlyMoneyFlowData,
  buildUnitCostSegments,
  comparisonDirection,
  fixedCostAllocationExplanation,
  hasRecordedCosts,
  pricingFeedbackGrade,
  profitabilityStatus,
  variableCostExplanation,
} from "@/lib/results-presentation";

function metrics(overrides: Partial<PricingMetrics> = {}): PricingMetrics {
  return {
    sellingPrice: 10,
    unitsPerMonth: 20,
    monthlyFixedCost: 40,
    variableCostPerUnit: 3,
    fixedCostPerUnit: 2,
    fullCostPerUnit: 5,
    profitPerUnit: 5,
    monthlyRevenue: 200,
    monthlyVariableCost: 60,
    monthlyCost: 100,
    monthlyProfit: 100,
    marginPct: 50,
    contributionPerUnit: 7,
    breakEvenUnits: 6,
    ...overrides,
  };
}

describe("Results presentation helpers", () => {
  it("does not treat unfinished cost editor rows as recorded costs", () => {
    expect(hasRecordedCosts(
      [{ id: "fixed-empty", name: "", totalCost: "", type: "monthly", monthsOfUse: "", category: "Other" }],
      [{ id: "variable-empty", name: "", pricePerPack: "", unitsPerPack: "", unitsPerProduct: "", category: "Other" }]
    )).toBe(false);
    expect(hasRecordedCosts(
      [{ id: "fixed-complete", name: "Rent", totalCost: 10, type: "monthly", monthsOfUse: "", category: "Rent" }],
      [{ id: "variable-empty", name: "", pricePerPack: "", unitsPerPack: "", unitsPerProduct: "", category: "Other" }]
    )).toBe(false);
  });

  it("classifies profitable, break-even, and loss plans with a half-cent tolerance", () => {
    expect(profitabilityStatus(0.006).kind).toBe("profitable");
    expect(profitabilityStatus(0.004).kind).toBe("break-even");
    expect(profitabilityStatus(-0.004).kind).toBe("break-even");
    expect(profitabilityStatus(-0.006).kind).toBe("loss");
    expect(profitabilityStatus(10, false)).toMatchObject({ kind: "missing-costs", label: "Costs missing" });
  });

  it("builds signed monthly flow data without hiding a loss", () => {
    const data = buildMonthlyMoneyFlowData(metrics({ monthlyProfit: -25 }));
    expect(data.map((item) => [item.label, item.value])).toEqual([
      ["Revenue", 200],
      ["Variable costs", 60],
      ["Fixed costs", 40],
      ["Loss", -25],
    ]);
  });

  it("suppresses every derived monthly value when costs have not been recorded", () => {
    const data = buildMonthlyMoneyFlowData(metrics(), false);
    expect(data).toEqual([{ key: "revenue", label: "Revenue", value: 200, color: "#17758A" }]);
    expect(data.some((item) => item.key === "profit" || item.key === "fixed" || item.key === "variable")).toBe(false);
    expect(fixedCostAllocationExplanation(metrics(), false)).toMatch(/have not been recorded/i);
    expect(variableCostExplanation(metrics(), false)).toMatch(/have not been recorded/i);
  });

  it("keeps four largest inputs, groups the rest, and adds fixed cost per item", () => {
    const costs = [5, 4, 3, 2, 1, 0.5].map((value, index) => ({
      id: `cost-${index}`,
      name: `Input ${index + 1}`,
      pricePerPack: value,
      unitsPerPack: 1,
      unitsPerProduct: 1,
      category: "Materials" as const,
    }));
    const segments = buildUnitCostSegments(costs, 2);
    expect(segments.map((segment) => segment.label)).toEqual([
      "Input 1",
      "Input 2",
      "Input 3",
      "Input 4",
      "Other inputs (2)",
      "Fixed-cost share",
    ]);
    expect(segments.find((segment) => segment.label === "Other inputs (2)")?.value).toBe(1.5);
    expect(segments.reduce((sum, segment) => sum + segment.value, 0)).toBe(17.5);
  });

  it("handles zero-cost and unreachable break-even explanations", () => {
    expect(buildUnitCostSegments([], 0)).toEqual([]);
    expect(fixedCostAllocationExplanation(metrics({ monthlyFixedCost: 0, fixedCostPerUnit: 0 }))).toMatch(/no monthly fixed costs/i);
    expect(breakEvenLabel(metrics({ breakEvenUnits: null }))).toBe("Not reachable at this price");
    expect(breakEvenLabel(metrics({ breakEvenUnits: 0 }))).toMatch(/^0 sales/);
  });

  it("uses the shared currency rounding in financial prose", () => {
    expect(variableCostExplanation(metrics({ variableCostPerUnit: 1.575 }))).toContain("$1.58");
    expect(fixedCostAllocationExplanation(metrics({ monthlyFixedCost: 1.575, fixedCostPerUnit: 1.575 }))).toContain("$1.58");
  });

  it("labels comparison direction explicitly", () => {
    expect(comparisonDirection(5, 8, true)).toBe("better");
    expect(comparisonDirection(3, 4, false)).toBe("worse");
    expect(comparisonDirection(3, 3, false)).toBe("unchanged");
  });

  it("uses the same pricing grade at every margin boundary", () => {
    expect(pricingFeedbackGrade(30)).toBe("Looking good");
    expect(pricingFeedbackGrade(29.99)).toBe("Workable");
    expect(pricingFeedbackGrade(15)).toBe("Workable");
    expect(pricingFeedbackGrade(14.99)).toBe("Thin margin");
    expect(pricingFeedbackGrade(0.01)).toBe("Thin margin");
    expect(pricingFeedbackGrade(0)).toBe("Losing money");
    expect(pricingFeedbackGrade(-10)).toBe("Losing money");
  });
});
