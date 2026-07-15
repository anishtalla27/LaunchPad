import { PRODUCT_NAME_MAX_LENGTH } from "@/lib/product-name";
import type { ImprovementDraft, ProductInfo } from "@/context/AppStateContext";

// Deterministic field list for the "Improve a Current Product" interview.
//
// This intentionally replaces the old approach of letting a live LLM decide,
// turn by turn, whether a free-text answer was "good enough" to advance the
// conversation. That approach caused the QA-reported bugs: the model would
// re-ask reworded variations of the same question when its own judgment
// (or an overly strict regex fed into its prompt) rejected a perfectly valid
// child-written answer, and only accepted answers that closely echoed a
// suggested chip. Completion here is decided purely by `isValid`, a small,
// permissive, testable function — the AI (if used at all) only phrases
// copy, never gates advancement.
export type ImprovementFieldKey =
  | "productName"
  | "currentDescription"
  | "targetCustomer"
  | "currentProblem"
  | "currentPrice"
  | "currentCosts"
  | "proposedChange"
  | "expectedBenefit";

export type ImprovementFieldType = "text" | "money";

export interface ImprovementFieldDef {
  key: ImprovementFieldKey;
  type: ImprovementFieldType;
  label: string;
  question: string;
  placeholder: string;
  helper?: string;
}

export type ImprovementIntakeValues = Record<ImprovementFieldKey, string>;

export function makeEmptyIntakeValues(): ImprovementIntakeValues {
  return {
    productName: "",
    currentDescription: "",
    targetCustomer: "",
    currentProblem: "",
    currentPrice: "",
    currentCosts: "",
    proposedChange: "",
    expectedBenefit: "",
  };
}

// Order is the entire "conversation" — a field is asked once, in this order,
// and never revisited unless the user explicitly clicks Edit on the summary.
export const IMPROVEMENT_FIELDS: ImprovementFieldDef[] = [
  {
    key: "productName",
    type: "text",
    label: "Product name",
    question: "What's the name of the product you want to improve?",
    placeholder: "e.g. PocketPlan Cards",
  },
  {
    key: "currentDescription",
    type: "text",
    label: "What it is today",
    question: "In your own words, what does it do right now?",
    placeholder: "e.g. Cards that help kids plan their allowance",
  },
  {
    key: "targetCustomer",
    type: "text",
    label: "Who buys it",
    question: "Who buys it today?",
    placeholder: "e.g. Students and teachers",
  },
  {
    key: "currentProblem",
    type: "text",
    label: "The problem",
    question: "What's the biggest problem with it right now?",
    placeholder: "e.g. Not enough people are buying it",
  },
  {
    key: "currentPrice",
    type: "money",
    label: "Current price",
    question: "What does it currently sell for?",
    placeholder: "0.00",
  },
  {
    key: "currentCosts",
    type: "money",
    label: "Current cost to make one",
    question: "About how much does it cost you to make one, today?",
    placeholder: "0.00",
  },
  {
    key: "proposedChange",
    type: "text",
    label: "Your improvement idea",
    question: "What do you want to change or improve?",
    placeholder: "e.g. Add a waterproof cover and raise the price a little",
  },
  {
    key: "expectedBenefit",
    type: "text",
    label: "Expected benefit",
    question: "What do you expect this change to do?",
    placeholder: "e.g. More sales and happier customers",
    helper: "For example: more sales, higher profit, fewer returns, better reviews.",
  },
];

// Permissive on purpose: no word-count ceilings, no "starts with a question
// word" trap, no requirement to match suggested-chip wording. Any real
// attempt at an answer is accepted.
export function isValidIntakeValue(key: ImprovementFieldKey, rawValue: string): boolean {
  const value = rawValue.trim();
  if (value === "") return false;

  const field = IMPROVEMENT_FIELDS.find((f) => f.key === key);
  if (field?.type === "money") {
    const n = Number(value);
    return Number.isFinite(n) && n >= 0;
  }

  if (key === "productName") return value.length <= PRODUCT_NAME_MAX_LENGTH;

  return value.length >= 2;
}

// The first field (in order) that has not been answered yet, or null once
// every field is complete. Because this is a pure function of `values`,
// re-computing it can never re-ask a question the user already answered.
export function nextIncompleteField(values: ImprovementIntakeValues): ImprovementFieldKey | null {
  const field = IMPROVEMENT_FIELDS.find((f) => !isValidIntakeValue(f.key, values[f.key]));
  return field?.key ?? null;
}

export function isIntakeComplete(values: ImprovementIntakeValues): boolean {
  return nextIncompleteField(values) === null;
}

export function fieldDef(key: ImprovementFieldKey): ImprovementFieldDef {
  const field = IMPROVEMENT_FIELDS.find((f) => f.key === key);
  if (!field) throw new Error(`Unknown improvement field: ${key}`);
  return field;
}

// A money field's forced value when the user bypasses validation via the
// "Use this answer anyway" fallback — never throws, always yields a number.
export function coerceMoney(rawValue: string): number {
  const n = Number(rawValue.trim());
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

// Rehydrates wizard values from AppState so an in-progress draft survives a
// refresh, a failed AI request elsewhere in the app, or navigating away and
// back — the wizard itself never holds the source of truth, AppState does.
export function intakeValuesFromAppState(
  productInfo: Pick<ProductInfo, "productName" | "productDescription" | "targetCustomer">,
  draft: ImprovementDraft
): ImprovementIntakeValues {
  return {
    productName: productInfo.productName,
    currentDescription: productInfo.productDescription,
    targetCustomer: productInfo.targetCustomer,
    currentProblem: draft.currentProblem,
    currentPrice: draft.currentPrice === "" ? "" : String(draft.currentPrice),
    currentCosts: draft.currentCosts === "" ? "" : String(draft.currentCosts),
    proposedChange: draft.proposedChange,
    expectedBenefit: draft.expectedBenefit,
  };
}

export interface IntakeSplit {
  productInfoUpdates: Pick<ProductInfo, "productName" | "productDescription" | "targetCustomer" | "currentChallenge" | "improvementGoal">;
  draftUpdates: ImprovementDraft;
}

// Splits flat wizard values back into the two state slices they belong to:
// ProductInfo (shared with the rest of the app) and ImprovementDraft (the
// "existing product" snapshot used for the before/after comparison).
export function splitIntakeValues(values: ImprovementIntakeValues): IntakeSplit {
  return {
    productInfoUpdates: {
      productName: values.productName.trim(),
      productDescription: values.currentDescription.trim(),
      targetCustomer: values.targetCustomer.trim(),
      currentChallenge: values.currentProblem.trim(),
      improvementGoal: values.proposedChange.trim(),
    },
    draftUpdates: {
      currentProblem: values.currentProblem.trim(),
      currentPrice: values.currentPrice === "" ? "" : coerceMoney(values.currentPrice),
      currentCosts: values.currentCosts === "" ? "" : coerceMoney(values.currentCosts),
      proposedChange: values.proposedChange.trim(),
      expectedBenefit: values.expectedBenefit.trim(),
    },
  };
}
