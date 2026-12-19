import type { InternalOrderStatus } from "./order-status.policy";

export interface QuantityStatus { status: InternalOrderStatus; quantity: number }

const preDispatchRank: Partial<Record<InternalOrderStatus, number>> = {
  PENDING: 0,
  CONFIRMED: 1,
  PRE_ORDER: 2,
  ON_HOLD: 3,
  READY_TO_DISPATCH: 4,
  PACKAGED: 5,
};

export function deriveOrderStatus(lines: readonly QuantityStatus[]): InternalOrderStatus {
  if (lines.length === 0) throw new RangeError("Cannot derive order status without quantity lines.");
  for (const line of lines) {
    if (!Number.isSafeInteger(line.quantity) || line.quantity <= 0) throw new RangeError("Order line quantities must be positive whole numbers.");
  }
  const totals = new Map<InternalOrderStatus, number>();
  for (const line of lines) totals.set(line.status, (totals.get(line.status) ?? 0) + line.quantity);
  const statuses = new Set(totals.keys());
  if (statuses.size === 1) return lines[0]!.status;
  const has = (...values: InternalOrderStatus[]) => values.every((value) => statuses.has(value));
  const only = (...values: InternalOrderStatus[]) => [...statuses].every((value) => values.includes(value));

  if (statuses.has("CANCELLED") && statuses.size === 1) return "CANCELLED";
  if (only("DELIVERED", "RETURN_PROCESSING") && has("DELIVERED", "RETURN_PROCESSING")) return "PD_PROCESSING";
  if (only("DELIVERED", "EXCHANGE_PROCESSING") && has("DELIVERED", "EXCHANGE_PROCESSING")) return "PX_PROCESSING";
  if (statuses.has("EXCHANGE_PROCESSING") && only("EXCHANGE_PROCESSING", "EXCHANGED", "DELIVERED", "RETURNED")) return "EXCHANGE_PROCESSING";
  if (only("DELIVERED", "EXCHANGED") && has("DELIVERED", "EXCHANGED")) return "PARTIALLY_EXCHANGED";
  if (only("DELIVERED", "RETURNED") && has("DELIVERED", "RETURNED")) return "PARTIALLY_DELIVERED";
  if (statuses.has("DAMAGED") || statuses.has("LOST")) return "MIXED";
  if (only("DELIVERED", "EXCHANGED", "RETURNED") && has("EXCHANGED")) return "PARTIALLY_EXCHANGED";
  if (only("DELIVERED", "EXCHANGED", "RETURNED") && has("DELIVERED", "RETURNED")) return "PARTIALLY_DELIVERED";

  if ([...statuses].every((status) => status in preDispatchRank)) {
    return [...statuses].sort((a, b) => preDispatchRank[a]! - preDispatchRank[b]!)[0]!;
  }
  if (statuses.size === 2 && statuses.has("CANCELLED")) {
    const active = [...statuses].find((status) => status !== "CANCELLED");
    if (active && active in preDispatchRank) return active;
  }
  return "MIXED";
}
