import type { InventoryBucket } from "./inventory-movement.policy";

export interface StockBucketQuantity { bucket: InventoryBucket; quantity: number }

export function availableForSale(balances: readonly StockBucketQuantity[]): number {
  return balances.find((balance) => balance.bucket === "AVAILABLE")?.quantity ?? 0;
}

export function onHandQuantity(balances: readonly StockBucketQuantity[]): number {
  return balances.filter((balance) => balance.bucket === "AVAILABLE" || balance.bucket === "BOOKED").reduce((total, balance) => total + balance.quantity, 0);
}

export function canReserveWholeOrder(lines: readonly { requested: number; available: number }[]): boolean {
  if (lines.length === 0) return false;
  return lines.every((line) => Number.isSafeInteger(line.requested) && line.requested > 0 && Number.isSafeInteger(line.available) && line.available >= line.requested);
}
