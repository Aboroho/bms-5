import Decimal from "decimal.js";

export type MoneyInput = string | number | Decimal;

const moneyConfig = { precision: 32, rounding: Decimal.ROUND_HALF_UP } as const;

export function decimal(value: MoneyInput): Decimal {
  Decimal.set(moneyConfig);
  if (typeof value === "number" && !Number.isFinite(value)) {
    throw new RangeError("Money must be a finite number.");
  }
  return new Decimal(value);
}

export function money(value: MoneyInput): string {
  return decimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
}

export function addMoney(...values: MoneyInput[]): string {
  return money(values.reduce<Decimal>((total, value) => total.plus(decimal(value)), decimal(0)));
}

export function subtractMoney(left: MoneyInput, right: MoneyInput): string {
  return money(decimal(left).minus(decimal(right)));
}

export function multiplyMoney(amount: MoneyInput, quantity: number): string {
  if (!Number.isSafeInteger(quantity)) throw new RangeError("Quantity must be a whole integer.");
  return money(decimal(amount).times(quantity));
}

export function calculateDiscount(
  base: MoneyInput,
  discount: { kind: "FIXED"; amount: MoneyInput } | { kind: "PERCENT"; amount: MoneyInput },
): string {
  const basis = decimal(base);
  const raw = discount.kind === "FIXED" ? decimal(discount.amount) : basis.times(discount.amount).div(100);
  return money(Decimal.min(Decimal.max(raw, 0), basis));
}

export function splitMoney(total: MoneyInput, firstQuantity: number, totalQuantity: number): [string, string] {
  if (!Number.isSafeInteger(firstQuantity) || !Number.isSafeInteger(totalQuantity) || totalQuantity <= 0 || firstQuantity < 0 || firstQuantity > totalQuantity) {
    throw new RangeError("Split quantities must be whole units within the original quantity.");
  }
  const totalAmount = decimal(total);
  const first = money(totalAmount.times(firstQuantity).div(totalQuantity));
  return [first, money(totalAmount.minus(decimal(first)))];
}

export function serializeMoney(value: MoneyInput | null | undefined): string | null {
  return value == null ? null : money(value);
}

export function formatBdt(value: MoneyInput, options?: { compact?: boolean; signDisplay?: "auto" | "always" | "never" }): string {
  const amount = decimal(value).toNumber();
  return new Intl.NumberFormat("en-BD", {
    style: "currency",
    currency: "BDT",
    currencyDisplay: "narrowSymbol",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
    notation: options?.compact ? "compact" : "standard",
    signDisplay: options?.signDisplay ?? "auto",
  }).format(amount);
}
