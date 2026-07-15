// Formats a whole-number count of units with correct singular/plural, so a
// break-even of 1 reads "1 unit" rather than "1 units" (QA report low-priority).
export function unitsText(count: number): string {
  return `${count.toLocaleString()} unit${count === 1 ? "" : "s"}`;
}
