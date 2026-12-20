import { decimal, money, type MoneyInput } from "@/shared/domain/money";
export function totalCollected(input: { preCollected: MoneyInput; inStoreCollected: MoneyInput; courierCollected: MoneyInput | null }): string {
  return money(decimal(input.preCollected).plus(input.inStoreCollected).plus(input.courierCollected ?? 0));
}
export function validateCollection(input: { amount: MoneyInput; existingCollected: MoneyInput; collectable: MoneyInput }): string {
  const amount = decimal(input.amount);
  if (!amount.isPositive()) throw new RangeError("Collection must be greater than zero.");
  if (decimal(input.existingCollected).plus(amount).greaterThan(input.collectable)) throw new RangeError("Collected amount cannot exceed the customer collectable amount.");
  return money(amount);
}
