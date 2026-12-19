import { decimal, money, type MoneyInput } from "@/shared/domain/money";

export interface RefundLimitInput { amount: MoneyInput; cumulativeCollected: MoneyInput; existingRefunds: MoneyInput; overrideAllowed: boolean; overrideReason?: string }
export function validateRefund(input: RefundLimitInput): string {
  const amount = decimal(input.amount);
  if (!amount.isPositive()) throw new RangeError("Refund amount must be greater than zero.");
  const remaining = decimal(input.cumulativeCollected).minus(input.existingRefunds);
  if (amount.greaterThan(remaining)) {
    if (!input.overrideAllowed) throw new RangeError("Refund exceeds the customer's cumulative collected amount.");
    if (!input.overrideReason?.trim()) throw new RangeError("An explanation is required for an above-collected refund override.");
  }
  return money(amount);
}
