export interface PurchaseQuantities { ordered: number; received: number; lost: number; extraReceived?: number }
export type DerivedPurchaseStatus = "PENDING" | "PARTIALLY_RECEIVED" | "COMPLETE" | "CANCELLED";

export function pendingPurchaseQuantity(value: PurchaseQuantities): number {
  validatePurchaseQuantities(value);
  return value.ordered - value.received - value.lost;
}

export function validatePurchaseQuantities(value: PurchaseQuantities): void {
  for (const [name, quantity] of Object.entries(value)) {
    if (!Number.isSafeInteger(quantity) || quantity < 0) throw new RangeError(`${name} quantity must be a non-negative whole number.`);
  }
  if (value.ordered <= 0) throw new RangeError("Ordered quantity must be positive.");
  if (value.received + value.lost > value.ordered) throw new RangeError("Received + pending + lost must equal ordered quantity.");
}

export function assertReceiptWithinPending(value: PurchaseQuantities, receiptQuantity: number): void {
  if (!Number.isSafeInteger(receiptQuantity) || receiptQuantity <= 0) throw new RangeError("Receipt quantity must be a positive whole number.");
  if (receiptQuantity > pendingPurchaseQuantity(value)) throw new RangeError("Receipt quantity exceeds the current pending quantity.");
}

export function derivePurchaseStatus(value: PurchaseQuantities, explicit?: "COMPLETE" | "CANCELLED"): DerivedPurchaseStatus {
  if (explicit) return explicit;
  const pending = pendingPurchaseQuantity(value);
  if (pending === 0) return "COMPLETE";
  return value.received > 0 ? "PARTIALLY_RECEIVED" : "PENDING";
}
