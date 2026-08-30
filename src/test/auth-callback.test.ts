import { describe, expect, it } from "vitest";
import { safeAuthNext } from "@/lib/auth-navigation";

describe("auth callback navigation", () => {
  it("accepts only same-app absolute paths", () => {
    expect(safeAuthNext("/tracker?tab=products")).toBe("/tracker?tab=products");
    expect(safeAuthNext("//evil.example/path")).toBe("/tracker");
    expect(safeAuthNext("/\\evil.example/path")).toBe("/tracker");
    expect(safeAuthNext("https://evil.example/path")).toBe("/tracker");
    expect(safeAuthNext(null)).toBe("/tracker");
  });
});
