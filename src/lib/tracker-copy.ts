function singular(value: string): string {
  const normalized = value.trim().toLowerCase();
  return normalized.endsWith("s") ? normalized.slice(0, -1) : normalized;
}

export function quantityWithItemName(quantity: number, unitType: string, itemName: string): string {
  const unit = singular(unitType);
  const nameWords = itemName.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).map(singular);
  if (unit && nameWords.includes(unit)) return `${quantity} ${itemName}`;
  return `${quantity} ${unitType} of ${itemName}`;
}
