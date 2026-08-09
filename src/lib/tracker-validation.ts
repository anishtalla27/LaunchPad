// Shared tracker validation helpers.
//
// A valid expense amount is a finite number strictly greater than zero.
// Used by both the Expenses form (UI validation) and addExpense/updateExpense
// (data-layer validation) so negative/zero/NaN amounts can never be recorded —
// which previously let a "-$5" expense reduce Total Spent (QA report H2).
export function isValidExpenseAmount(amount: number): boolean {
  return Number.isFinite(amount) && amount > 0;
}

// A countable, inventory-backed quantity must be a whole number greater than
// zero. Used by the Sales form and addSale so fractional units (e.g. 1.5
// bracelets) can never be recorded for a countable product (QA report H6).
export function isValidCountableQuantity(quantity: number): boolean {
  return Number.isInteger(quantity) && quantity > 0;
}

// Inventory counts and warning thresholds may be zero, but they must remain
// finite whole numbers. Browser `min` attributes are only hints, so this is
// also enforced in TrackerContext.
export function isValidNonNegativeInteger(value: number): boolean {
  return Number.isInteger(value) && value >= 0;
}

// Optional money fields use an empty string when they have not been supplied.
// Once supplied, a value must be finite and non-negative.
export function isValidOptionalNonNegativeAmount(value: number | ""): boolean {
  return value === "" || (Number.isFinite(value) && value >= 0);
}

// A goal target may be "" (not set yet) but a numeric target must be greater
// than zero — a "-100" target must never save (QA report M7).
export function isValidGoalTarget(target: number | ""): boolean {
  if (target === "") return true;
  return Number.isFinite(target) && target > 0;
}
