import type {
  FixedCostItem,
  PricingInfo,
  VariableCostItem,
} from "@/context/AppStateContext";

export interface PricingMetrics {
  sellingPrice: number;
  unitsPerMonth: number;
  monthlyFixedCost: number;
  variableCostPerUnit: number;
  fixedCostPerUnit: number;
  fullCostPerUnit: number;
  profitPerUnit: number;
  monthlyRevenue: number;
  monthlyVariableCost: number;
  monthlyCost: number;
  monthlyProfit: number;
  marginPct: number;
  contributionPerUnit: number;
  breakEvenUnits: number | null;
}

export function fixedMonthlyCost(item: FixedCostItem): number {
  const totalCost = Number(item.totalCost);
  if (!Number.isFinite(totalCost) || totalCost <= 0) return 0;
  if (item.type === "monthly") return totalCost;

  const months = Number(item.monthsOfUse);
  if (!Number.isFinite(months) || months <= 0) return 0;
  return totalCost / months;
}

export function variableCostPerProduct(item: VariableCostItem): number {
  const pricePerPack = Number(item.pricePerPack);
  const unitsPerPack = Number(item.unitsPerPack);
  const unitsPerProduct = Number(item.unitsPerProduct);
  if (
    !Number.isFinite(pricePerPack) ||
    !Number.isFinite(unitsPerPack) ||
    !Number.isFinite(unitsPerProduct) ||
    pricePerPack <= 0 ||
    unitsPerPack <= 0 ||
    unitsPerProduct <= 0
  ) {
    return 0;
  }
  return (pricePerPack / unitsPerPack) * unitsPerProduct;
}

export function isFixedCostComplete(item: FixedCostItem): boolean {
  if (!item.name.trim()) return false;
  if (item.totalCost === "" || Number(item.totalCost) <= 0) return false;
  return item.type === "monthly" || (item.monthsOfUse !== "" && Number(item.monthsOfUse) > 0);
}

export function isVariableCostComplete(item: VariableCostItem): boolean {
  return Boolean(
    item.name.trim() &&
      item.pricePerPack !== "" &&
      Number(item.pricePerPack) > 0 &&
      item.unitsPerPack !== "" &&
      Number(item.unitsPerPack) > 0 &&
      item.unitsPerProduct !== "" &&
      Number(item.unitsPerProduct) > 0
  );
}

export function calculatePricingMetrics(input: {
  fixedCosts: FixedCostItem[];
  variableCosts: VariableCostItem[];
  pricing: PricingInfo;
}): PricingMetrics {
  const sellingPrice = Number(input.pricing.sellingPrice) || 0;
  const unitsPerMonth = Number(input.pricing.unitsPerMonth) || 0;
  const monthlyFixedCost = input.fixedCosts.reduce(
    (sum, item) => sum + fixedMonthlyCost(item),
    0
  );
  const variableCostPerUnit = input.variableCosts.reduce(
    (sum, item) => sum + variableCostPerProduct(item),
    0
  );
  const fixedCostPerUnit = unitsPerMonth > 0 ? monthlyFixedCost / unitsPerMonth : 0;
  const fullCostPerUnit = variableCostPerUnit + fixedCostPerUnit;
  const profitPerUnit = sellingPrice - fullCostPerUnit;
  const monthlyRevenue = sellingPrice * unitsPerMonth;
  const monthlyVariableCost = variableCostPerUnit * unitsPerMonth;
  const monthlyCost = monthlyFixedCost + monthlyVariableCost;
  const monthlyProfit = monthlyRevenue - monthlyCost;
  const marginPct = sellingPrice > 0 ? (profitPerUnit / sellingPrice) * 100 : 0;
  const contributionPerUnit = sellingPrice - variableCostPerUnit;
  const breakEvenUnits =
    contributionPerUnit > 0
      ? Math.ceil(monthlyFixedCost / contributionPerUnit)
      : null;

  return {
    sellingPrice,
    unitsPerMonth,
    monthlyFixedCost,
    variableCostPerUnit,
    fixedCostPerUnit,
    fullCostPerUnit,
    profitPerUnit,
    monthlyRevenue,
    monthlyVariableCost,
    monthlyCost,
    monthlyProfit,
    marginPct,
    contributionPerUnit,
    breakEvenUnits,
  };
}

export function formatMoney(value: number): string {
  return value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function roundMoney(value: number): number {
  return Math.max(0, Math.round(value * 100) / 100);
}
