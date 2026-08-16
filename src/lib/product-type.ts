import type { ProductInfo } from "@/context/AppStateContext";

const FOOD_SIGNALS = /\b(?:food|drink|snack|cookie|cookies|cake|cakes|lemonade|baked goods?|candy|meal|meals)\b/i;
const DIGITAL_SIGNALS = /\b(?:app|apps|game|games|website|websites|digital|download|downloads|ebook|software)\b/i;
const PHYSICAL_SIGNALS = /\b(?:bracelet|bracelets|jewelry|kit|kits|craft|crafts|product|products|shirt|shirts|sticker|stickers|candle|candles|soap|soaps|card|cards|notebook|notebooks|toy|toys|artwork|goods?|item|items)\b/i;
const SERVICE_SIGNALS = /\b(?:service|services|tutor|tutoring|lesson|lessons|coach|coaching|consult|consulting|babysit|babysitting|pet sitting|dog walking|lawn care|car wash|cleaning|photography|delivery|repair|repairs)\b/i;

export function categoryFromDescription(description: string): string {
  if (FOOD_SIGNALS.test(description)) return "Food & Beverage";
  if (DIGITAL_SIGNALS.test(description)) return "Digital Product";
  if (PHYSICAL_SIGNALS.test(description)) return "Physical Product";
  if (SERVICE_SIGNALS.test(description)) return "Service";
  return "Physical Product";
}

type ProductTypeInput = Pick<ProductInfo, "category"> & Partial<Pick<ProductInfo, "productName" | "productDescription">>;

export function isServiceProduct(product: ProductTypeInput): boolean {
  const description = `${product.productName ?? ""} ${product.productDescription ?? ""}`.trim();
  if (FOOD_SIGNALS.test(description) || DIGITAL_SIGNALS.test(description) || PHYSICAL_SIGNALS.test(description)) {
    return false;
  }
  if (SERVICE_SIGNALS.test(description)) return true;
  return /^service$/i.test(product.category.trim());
}

export function saleUnitLabels(product: ProductTypeInput) {
  const service = isServiceProduct(product);
  return {
    service,
    singular: service ? "session" : "item",
    plural: service ? "sessions" : "items",
    salesPlural: service ? "sessions" : "units",
  } as const;
}
