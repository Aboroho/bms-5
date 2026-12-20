export type InternalOrderStatus =
  | "PENDING"
  | "CONFIRMED"
  | "PRE_ORDER"
  | "ON_HOLD"
  | "READY_TO_DISPATCH"
  | "PACKAGED"
  | "DISPATCHED"
  | "DELIVERED"
  | "RETURN_PROCESSING"
  | "EXCHANGE_PROCESSING"
  | "RETURNED"
  | "EXCHANGED"
  | "DAMAGED"
  | "LOST"
  | "CANCELLED"
  | "PD_PROCESSING"
  | "PX_PROCESSING"
  | "PARTIALLY_DELIVERED"
  | "PARTIALLY_EXCHANGED"
  | "MIXED";

export type TransitionSource =
  | "MANUAL"
  | "COURIER_BOOKING"
  | "READY_PARCEL"
  | "PHYSICAL_HANDOFF"
  | "ROLLBACK"
  | "DERIVED";

const normalTransitions: Partial<Record<InternalOrderStatus, readonly InternalOrderStatus[]>> = {
  PENDING: ["CONFIRMED", "PRE_ORDER", "ON_HOLD", "CANCELLED"],
  CONFIRMED: ["PENDING", "PRE_ORDER", "ON_HOLD", "READY_TO_DISPATCH", "CANCELLED"],
  PRE_ORDER: ["PENDING", "CONFIRMED", "ON_HOLD", "CANCELLED"],
  ON_HOLD: ["PENDING", "CONFIRMED", "PRE_ORDER", "CANCELLED"],
  READY_TO_DISPATCH: ["DISPATCHED", "ON_HOLD", "PRE_ORDER", "CANCELLED"],
  PACKAGED: ["DISPATCHED", "ON_HOLD", "PRE_ORDER", "CANCELLED"],
  CANCELLED: ["PENDING", "CONFIRMED", "PRE_ORDER", "ON_HOLD"],
};

export interface OrderTransitionContext {
  source: TransitionSource;
  courierBooked?: boolean;
  rollbackComplete?: boolean;
  hasAvailableReservation?: boolean;
}

export function isOrderTransitionAllowed(
  from: InternalOrderStatus,
  to: InternalOrderStatus,
  context: OrderTransitionContext,
): boolean {
  if (from === to) return false;
  if (to === "PACKAGED") return context.source === "READY_PARCEL" && from === "READY_TO_DISPATCH";
  if (to === "READY_TO_DISPATCH")
    return (
      context.source === "COURIER_BOOKING" && context.courierBooked === true && from === "CONFIRMED"
    );
  if (to === "DISPATCHED")
    return (
      context.source === "PHYSICAL_HANDOFF" &&
      context.courierBooked === true &&
      (from === "READY_TO_DISPATCH" || from === "PACKAGED")
    );
  if (context.source === "DERIVED")
    return [
      "DELIVERED",
      "RETURN_PROCESSING",
      "EXCHANGE_PROCESSING",
      "RETURNED",
      "EXCHANGED",
      "DAMAGED",
      "LOST",
      "PD_PROCESSING",
      "PX_PROCESSING",
      "PARTIALLY_DELIVERED",
      "PARTIALLY_EXCHANGED",
      "MIXED",
    ].includes(to);
  if (from === "PACKAGED" && ["ON_HOLD", "PRE_ORDER", "CANCELLED"].includes(to))
    return context.source === "ROLLBACK" && context.rollbackComplete === true;
  return context.source === "MANUAL" && (normalTransitions[from]?.includes(to) ?? false);
}

export function assertOrderTransition(
  from: InternalOrderStatus,
  to: InternalOrderStatus,
  context: OrderTransitionContext,
): void {
  if (!isOrderTransitionAllowed(from, to, context)) {
    throw new Error(
      `Order transition ${from} → ${to} is not allowed for ${context.source.toLowerCase()} workflow.`,
    );
  }
}
