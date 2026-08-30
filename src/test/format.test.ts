import { describe, expect, it } from "vitest";
import { moneyText, normalizeMoney, signedMoneyText, unitsText } from "@/lib/format";

// Regression test for the QA low-priority item: break-even text read "1 units".
describe("unitsText", () => {
  it("uses the singular for exactly one unit", () => {
    expect(unitsText(1)).toBe("1 unit");
  });

  it("uses the plural for zero and more than one", () => {
    expect(unitsText(0)).toBe("0 units");
    expect(unitsText(2)).toBe("2 units");
    expect(unitsText(12)).toBe("12 units");
  });

  it("formats large counts with a thousands separator", () => {
    expect(unitsText(1500)).toBe("1,500 units");
  });
});

describe("money formatting", () => {
  it("normalizes half-cent rounding and never displays negative zero", () => {
    expect(normalizeMoney(-0.0049)).toBe(0);
    expect(moneyText(-0.0049)).toBe("$0.00");
    expect(signedMoneyText(-0.0049)).toBe("$0.00");
    expect(moneyText(1.005)).toBe("$1.01");
  });
});
