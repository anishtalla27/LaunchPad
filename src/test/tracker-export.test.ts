import { describe, expect, it } from "vitest";
import { buildSampleTrackerData } from "@/lib/sample-business";
import { inventoryCsv, trackerBackupJson } from "@/lib/tracker-export";

describe("tracker exports", () => {
  it("exports real product and material values as CSV", () => {
    const csv = inventoryCsv(buildSampleTrackerData("2026-08-02"));

    expect(csv).toContain("Sunshine Friendship Bracelets");
    expect(csv).toContain("Embroidery Thread");
    expect(csv.split("\n")).toHaveLength(8);
  });

  it("exports a versioned complete JSON backup", () => {
    const data = buildSampleTrackerData("2026-08-02");
    const backup = JSON.parse(trackerBackupJson(data)) as { version: number; tracker: typeof data; exportedAt: string };

    expect(backup.version).toBe(1);
    expect(backup.exportedAt).toBeTruthy();
    expect(backup.tracker).toEqual(data);
  });
});
