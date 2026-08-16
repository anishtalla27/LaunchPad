import type { AppState } from "@/context/AppStateContext";
import { fixedMonthlyCost, formatMoney, isFixedCostComplete } from "@/lib/pricing-math";

export function buildStateSystemNote(state: AppState): string {
  const completeFixedCosts = state.fixedCosts.filter(isFixedCostComplete);
  const monthlyFixedCost = completeFixedCosts.reduce((sum, item) => sum + fixedMonthlyCost(item), 0);
  const visibleState = {
    journeyMode: state.journeyMode,
    productInfo: {
      name: state.productInfo.productName,
      description: state.productInfo.productDescription,
      targetCustomer: state.productInfo.targetCustomer,
      specialFeature: state.productInfo.specialFeature,
      category: state.productInfo.category,
      currentChallenge: state.productInfo.currentChallenge,
      improvementGoal: state.productInfo.improvementGoal,
      inspiration: state.productInfo.inspiration,
    },
    fixedCosts: state.fixedCosts.map((item) => ({
      id: item.id,
      name: item.name,
      amount: item.totalCost,
      type: item.type,
      months: item.monthsOfUse,
      category: item.category,
      monthlyEquivalent: formatMoney(fixedMonthlyCost(item)),
    })),
    monthlyFixedCost: formatMoney(monthlyFixedCost),
    variableCosts: state.variableCosts.map((item) => ({
      id: item.id,
      name: item.name,
      pricePerPack: item.pricePerPack,
      unitsPerPack: item.unitsPerPack,
      unitsPerProduct: item.unitsPerProduct,
      category: item.category,
    })),
    pricing: {
      sellingPrice: state.pricing.sellingPrice,
      unitsPerMonth: state.pricing.unitsPerMonth,
    },
  };

  return `Current product state (source of truth):\n${JSON.stringify(visibleState, null, 2)}`;
}

export function fixedCostAnswer(input: string, state: AppState): string | null {
  if (/^\s*(?:add|record|update|change|set|remove|delete)\b/i.test(input)) return null;
  const asksAboutFixedCosts = /\bfixed costs?\b/i.test(input) &&
    /\b(?:what|which|list|show|all|total|sum|monthly|month|cover|pay|cost)\b/i.test(input);
  if (!asksAboutFixedCosts) return null;

  const completeCosts = state.fixedCosts.filter(isFixedCostComplete);
  if (completeCosts.length === 0) return "You do not have any complete fixed costs recorded yet.";

  const equivalents = completeCosts.map((item) => fixedMonthlyCost(item));
  const itemized = completeCosts
    .map((item, index) => `${item.name}: $${formatMoney(equivalents[index])} per month`)
    .join("; ");
  const equation = equivalents.map((amount) => `$${formatMoney(amount)}`).join(" + ");
  const total = equivalents.reduce((sum, amount) => sum + amount, 0);
  return `Your fixed costs are ${itemized}. Monthly equivalents: ${equation} = $${formatMoney(total)} total per month.`;
}
