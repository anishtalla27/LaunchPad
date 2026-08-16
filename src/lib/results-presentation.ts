import type { PricingMetrics } from "@/lib/pricing-math";
import { formatMoney, isFixedCostComplete, isVariableCostComplete, variableCostPerProduct } from "@/lib/pricing-math";
import type { VariableCostItem } from "@/context/AppStateContext";
import type { FixedCostItem } from "@/context/AppStateContext";

export const PROFIT_EPSILON = 0.005;
export const ADD_COSTS_LABEL = "Add costs to calculate";

export function hasRecordedCosts(fixedCosts: FixedCostItem[], variableCosts: VariableCostItem[]): boolean {
  const anyComplete = fixedCosts.some(isFixedCostComplete) || variableCosts.some(isVariableCostComplete);
  return anyComplete && fixedCosts.every(isFixedCostComplete) && variableCosts.every(isVariableCostComplete);
}

export type ProfitabilityKind = "profitable" | "break-even" | "loss" | "missing-costs";

export interface ProfitabilityStatus {
  kind: ProfitabilityKind;
  label: string;
  summary: string;
}

export interface MoneyFlowDatum {
  key: "revenue" | "variable" | "fixed" | "profit";
  label: string;
  value: number;
  color: string;
}

export interface UnitCostSegment {
  key: string;
  label: string;
  value: number;
  color: string;
  kind: "variable" | "fixed" | "other";
}

const COST_COLORS = ["#F46C3E", "#5AC8DB", "#17758A", "#D8A326", "#8BA7AD"];

export function profitabilityStatus(profitPerUnit: number, costsRecorded = true): ProfitabilityStatus {
  if (!costsRecorded) {
    return {
      kind: "missing-costs",
      label: "Costs missing",
      summary: "Add the costs for one item before trusting this profit estimate.",
    };
  }
  if (profitPerUnit > PROFIT_EPSILON) {
    return {
      kind: "profitable",
      label: "Profitable plan",
      summary: "Your planned price is higher than the full cost of each item.",
    };
  }
  if (profitPerUnit < -PROFIT_EPSILON) {
    return {
      kind: "loss",
      label: "Losing money",
      summary: "Your full cost per item is higher than your planned selling price.",
    };
  }
  return {
    kind: "break-even",
    label: "Breaking even",
    summary: "Your planned price currently covers the full cost of each item.",
  };
}

export function buildMonthlyMoneyFlowData(metrics: PricingMetrics, costsRecorded = true): MoneyFlowDatum[] {
  const revenue: MoneyFlowDatum = { key: "revenue", label: "Revenue", value: metrics.monthlyRevenue, color: "#17758A" };
  if (!costsRecorded) return [revenue];
  return [
    revenue,
    { key: "variable", label: "Variable costs", value: metrics.monthlyVariableCost, color: "#F46C3E" },
    { key: "fixed", label: "Fixed costs", value: metrics.monthlyFixedCost, color: "#D8A326" },
    {
      key: "profit",
      label: metrics.monthlyProfit < -PROFIT_EPSILON ? "Loss" : "Profit",
      value: metrics.monthlyProfit,
      color: metrics.monthlyProfit < -PROFIT_EPSILON ? "#D84A40" : "#1F9D6B",
    },
  ];
}

function segmentKey(index: number, name: string): string {
  return `segment_${index}_${name.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`;
}

export function buildUnitCostSegments(
  variableCosts: VariableCostItem[],
  fixedCostPerUnit: number,
  maxVisibleInputs = 4
): UnitCostSegment[] {
  const inputs = variableCosts
    .map((item) => ({ label: item.name.trim() || "Unnamed input", value: variableCostPerProduct(item) }))
    .filter((item) => item.value > 0)
    .sort((a, b) => b.value - a.value);

  const visible = inputs.slice(0, maxVisibleInputs);
  const hidden = inputs.slice(maxVisibleInputs);
  const segments: UnitCostSegment[] = visible.map((item, index) => ({
    key: segmentKey(index, item.label),
    label: item.label,
    value: item.value,
    color: COST_COLORS[index % COST_COLORS.length],
    kind: "variable",
  }));

  if (hidden.length > 0) {
    segments.push({
      key: "segment_other_inputs",
      label: `Other inputs (${hidden.length})`,
      value: hidden.reduce((sum, item) => sum + item.value, 0),
      color: "#8BA7AD",
      kind: "other",
    });
  }

  if (fixedCostPerUnit > 0) {
    segments.push({
      key: "segment_fixed_cost",
      label: "Fixed-cost share",
      value: fixedCostPerUnit,
      color: "#D8A326",
      kind: "fixed",
    });
  }

  return segments;
}

export function fixedCostAllocationExplanation(metrics: PricingMetrics, costsRecorded = true, unit = "product"): string {
  if (!costsRecorded) {
    return "Fixed costs have not been recorded yet. Add them before calculating the cost of each sale.";
  }
  if (metrics.monthlyFixedCost <= 0) {
    return `You have no monthly fixed costs in this plan, so none are added to each ${unit}.`;
  }
  if (metrics.unitsPerMonth <= 0) {
    return `Add an expected monthly sales amount so fixed costs can be spread across each ${unit}.`;
  }
  return `Your $${formatMoney(metrics.monthlyFixedCost)} in monthly fixed costs are spread across ${metrics.unitsPerMonth} expected sales, adding about $${formatMoney(metrics.fixedCostPerUnit)} to each ${unit}.`;
}

export function variableCostExplanation(metrics: PricingMetrics, costsRecorded = true, unit = "item"): string {
  if (!costsRecorded) {
    return "Variable costs have not been recorded yet. Add materials, fees, or service inputs before calculating profit.";
  }
  if (metrics.variableCostPerUnit <= 0) {
    return `You have no variable inputs in this plan, so the per-${unit} cost comes only from fixed costs.`;
  }
  return `Your materials and other per-${unit} inputs cost $${formatMoney(metrics.variableCostPerUnit)} for each ${unit}.`;
}

export function breakEvenLabel(metrics: PricingMetrics): string {
  if (metrics.breakEvenUnits === null) return "Not reachable at this price";
  if (metrics.breakEvenUnits === 0) return "0 sales (no fixed costs to recover)";
  return `${metrics.breakEvenUnits} ${metrics.breakEvenUnits === 1 ? "sale" : "sales"}`;
}

export type PricingFeedbackGrade = "Looking good" | "Workable" | "Thin margin" | "Losing money";

export function pricingFeedbackGrade(marginPct: number): PricingFeedbackGrade {
  if (marginPct <= 0) return "Losing money";
  if (marginPct >= 30) return "Looking good";
  if (marginPct >= 15) return "Workable";
  return "Thin margin";
}

export type ComparisonDirection = "better" | "worse" | "unchanged";

export function comparisonDirection(
  before: number,
  after: number,
  betterWhenHigher: boolean,
  epsilon = PROFIT_EPSILON
): ComparisonDirection {
  const difference = after - before;
  if (Math.abs(difference) <= epsilon) return "unchanged";
  const improved = betterWhenHigher ? difference > 0 : difference < 0;
  return improved ? "better" : "worse";
}
