import { afterEach, describe, expect, it, vi } from "vitest";
import { localDateString, localToday } from "@/lib/date-utils";

// Regression test for QA report M8: tracker dates used toISOString() (UTC), so
// late-evening activity west of UTC was recorded on the next day. These assert
// the local calendar date is used instead.
describe("localDateString / localToday (M8)", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("formats a Date using its local calendar components", () => {
    const d = new Date(2026, 6, 4, 22, 30); // Jul 4 2026, 10:30 PM local
    expect(localDateString(d)).toBe("2026-07-04");
  });

  it("zero-pads month and day", () => {
    const d = new Date(2026, 0, 5, 9, 0); // Jan 5 2026
    expect(localDateString(d)).toBe("2026-01-05");
  });

  it("does not roll over to the next day for a late local evening (unlike UTC/toISOString)", () => {
    // 11:30 PM local on Jul 14. In many negative-offset zones this is already
    // Jul 15 in UTC — localToday must still return Jul 14.
    const lateEvening = new Date(2026, 6, 14, 23, 30);
    vi.setSystemTime(lateEvening);

    expect(localToday()).toBe("2026-07-14");
    // Confirm the old UTC approach would differ when the machine is behind UTC.
    const utc = lateEvening.toISOString().slice(0, 10);
    if (lateEvening.getTimezoneOffset() > 0) {
      expect(utc).toBe("2026-07-15");
      expect(localToday()).not.toBe(utc);
    }
  });
});
