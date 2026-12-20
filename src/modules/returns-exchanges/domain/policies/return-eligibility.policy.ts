import type { InternalOrderStatus } from "@/modules/orders/domain/policies/order-status.policy";

export function assertReturnEligible(status: InternalOrderStatus, requestedQuantity: number, eligibleQuantity: number): void {
  if (status !== "DELIVERED" && status !== "DISPATCHED") throw new Error("Only delivered goods or physically returned dispatched goods can enter return processing.");
  if (!Number.isSafeInteger(requestedQuantity) || requestedQuantity <= 0 || requestedQuantity > eligibleQuantity) throw new RangeError("Return quantity exceeds the eligible quantity.");
}
