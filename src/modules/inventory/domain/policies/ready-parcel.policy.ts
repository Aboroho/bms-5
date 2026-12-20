import type { ReadyParcelDecision } from "@/modules/inventory/domain/entities/ready-parcel-batch";

export interface ReadyParcelOrderState { internalStatus: string; courierBooked: boolean; decision: ReadyParcelDecision; frozenAllocationCount: number }
export function canIncludeInReadyParcel(order: Pick<ReadyParcelOrderState, "internalStatus" | "courierBooked">): boolean {
  return order.internalStatus === "READY_TO_DISPATCH" && order.courierBooked;
}
export function validateReadyParcelConfirmation(orders: readonly ReadyParcelOrderState[]): void {
  const packaged = orders.filter((order) => order.decision === "PACKAGED");
  if (packaged.length === 0) throw new RangeError("Package at least one order before confirming the batch.");
  if (orders.some((order) => order.decision === "UNPROCESSED")) throw new RangeError("Process or skip every order before confirming the batch.");
  if (packaged.some((order) => order.frozenAllocationCount === 0)) throw new RangeError("Every packaged order must have a frozen rack allocation.");
}
