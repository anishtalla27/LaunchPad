import type { GoalRecord, TrackerData } from "@/context/TrackerContext";

export interface GoalProgressSummary {
  current: number;
  target: number;
  progress: number;
  measure: "recorded revenue" | "recorded units" | "manual progress";
}

/**
 * Keep every surface that reports a goal aligned with the tracker. Money and
 * unit goals intentionally use all recorded sales; custom goals are updated
 * manually by the owner.
 */
export function goalProgressSummary(goal: GoalRecord, data: TrackerData): GoalProgressSummary {
  const target = Number(goal.target) || 0;
  const revenue = data.sales.reduce((sum, sale) => sum + sale.quantity * sale.pricePerUnit, 0);
  const units = data.sales.reduce((sum, sale) => sum + sale.quantity, 0);
  const current = goal.type === "money" ? revenue : goal.type === "units" ? units : goal.currentValue ?? 0;
  const measure = goal.type === "money"
    ? "recorded revenue"
    : goal.type === "units"
      ? "recorded units"
      : "manual progress";

  return {
    current,
    target,
    progress: target > 0 ? Math.min(100, Math.round((current / target) * 100)) : 0,
    measure,
  };
}
