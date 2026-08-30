import type {
  FixedCostItem,
  ImprovementDraft,
  JourneyMode,
  ProductInfo,
  VariableCostItem,
} from "@/context/AppStateContext";
import type { PricingMetrics } from "@/lib/pricing-math";
import {
  fixedMonthlyCost,
  formatMoney,
  isFixedCostComplete,
  isVariableCostComplete,
  variableCostPerProduct,
} from "@/lib/pricing-math";

/**
 * LaunchPad's deterministic business-plan evaluator.
 *
 * Everything a report says about the numbers is decided here, from the plan
 * alone. The AI is only ever asked to re-word what this file already decided,
 * which is what keeps two accounts with the same plan from receiving different
 * ratings, different strengths, or different next steps.
 *
 * Nothing in this module may read the clock, random numbers, storage, or the
 * network. Same input, same output, forever.
 */

const MARGIN_FULL_CREDIT_PCT = 45;
const HEALTHY_MARGIN_PCT = 25;
const THIN_MARGIN_PCT = 20;
const RISKY_MARGIN_PCT = 10;
const FIXED_COST_LOAD_LIMIT = 0.4;
const BREAK_EVEN_RISK_RATIO = 0.7;
const COST_DRIVER_SHARE_LIMIT = 0.5;
const UNRATED_PLAN_RATING = 2.5;
/** A report describes a plan, not a tested business, so 5/5 is never earned here. */
const UNTESTED_PLAN_CEILING = 4.5;

export type RatingBand = "not-rated" | "needs-work" | "developing" | "solid" | "strong";
export type FindingKind = "strength" | "improvement" | "next-step";

export interface Finding {
  /** Stable across runs; used to line up an AI rewrite with the finding it came from. */
  id: string;
  kind: FindingKind;
  /** The grounded sentence LaunchPad stands behind, in plain language. */
  text: string;
  /**
   * Substrings a rewrite must preserve. If the AI drops one it has changed a
   * fact, and the original `text` is used instead of the rewrite.
   */
  anchors: string[];
}

export interface RubricComponent {
  key: "unitEconomics" | "breakEven" | "costDepth" | "productClarity";
  label: string;
  weight: number;
  /** 0..1 */
  score: number;
  note: string;
}

export interface BusinessEvaluation {
  rating: number;
  verdict: string;
  band: RatingBand;
  components: RubricComponent[];
  strengths: Finding[];
  improvements: Finding[];
  nextSteps: Finding[];
  /** Canonical fact sheet handed to the model so it never has to do arithmetic. */
  diagnostics: string;
  /** Stable id for this exact plan, independent of entry order and whitespace. */
  fingerprint: string;
}

export interface EvaluationInput {
  mode: JourneyMode;
  productInfo: ProductInfo;
  fixedCosts: FixedCostItem[];
  variableCosts: VariableCostItem[];
  improvementDraft: ImprovementDraft;
  metrics: PricingMetrics;
  costsRecorded: boolean;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundToHalf(value: number): number {
  return Math.round(value * 2) / 2;
}

function round(value: number, places: number): number {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}

function money(value: number): string {
  return `$${formatMoney(value)}`;
}

function percent(value: number): string {
  return `${value.toFixed(1)}%`;
}

function tidy(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function plural(count: number, one: string, many: string): string {
  return count === 1 ? one : many;
}

/**
 * Normalises a user-typed cost or material name for display. "CHARMS",
 * "charms", and "Charms" are the same input and must produce the same sentence,
 * or two accounts with the same plan read differently worded advice. Names that
 * already mix cases are left alone so "iPhone case" survives intact.
 */
function displayName(value: string): string {
  const name = tidy(value);
  if (!name) return name;
  const hasLower = /[a-z]/.test(name);
  const hasUpper = /[A-Z]/.test(name);
  if (hasLower && hasUpper) return name;
  const lowered = name.toLowerCase();
  return lowered.charAt(0).toUpperCase() + lowered.slice(1);
}

/**
 * A price that would reach the healthy-margin band at the current cost. This is
 * the single most useful number the old prompt made the model guess at.
 */
function priceForHealthyMargin(fullCostPerUnit: number): number {
  if (fullCostPerUnit <= 0) return 0;
  const target = fullCostPerUnit / (1 - HEALTHY_MARGIN_PCT / 100);
  // Round up to the next nickel so the suggestion is a price a kid would use.
  return Math.ceil(target * 20) / 20;
}

// ---------------------------------------------------------------------------
// Canonical plan + fingerprint
// ---------------------------------------------------------------------------

interface CanonicalCost {
  name: string;
  amount: number;
}

export interface CanonicalPlan {
  mode: JourneyMode;
  product: {
    name: string;
    description: string;
    targetCustomer: string;
    specialFeature: string;
    category: string;
    currentChallenge: string;
    improvementGoal: string;
    inspiration: string;
  };
  fixedCosts: CanonicalCost[];
  variableCosts: CanonicalCost[];
  pricing: { sellingPrice: number; unitsPerMonth: number };
  improvement: {
    currentPrice: number | null;
    currentCosts: number | null;
    currentProblem: string;
    proposedChange: string;
    expectedBenefit: string;
  };
}

function byNameThenAmount(a: CanonicalCost, b: CanonicalCost): number {
  const left = a.name.toLowerCase();
  const right = b.name.toLowerCase();
  if (left !== right) return left < right ? -1 : 1;
  return a.amount - b.amount;
}

function optionalNumber(value: number | ""): number | null {
  if (value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? round(parsed, 2) : null;
}

/**
 * Collapses everything that should not change the analysis: entry order,
 * capitalisation, stray whitespace, and sub-cent float noise. Two accounts that
 * built the same plan in a different order produce the same canonical plan, and
 * therefore the same prompt, the same cache key, and the same report.
 */
export function canonicalPlan(input: EvaluationInput): CanonicalPlan {
  return {
    mode: input.mode,
    product: {
      name: tidy(input.productInfo.productName),
      description: tidy(input.productInfo.productDescription),
      targetCustomer: tidy(input.productInfo.targetCustomer),
      specialFeature: tidy(input.productInfo.specialFeature),
      category: tidy(input.productInfo.category),
      currentChallenge: tidy(input.productInfo.currentChallenge),
      improvementGoal: tidy(input.productInfo.improvementGoal),
      inspiration: tidy(input.productInfo.inspiration),
    },
    fixedCosts: input.fixedCosts
      .filter(isFixedCostComplete)
      .map((item) => ({ name: displayName(item.name), amount: round(fixedMonthlyCost(item), 2) }))
      .sort(byNameThenAmount),
    variableCosts: input.variableCosts
      .filter(isVariableCostComplete)
      .map((item) => ({ name: displayName(item.name), amount: round(variableCostPerProduct(item), 4) }))
      .sort(byNameThenAmount),
    pricing: {
      sellingPrice: round(input.metrics.sellingPrice, 2),
      unitsPerMonth: Math.round(input.metrics.unitsPerMonth),
    },
    improvement: {
      currentPrice: optionalNumber(input.improvementDraft.currentPrice),
      currentCosts: optionalNumber(input.improvementDraft.currentCosts),
      currentProblem: tidy(input.improvementDraft.currentProblem),
      proposedChange: tidy(input.improvementDraft.proposedChange),
      expectedBenefit: tidy(input.improvementDraft.expectedBenefit),
    },
  };
}

/** FNV-1a. Small, stable, and dependency-free — this is an identity, not a digest. */
export function planFingerprint(plan: CanonicalPlan): string {
  // Capitalisation is preserved for display but folded away here, so "Cardstock"
  // and "cardstock" resolve to one plan and therefore one cached report.
  const foldNames = (items: CanonicalCost[]) => items.map((item) => ({ ...item, name: item.name.toLowerCase() }));
  const serialized = JSON.stringify({
    ...plan,
    fixedCosts: foldNames(plan.fixedCosts),
    variableCosts: foldNames(plan.variableCosts),
  });
  let hash = 0x811c9dc5;
  for (let index = 0; index < serialized.length; index += 1) {
    hash ^= serialized.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `v6:${serialized.length}:${hash.toString(36)}`;
}

// ---------------------------------------------------------------------------
// Rubric
// ---------------------------------------------------------------------------

export interface RubricInput {
  costsRecorded: boolean;
  marginPct: number;
  profitPerUnit: number;
  /** Break-even sales needed per month, or null when the price never covers costs. */
  breakEvenUnits: number | null;
  unitsPerMonth: number;
  monthlyFixedCost: number;
  /** How many complete cost entries back the per-item cost. */
  costEntryCount: number;
  /** 0..1 completeness of the product description fields. */
  productClarity: number;
}

function unitEconomicsScore(input: RubricInput): number {
  if (input.profitPerUnit <= 0 || input.marginPct <= 0) return 0;
  return clamp(input.marginPct / MARGIN_FULL_CREDIT_PCT, 0, 1);
}

function breakEvenScore(input: RubricInput): number {
  if (input.monthlyFixedCost <= 0) return 1;
  if (input.breakEvenUnits === null) return 0;
  if (input.unitsPerMonth <= 0) return 0;
  const ratio = input.breakEvenUnits / input.unitsPerMonth;
  // Full credit while break-even sits at or under half the planned volume, and
  // no credit once it needs half again as many sales as the plan expects.
  return clamp((1.5 - ratio) / 1, 0, 1);
}

function costDepthScore(input: RubricInput): number {
  if (input.costEntryCount <= 0) return 0;
  if (input.costEntryCount === 1) return 0.5;
  if (input.costEntryCount === 2) return 0.8;
  return 1;
}

/**
 * Weighted, continuous rubric. Continuous is the point: the old buckets moved a
 * plan a full star between a 24.9% and a 25.0% margin, so two kids with
 * effectively the same product could see very different scores.
 */
export function scoreRubric(input: RubricInput): { rating: number; band: RatingBand; components: RubricComponent[] } {
  const components: RubricComponent[] = [
    {
      key: "unitEconomics",
      label: "Profit on each sale",
      weight: 0.5,
      score: unitEconomicsScore(input),
      note: `${percent(input.marginPct)} margin`,
    },
    {
      key: "breakEven",
      label: "Break-even headroom",
      weight: 0.25,
      score: breakEvenScore(input),
      note:
        input.monthlyFixedCost <= 0
          ? "no monthly fixed costs to recover"
          : input.breakEvenUnits === null
            ? "break-even is not reachable at this price"
            : `${input.breakEvenUnits} of ${input.unitsPerMonth} planned sales`,
    },
    {
      key: "costDepth",
      label: "Cost detail",
      weight: 0.15,
      score: costDepthScore(input),
      note: `${input.costEntryCount} complete cost ${plural(input.costEntryCount, "entry", "entries")}`,
    },
    {
      key: "productClarity",
      label: "Product clarity",
      weight: 0.1,
      score: clamp(input.productClarity, 0, 1),
      note: `${Math.round(clamp(input.productClarity, 0, 1) * 100)}% of the product details filled in`,
    },
  ];

  if (!input.costsRecorded) {
    return { rating: UNRATED_PLAN_RATING, band: "not-rated", components };
  }

  const weighted = components.reduce((sum, component) => sum + component.weight * component.score, 0);
  // Guard rails that keep the headline honest no matter how the other
  // components score: a plan that loses money on every sale is never "fine".
  const ceiling =
    input.profitPerUnit <= 0
      ? 2
      : input.marginPct < RISKY_MARGIN_PCT
        ? 3
        : input.marginPct < HEALTHY_MARGIN_PCT
          ? 4
          : UNTESTED_PLAN_CEILING;
  const rating = roundToHalf(clamp(1 + 4 * weighted, 1, ceiling));
  const band: RatingBand =
    input.profitPerUnit <= 0 ? "needs-work" : rating >= 4.5 ? "strong" : rating >= 3.5 ? "solid" : "developing";
  return { rating, band, components };
}

// ---------------------------------------------------------------------------
// Derived plan facts
// ---------------------------------------------------------------------------

interface CostDriver {
  name: string;
  perUnit: number;
  share: number;
}

interface PlanFacts {
  productName: string;
  targetCustomer: string;
  specialFeature: string;
  costEntryCount: number;
  productClarity: number;
  missingProductFields: string[];
  costDrivers: CostDriver[];
  fixedCostLoad: number;
  breakEvenRatio: number | null;
  healthyPrice: number;
  costGapPerUnit: number;
  before: { price: number; cost: number; profit: number; marginPct: number } | null;
}

function planFacts(input: EvaluationInput, plan: CanonicalPlan): PlanFacts {
  const { metrics } = input;
  const drivers = input.variableCosts
    .filter(isVariableCostComplete)
    .map((item) => ({ name: displayName(item.name), perUnit: variableCostPerProduct(item) }))
    .filter((item) => item.perUnit > 0)
    .sort((a, b) => (b.perUnit !== a.perUnit ? b.perUnit - a.perUnit : a.name.localeCompare(b.name)))
    .map((item) => ({
      ...item,
      share: metrics.variableCostPerUnit > 0 ? item.perUnit / metrics.variableCostPerUnit : 0,
    }));

  const clarityFields: Array<[string, boolean]> = [
    ["product name", plan.product.name.length > 0],
    ["description", plan.product.description.length >= 20],
    ["target customer", plan.product.targetCustomer.length > 0],
    ["special feature", plan.product.specialFeature.length > 0],
    ["category", plan.product.category.length > 0],
  ];
  const filled = clarityFields.filter(([, ok]) => ok).length;

  const beforePrice = plan.improvement.currentPrice;
  const beforeCost = plan.improvement.currentCosts;
  const before =
    input.mode === "improve" && beforePrice !== null && beforeCost !== null && beforePrice > 0
      ? {
          price: beforePrice,
          cost: beforeCost,
          profit: beforePrice - beforeCost,
          marginPct: ((beforePrice - beforeCost) / beforePrice) * 100,
        }
      : null;

  return {
    productName: plan.product.name || "This product",
    targetCustomer: plan.product.targetCustomer,
    specialFeature: plan.product.specialFeature,
    costEntryCount: plan.fixedCosts.length + plan.variableCosts.length,
    productClarity: filled / clarityFields.length,
    missingProductFields: clarityFields.filter(([, ok]) => !ok).map(([label]) => label),
    costDrivers: drivers,
    fixedCostLoad: metrics.fullCostPerUnit > 0 ? metrics.fixedCostPerUnit / metrics.fullCostPerUnit : 0,
    breakEvenRatio:
      metrics.breakEvenUnits !== null && metrics.unitsPerMonth > 0
        ? metrics.breakEvenUnits / metrics.unitsPerMonth
        : null,
    healthyPrice: priceForHealthyMargin(metrics.fullCostPerUnit),
    costGapPerUnit: Math.max(0, metrics.fullCostPerUnit - metrics.sellingPrice),
    before,
  };
}

// ---------------------------------------------------------------------------
// Findings
// ---------------------------------------------------------------------------

function finding(id: string, kind: FindingKind, text: string, anchors: string[] = []): Finding {
  return { id, kind, text: tidy(text), anchors };
}

function buildStrengths(input: EvaluationInput, facts: PlanFacts): Finding[] {
  const { metrics, costsRecorded } = input;
  const candidates: Finding[] = [];

  if (facts.before && costsRecorded && metrics.marginPct > facts.before.marginPct + 0.05) {
    candidates.push(
      finding(
        "improve-margin-gain",
        "strength",
        `The new plan lifts the margin on ${facts.productName} from ${percent(facts.before.marginPct)} to ${percent(metrics.marginPct)}, so the change is already paying off on paper.`,
        [percent(facts.before.marginPct), percent(metrics.marginPct)]
      )
    );
  }

  if (costsRecorded && metrics.profitPerUnit > 0) {
    candidates.push(
      finding(
        "unit-profit",
        "strength",
        metrics.marginPct >= HEALTHY_MARGIN_PCT
          ? `Each sale is planned to earn ${money(metrics.profitPerUnit)} after the full ${money(metrics.fullCostPerUnit)} it costs to make one, which is a ${percent(metrics.marginPct)} margin with room for surprises.`
          : `Each sale is planned to earn ${money(metrics.profitPerUnit)} after the full ${money(metrics.fullCostPerUnit)} it costs to make one, so the price already covers every cost you listed.`,
        [money(metrics.profitPerUnit), money(metrics.fullCostPerUnit)]
      )
    );
  }

  if (
    costsRecorded &&
    metrics.monthlyFixedCost > 0 &&
    metrics.breakEvenUnits !== null &&
    metrics.breakEvenUnits <= metrics.unitsPerMonth
  ) {
    candidates.push(
      finding(
        "break-even-headroom",
        "strength",
        `You only need ${metrics.breakEvenUnits} ${plural(metrics.breakEvenUnits, "sale", "sales")} a month to cover ${money(metrics.monthlyFixedCost)} of fixed costs, and the plan expects ${metrics.unitsPerMonth}.`,
        [String(metrics.breakEvenUnits), money(metrics.monthlyFixedCost), String(metrics.unitsPerMonth)]
      )
    );
  }

  if (costsRecorded && facts.costEntryCount >= 2) {
    candidates.push(
      finding(
        "cost-detail",
        "strength",
        `You recorded ${facts.costEntryCount} separate cost entries, so the ${money(metrics.fullCostPerUnit)} cost per item comes from real numbers instead of a guess.`,
        [String(facts.costEntryCount), money(metrics.fullCostPerUnit)]
      )
    );
  }

  if (!costsRecorded && metrics.sellingPrice > 0) {
    candidates.push(
      finding(
        "price-entered",
        "strength",
        `You picked a price of ${money(metrics.sellingPrice)}, which gives the plan a clear number to test once the costs are listed.`,
        [money(metrics.sellingPrice)]
      )
    );
  }

  if (facts.targetCustomer) {
    candidates.push(
      finding(
        "clear-customer",
        "strength",
        `The plan names a specific customer, "${facts.targetCustomer}", so you know exactly who to show ${facts.productName} to first.`,
        []
      )
    );
  }

  if (facts.specialFeature) {
    candidates.push(
      finding(
        "special-feature",
        "strength",
        `The special feature, ${facts.specialFeature}, gives customers a concrete reason to pick this over something similar.`,
        []
      )
    );
  }

  candidates.push(
    finding(
      "plan-exists",
      "strength",
      `${facts.productName} has a written plan with a price and an expected ${metrics.unitsPerMonth} sales a month, which is more than most ideas ever get.`,
      [String(metrics.unitsPerMonth)]
    )
  );

  return candidates.slice(0, 3);
}

function buildImprovements(input: EvaluationInput, facts: PlanFacts): Finding[] {
  const { metrics, costsRecorded } = input;
  const candidates: Finding[] = [];

  if (!costsRecorded) {
    candidates.push(
      finding(
        "record-costs",
        "improvement",
        `Record every material, fee, and other cost for one ${facts.productName} before trusting the profit or margin, because right now they are arithmetic on an empty cost list.`,
        []
      )
    );
  }

  if (costsRecorded && metrics.profitPerUnit <= 0) {
    candidates.push(
      finding(
        "below-cost",
        "improvement",
        `Each item costs ${money(metrics.fullCostPerUnit)} to make but sells for ${money(metrics.sellingPrice)}, so raise the price to about ${money(facts.healthyPrice)} or cut ${money(facts.costGapPerUnit)} of cost before selling anything.`,
        [money(metrics.fullCostPerUnit), money(metrics.sellingPrice), money(facts.healthyPrice)]
      )
    );
  }

  if (costsRecorded && metrics.profitPerUnit > 0 && metrics.marginPct < THIN_MARGIN_PCT) {
    candidates.push(
      finding(
        "thin-margin",
        "improvement",
        `A ${percent(metrics.marginPct)} margin leaves almost nothing for a mistake or a spoiled item. A price of ${money(facts.healthyPrice)} would reach about ${HEALTHY_MARGIN_PCT}% instead.`,
        [percent(metrics.marginPct), money(facts.healthyPrice)]
      )
    );
  }

  if (costsRecorded && facts.fixedCostLoad >= FIXED_COST_LOAD_LIMIT && metrics.unitsPerMonth > 0) {
    candidates.push(
      finding(
        "fixed-cost-load",
        "improvement",
        `Fixed costs add ${money(metrics.fixedCostPerUnit)} to every item because ${money(metrics.monthlyFixedCost)} a month is spread over only ${metrics.unitsPerMonth} sales. Selling ${metrics.unitsPerMonth * 2} a month would cut that share in half.`,
        [money(metrics.fixedCostPerUnit), money(metrics.monthlyFixedCost), String(metrics.unitsPerMonth)]
      )
    );
  }

  if (
    costsRecorded &&
    metrics.profitPerUnit > 0 &&
    facts.breakEvenRatio !== null &&
    facts.breakEvenRatio >= BREAK_EVEN_RISK_RATIO &&
    metrics.breakEvenUnits !== null
  ) {
    candidates.push(
      finding(
        "break-even-risk",
        "improvement",
        `You need ${metrics.breakEvenUnits} of your ${metrics.unitsPerMonth} planned sales just to cover fixed costs, so one slow month would lose money. Lower a fixed cost or plan for more sales.`,
        [String(metrics.breakEvenUnits), String(metrics.unitsPerMonth)]
      )
    );
  }

  const topDriver = facts.costDrivers[0];
  if (costsRecorded && topDriver && facts.costDrivers.length > 1 && topDriver.share >= COST_DRIVER_SHARE_LIMIT) {
    candidates.push(
      finding(
        "cost-driver",
        "improvement",
        `${topDriver.name} alone is ${money(topDriver.perUnit)} of your ${money(metrics.variableCostPerUnit)} material cost per item. Price that one input at two other places or buy a larger pack.`,
        [money(topDriver.perUnit), money(metrics.variableCostPerUnit)]
      )
    );
  }

  if (facts.missingProductFields.length > 0) {
    candidates.push(
      finding(
        "product-detail",
        "improvement",
        `Fill in the ${facts.missingProductFields.join(" and ")} so a customer can tell exactly what they are buying.`,
        []
      )
    );
  }

  candidates.push(
    finding(
      "validate-demand",
      "improvement",
      facts.targetCustomer
        ? `Nobody has bought this yet, so ask five people who match "${facts.targetCustomer}" whether ${money(metrics.sellingPrice)} feels fair and write down every answer.`
        : `Nobody has bought this yet, so ask five possible customers whether ${money(metrics.sellingPrice)} feels fair and write down every answer.`,
      [money(metrics.sellingPrice)]
    )
  );

  candidates.push(
    finding(
      "small-batch",
      "improvement",
      `Make a small first batch and compare what it really cost with the ${money(metrics.fullCostPerUnit)} this plan predicts.`,
      costsRecorded ? [money(metrics.fullCostPerUnit)] : []
    )
  );

  return candidates.slice(0, 3);
}

function buildNextSteps(input: EvaluationInput, facts: PlanFacts): Finding[] {
  const { metrics, costsRecorded } = input;
  const candidates: Finding[] = [];

  if (!costsRecorded) {
    candidates.push(
      finding(
        "step-record-costs",
        "next-step",
        "Record every material, fee, and other cost you use for one item, then reopen this report.",
        []
      )
    );
  }

  if (costsRecorded && metrics.profitPerUnit <= 0) {
    candidates.push(
      finding(
        "step-fix-price",
        "next-step",
        `Change the price to about ${money(facts.healthyPrice)} or remove ${money(facts.costGapPerUnit)} of cost, then recalculate the plan.`,
        [money(facts.healthyPrice)]
      )
    );
  }

  if (costsRecorded && metrics.profitPerUnit > 0 && metrics.marginPct < THIN_MARGIN_PCT) {
    candidates.push(
      finding(
        "step-test-price",
        "next-step",
        `Test ${money(facts.healthyPrice)} with a few customers and ask whether it still feels worth it.`,
        [money(facts.healthyPrice)]
      )
    );
  }

  const topDriver = facts.costDrivers[0];
  if (costsRecorded && topDriver && topDriver.share >= COST_DRIVER_SHARE_LIMIT && facts.costDrivers.length > 1) {
    candidates.push(
      finding(
        "step-cost-driver",
        "next-step",
        `Compare the price of ${topDriver.name} at two other shops or in a bigger pack.`,
        []
      )
    );
  }

  candidates.push(
    finding(
      "step-ask-customers",
      "next-step",
      facts.targetCustomer
        ? `Show ${facts.productName} to three people who match "${facts.targetCustomer}" and write down what they would change.`
        : `Show ${facts.productName} to three possible customers and write down what they would change.`,
      []
    )
  );

  if (costsRecorded && metrics.monthlyFixedCost > 0 && metrics.breakEvenUnits !== null) {
    candidates.push(
      finding(
        "step-break-even",
        "next-step",
        `Track your sales until you pass ${metrics.breakEvenUnits} in a month, because that is where fixed costs are covered.`,
        [String(metrics.breakEvenUnits)]
      )
    );
  }

  candidates.push(
    finding(
      "step-first-batch",
      "next-step",
      "Sell a small first batch and record the real cost of every item you make.",
      []
    )
  );

  candidates.push(
    finding(
      "step-compare",
      "next-step",
      "Compare your real sales and costs with this plan at the end of the month.",
      []
    )
  );

  return candidates.slice(0, 4);
}

// ---------------------------------------------------------------------------
// Verdict + diagnostics
// ---------------------------------------------------------------------------

function buildVerdict(input: EvaluationInput, facts: PlanFacts, band: RatingBand): string {
  const { metrics } = input;
  if (!input.costsRecorded) {
    return `Add the materials, fees, and other costs for ${facts.productName} before trusting this profit estimate. Your price is entered, but the plan is not ready for a profitability rating yet.`;
  }
  if (metrics.profitPerUnit <= 0) {
    return `${facts.productName} currently costs more to make than its selling price. Try raising the price to about ${money(facts.healthyPrice)} or lowering costs so every sale helps your business grow.`;
  }

  const lead = `${facts.productName} can earn about ${money(metrics.profitPerUnit)} per sale`;
  const coverage =
    metrics.monthlyFixedCost > 0 && metrics.breakEvenUnits !== null
      ? ` and covers its ${money(metrics.monthlyFixedCost)} of monthly fixed costs after ${metrics.breakEvenUnits} ${plural(metrics.breakEvenUnits, "sale", "sales")}`
      : "";
  const tail =
    band === "strong"
      ? "That gives you a strong cushion for surprises - great planning!"
      : band === "solid"
        ? "You have a working plan, and testing a slightly higher price or lower costs could make it even stronger."
        : `The ${percent(metrics.marginPct)} margin is thin, so a small price or cost change would make the plan much safer.`;
  return `${lead}${coverage}. ${tail}`;
}

function buildDiagnostics(input: EvaluationInput, plan: CanonicalPlan, facts: PlanFacts, rating: number): string {
  const { metrics, costsRecorded } = input;
  const unknown = "not calculated (no costs recorded)";
  const lines = [
    `Journey: ${plan.mode === "improve" ? "improving an existing product" : "creating a new product"}`,
    `Product: ${plan.product.name || "Unnamed product"}`,
    `Description: ${plan.product.description || "Not provided"}`,
    `Target customer: ${plan.product.targetCustomer || "Not provided"}`,
    `Special feature: ${plan.product.specialFeature || "Not provided"}`,
    `Category: ${plan.product.category || "Not provided"}`,
    `Current challenge: ${plan.product.currentChallenge || "Not provided"}`,
    `Improvement goal: ${plan.product.improvementGoal || "Not provided"}`,
    `Inspiration: ${plan.product.inspiration || "Not provided"}`,
    "",
    `Cost entries recorded: ${costsRecorded ? `Yes (${facts.costEntryCount})` : "No. Profit and margin are not real yet."}`,
    `Materials and per-item inputs already listed: ${plan.variableCosts.length > 0 ? plan.variableCosts.map((item) => item.name).join(", ") : "None"}`,
    `Fixed costs already listed: ${plan.fixedCosts.length > 0 ? plan.fixedCosts.map((item) => item.name).join(", ") : "None"}`,
    `Selling price: ${money(metrics.sellingPrice)}`,
    `Expected sales per month: ${metrics.unitsPerMonth}`,
    `Monthly fixed costs: ${costsRecorded ? money(metrics.monthlyFixedCost) : unknown}`,
    `Variable cost per item: ${costsRecorded ? money(metrics.variableCostPerUnit) : unknown}`,
    `Fixed-cost share per item: ${costsRecorded ? money(metrics.fixedCostPerUnit) : unknown}`,
    `Full cost per item: ${costsRecorded ? money(metrics.fullCostPerUnit) : unknown}`,
    `Profit per item: ${costsRecorded ? money(metrics.profitPerUnit) : unknown}`,
    `Profit margin: ${costsRecorded ? percent(metrics.marginPct) : unknown}`,
    `Monthly profit: ${costsRecorded ? money(metrics.monthlyProfit) : unknown}`,
    `Break-even sales per month: ${
      !costsRecorded
        ? unknown
        : metrics.breakEvenUnits === null
          ? "never reached at this price"
          : `${metrics.breakEvenUnits} (plan expects ${metrics.unitsPerMonth})`
    }`,
    `Biggest per-item input: ${
      facts.costDrivers.length > 0
        ? `${facts.costDrivers[0].name} at ${money(facts.costDrivers[0].perUnit)}`
        : "None recorded"
    }`,
    `LaunchPad business rating (already decided, never change it): ${rating} out of 5`,
  ];

  if (facts.before) {
    lines.push(
      "",
      `Before the change: price ${money(facts.before.price)}, cost ${money(facts.before.cost)}, profit ${money(facts.before.profit)} per sale, margin ${percent(facts.before.marginPct)}`,
      `Proposed change: ${plan.improvement.proposedChange || "Not provided"}`,
      `Expected benefit: ${plan.improvement.expectedBenefit || "Not provided"}`
    );
  }

  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

export function evaluateBusinessPlan(input: EvaluationInput): BusinessEvaluation {
  const plan = canonicalPlan(input);
  const facts = planFacts(input, plan);
  const { rating, band, components } = scoreRubric({
    costsRecorded: input.costsRecorded,
    marginPct: input.metrics.marginPct,
    profitPerUnit: input.metrics.profitPerUnit,
    breakEvenUnits: input.metrics.breakEvenUnits,
    unitsPerMonth: input.metrics.unitsPerMonth,
    monthlyFixedCost: input.metrics.monthlyFixedCost,
    costEntryCount: facts.costEntryCount,
    productClarity: facts.productClarity,
  });

  return {
    rating,
    verdict: buildVerdict(input, facts, band),
    band,
    components,
    strengths: buildStrengths(input, facts),
    improvements: buildImprovements(input, facts),
    nextSteps: buildNextSteps(input, facts),
    diagnostics: buildDiagnostics(input, plan, facts, rating),
    fingerprint: planFingerprint(plan),
  };
}

// ---------------------------------------------------------------------------
// Rewrite verification
// ---------------------------------------------------------------------------

/**
 * A rewrite is only accepted when it still carries every number LaunchPad put
 * in the original sentence. `$4.00` may be written as `$4`, but `$5.00` may not
 * replace it — that would be the model changing a fact, not the wording.
 */
export function preservesAnchors(rewrite: string, anchors: string[]): boolean {
  const haystack = tidy(rewrite);
  return anchors.every((anchor) => {
    if (haystack.includes(anchor)) return true;
    const trimmedMoney = anchor.match(/^\$(\d+)\.00$/);
    return trimmedMoney ? new RegExp(`\\$${trimmedMoney[1]}(?!\\d|\\.\\d)`).test(haystack) : false;
  });
}

/**
 * Pairs each finding with its AI rewrite, keeping LaunchPad's own sentence
 * whenever the rewrite is missing, too short, or has dropped a number. The
 * substance and the ordering are always LaunchPad's; only the wording can be
 * the model's.
 */
export function applyRewrites(
  findings: Finding[],
  rewrites: unknown,
  isSafe: (text: string, finding: Finding) => boolean = () => true
): { text: string[]; usedCount: number } {
  const list = Array.isArray(rewrites) ? rewrites : [];
  let usedCount = 0;
  const text = findings.map((item, index) => {
    const candidate = list[index];
    if (typeof candidate !== "string") return item.text;
    const cleaned = tidy(candidate);
    if (cleaned.length < 15 || cleaned.length > 400) return item.text;
    if (!preservesAnchors(cleaned, item.anchors)) return item.text;
    if (!isSafe(cleaned, item)) return item.text;
    usedCount += 1;
    return cleaned;
  });
  return { text, usedCount };
}
