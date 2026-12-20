import type { InventoryBucket } from "@/modules/inventory/domain/policies/inventory-movement.policy";
import type { InternalOrderStatus } from "@/modules/orders/domain/policies/order-status.policy";

export type ReturnDisposition = "SELLABLE" | "DAMAGED" | "LOST";
export function returnOutcome(disposition: ReturnDisposition): { destinationBucket: InventoryBucket; orderStatus: InternalOrderStatus } {
  switch (disposition) {
    case "SELLABLE": return { destinationBucket: "AVAILABLE", orderStatus: "RETURNED" };
    case "DAMAGED": return { destinationBucket: "DAMAGED", orderStatus: "DAMAGED" };
    case "LOST": return { destinationBucket: "LOST", orderStatus: "LOST" };
  }
}

export function assertReturnReceipt(input: { status: InternalOrderStatus; incomingQuantity: number; requestedQuantity: number }): void {
  if (input.status !== "RETURN_PROCESSING") throw new Error("The order quantity is not in return processing.");
  if (!Number.isSafeInteger(input.requestedQuantity) || input.requestedQuantity <= 0 || input.requestedQuantity > input.incomingQuantity) throw new RangeError("Received quantity exceeds Incoming transit.");
}
