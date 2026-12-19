import {
  calculateDiscount,
  decimal,
  money,
  multiplyMoney,
  type MoneyInput,
} from "@/shared/domain/money";

export type DiscountRule =
  | { kind: "FIXED"; amount: MoneyInput }
  | { kind: "PERCENT"; amount: MoneyInput };
export type DiscountInput = MoneyInput | DiscountRule;

export interface PricedOrderLineInput {
  quantity: number;
  unitPrice: MoneyInput;
  lineDiscount?: DiscountInput;
}

export interface OrderPricingInput {
  lines: readonly PricedOrderLineInput[];
  orderDiscount?: DiscountRule;
  deliveryCharge?: MoneyInput;
  amountAlreadyPaid?: MoneyInput;
}

export interface PricedOrderLine {
  quantity: number;
  unitPrice: string;
  lineGross: string;
  lineDiscountKind: DiscountRule["kind"];
  lineDiscountInput: string;
  lineDiscount: string;
  lineTotal: string;
}

export interface OrderPricingResult {
  lines: PricedOrderLine[];
  subtotal: string;
  lineDiscountTotal: string;
  afterLineDiscount: string;
  orderDiscount: string;
  customerCollectable: string;
  payableAfterAdvance: string;
}

function toDiscountRule(value: DiscountInput | undefined): DiscountRule {
  if (typeof value === "object" && value !== null && "kind" in value && "amount" in value) {
    return value;
  }
  return { kind: "FIXED", amount: value ?? 0 };
}

function assertDiscountWithinBase(
  base: ReturnType<typeof decimal>,
  rule: DiscountRule,
  label: string,
): void {
  const amount = decimal(rule.amount);
  if (
    amount.isNegative() ||
    (rule.kind === "FIXED" && amount.greaterThan(base)) ||
    (rule.kind === "PERCENT" && amount.greaterThan(100))
  ) {
    throw new RangeError(`${label} cannot exceed its discounted order subtotal.`);
  }
}

export function calculateOrderPricing(input: OrderPricingInput): OrderPricingResult {
  if (input.lines.length === 0) throw new RangeError("An order must have at least one line.");
  const lines = input.lines.map((line) => {
    if (!Number.isSafeInteger(line.quantity) || line.quantity <= 0) {
      throw new RangeError("Line quantity must be a positive whole number.");
    }
    if (decimal(line.unitPrice).isNegative())
      throw new RangeError("Unit price cannot be negative.");

    const gross = decimal(multiplyMoney(line.unitPrice, line.quantity));
    const discountRule = toDiscountRule(line.lineDiscount);
    assertDiscountWithinBase(gross, discountRule, "A line discount");
    const discount = decimal(calculateDiscount(gross, discountRule));

    return {
      quantity: line.quantity,
      unitPrice: money(line.unitPrice),
      lineGross: money(gross),
      lineDiscountKind: discountRule.kind,
      lineDiscountInput: money(discountRule.amount),
      lineDiscount: money(discount),
      lineTotal: money(gross.minus(discount)),
    };
  });

  const subtotal = lines.reduce((sum, line) => sum.plus(line.lineGross), decimal(0));
  const lineDiscountTotal = lines.reduce((sum, line) => sum.plus(line.lineDiscount), decimal(0));
  const afterLineDiscount = subtotal.minus(lineDiscountTotal);
  const discountRule = input.orderDiscount ?? { kind: "FIXED", amount: 0 };
  assertDiscountWithinBase(afterLineDiscount, discountRule, "Order discount");
  const orderDiscount = decimal(calculateDiscount(afterLineDiscount, discountRule));
  const deliveryCharge = decimal(input.deliveryCharge ?? 0);
  const amountAlreadyPaid = decimal(input.amountAlreadyPaid ?? 0);
  if (deliveryCharge.isNegative() || amountAlreadyPaid.isNegative()) {
    throw new RangeError("Charges and collections cannot be negative.");
  }
  const customerCollectable = afterLineDiscount.minus(orderDiscount).plus(deliveryCharge);
  if (amountAlreadyPaid.greaterThan(customerCollectable)) {
    throw new RangeError("Collected amount cannot exceed the customer collectable amount.");
  }
  return {
    lines,
    subtotal: money(subtotal),
    lineDiscountTotal: money(lineDiscountTotal),
    afterLineDiscount: money(afterLineDiscount),
    orderDiscount: money(orderDiscount),
    customerCollectable: money(customerCollectable),
    payableAfterAdvance: money(customerCollectable.minus(amountAlreadyPaid)),
  };
}
