import { splitMoney, type MoneyInput } from "@/shared/domain/money";

export interface SplitAmountSnapshot { unitPrice: MoneyInput; lineDiscount: MoneyInput; lineTotal: MoneyInput; historicalUnitCost: MoneyInput | null }
export interface SplitResult { original: { quantity: number } & Record<keyof SplitAmountSnapshot, string | null>; split: { quantity: number } & Record<keyof SplitAmountSnapshot, string | null> }

export function splitOrderLine(quantity: number, splitQuantity: number, values: SplitAmountSnapshot): SplitResult {
  if (!Number.isSafeInteger(quantity) || !Number.isSafeInteger(splitQuantity) || splitQuantity <= 0 || splitQuantity >= quantity) throw new RangeError("A line split must leave positive quantities on both resulting lines.");
  const [splitTotal, originalTotal] = splitMoney(values.lineTotal, splitQuantity, quantity);
  const [splitDiscount, originalDiscount] = splitMoney(values.lineDiscount, splitQuantity, quantity);
  return {
    original: { quantity: quantity - splitQuantity, unitPrice: String(values.unitPrice), lineDiscount: originalDiscount, lineTotal: originalTotal, historicalUnitCost: values.historicalUnitCost === null ? null : String(values.historicalUnitCost) },
    split: { quantity: splitQuantity, unitPrice: String(values.unitPrice), lineDiscount: splitDiscount, lineTotal: splitTotal, historicalUnitCost: values.historicalUnitCost === null ? null : String(values.historicalUnitCost) },
  };
}
