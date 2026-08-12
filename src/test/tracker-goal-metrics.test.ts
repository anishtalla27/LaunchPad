import { describe, expect, it } from "vitest";
import { buildSampleTrackerData } from "@/lib/sample-business";
import { goalProgressSummary } from "@/lib/tracker-goals";

describe("tracker goal progress", () => {
  it("reports the same recorded-revenue total and percentage used by the tracker", () => {
    const data = buildSampleTrackerData("2026-08-12");
    const revenueGoal = data.goals.find((goal) => goal.id.startsWith("sample-goal-revenue"));

    expect(revenueGoal).toBeDefined();
    expect(goalProgressSummary(revenueGoal!, data)).toEqual({
      current: 351,
      target: 450,
      progress: 78,
      measure: "recorded revenue",
    });
  });
});
