export function normalizeProductName(name: string): string {
  return name.replace(/\s+/g, " ").trim();
}

export function limitProductName(name: string): string {
  return normalizeProductName(name);
}
