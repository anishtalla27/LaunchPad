import { afterEach, describe, expect, it, vi } from "vitest";
import { buildSampleTrackerData } from "@/lib/sample-business";
import { downloadTextFile, inventoryCsv, trackerBackupJson } from "@/lib/tracker-export";

describe("tracker exports", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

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

  it("keeps the object URL alive through the download click", () => {
    vi.useFakeTimers();
    const createObjectURL = vi.fn(() => "blob:launchpad-export");
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: createObjectURL });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: revokeObjectURL });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);

    downloadTextFile("hello", "launchpad-test.txt", "text/plain");

    expect(click).toHaveBeenCalledTimes(1);
    expect(document.querySelector('a[download="launchpad-test.txt"]')).toBeNull();
    expect(revokeObjectURL).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:launchpad-export");
  });
});
