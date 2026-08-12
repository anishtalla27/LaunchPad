import { formatMoney } from "@/lib/pricing-math";

export const MONEY_EPSILON = 0.005;

export function normalizeMoney(value: number): number {
  return Math.abs(value) < MONEY_EPSILON ? 0 : value;
}

export function moneyText(value: number): string {
  return `$${formatMoney(Math.abs(normalizeMoney(value)))}`;
}

export function signedMoneyText(value: number): string {
  const normalized = normalizeMoney(value);
  if (normalized === 0) return "$0.00";
  return `${normalized > 0 ? "+" : "−"}${moneyText(normalized)}`;
}

// Formats a whole-number count of units with correct singular/plural, so a
// break-even of 1 reads "1 unit" rather than "1 units" (QA report low-priority).
export function unitsText(count: number): string {
  return `${count.toLocaleString()} unit${count === 1 ? "" : "s"}`;
}
