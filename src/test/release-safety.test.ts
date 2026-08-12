import { describe, expect, it } from "vitest";
import { resolveChildDataMode } from "@/lib/release-safety";

describe("child-data release safety", () => {
  it("fails closed to local-only in production", () => {
    expect(resolveChildDataMode(undefined, false)).toBe("local-only");
    expect(resolveChildDataMode("unexpected", false)).toBe("local-only");
  });

  it("requires the exact reviewed mode before enabling child-data services", () => {
    expect(resolveChildDataMode("verified-parental-consent", false)).toBe("verified-parental-consent");
    expect(resolveChildDataMode("local-only", false)).toBe("local-only");
  });

  it("keeps cloud-flow development tests available without changing production", () => {
    expect(resolveChildDataMode(undefined, true)).toBe("development");
  });
});
