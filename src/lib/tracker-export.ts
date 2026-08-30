import type { TrackerData } from "@/context/TrackerContext";
import { localToday } from "@/lib/date-utils";

function csvCell(value: string | number): string {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function inventoryCsv(data: TrackerData): string {
  const rows: Array<Array<string | number>> = [
    ["Type", "Name", "Status", "Quantity", "Unit", "Cost", "Selling price", "Supplier", "Used for"],
  ];

  data.inventory.forEach((item) => {
    const remaining = Math.max(0, item.quantityMade - item.quantitySold);
    const threshold = Number(item.lowStockAt) || 3;
    const status = remaining <= 0 ? "Out of stock" : remaining <= threshold ? "Low stock" : "In stock";
    rows.push(["Product", item.name, status, remaining, "items", item.costPerItem, item.sellingPrice, "", ""]);
  });
  data.materials.forEach((item) => {
    const threshold = Number(item.lowStockAt) || 3;
    const status = item.quantityAvailable <= 0 ? "Out of stock" : item.quantityAvailable <= threshold ? "Low stock" : "In stock";
    rows.push(["Material", item.name, status, item.quantityAvailable, item.unitType, item.cost, "", item.supplier, item.usedForProductName]);
  });

  return rows.map((row) => row.map(csvCell).join(",")).join("\n");
}

export function trackerBackupJson(data: TrackerData): string {
  return JSON.stringify({ exportedAt: new Date().toISOString(), version: 1, tracker: data }, null, 2);
}

export function downloadTextFile(contents: string, filename: string, mimeType: string): void {
  const blob = new Blob([contents], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.hidden = true;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  globalThis.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function downloadTrackerBackup(data: TrackerData): void {
  downloadTextFile(trackerBackupJson(data), `launchpad-business-${localToday()}.json`, "application/json");
}

export function downloadInventoryCsv(data: TrackerData): void {
  downloadTextFile(inventoryCsv(data), `launchpad-inventory-${localToday()}.csv`, "text/csv;charset=utf-8");
}
