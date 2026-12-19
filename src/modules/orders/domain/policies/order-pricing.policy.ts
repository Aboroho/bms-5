import { calculateDiscount, decimal, money, multiplyMoney, type MoneyInput } from "@/shared/domain/money";

export interface PricedOrderLineInput {
  quantity: number;
  unitPrice: MoneyInput;
  lineDiscount?: MoneyInput;
}

export interface OrderPricingInput {
  lines: readonly PricedOrderLineInput[];
  orderDiscount?: { kind: "FIXED" | "PERCENT"; amount: MoneyInput };
  deliveryCharge?: MoneyInput;
  amountAlreadyPaid?: MoneyInput;
}

export interface PricedOrderLine {
  quantity: number;
  unitPrice: string;
  lineGross: string;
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

export function calculateOrderPricing(input: OrderPricingInput): OrderPricingResult {
  if (input.lines.length === 0) throw new RangeError("An order must have at least one line.");
  const lines = input.lines.map((line) => {
    if (!Number.isSafeInteger(line.quantity) || line.quantity <= 0) throw new RangeError("Line quantity must be a positive whole number.");
    if (decimal(line.unitPrice).isNegative()) throw new RangeError("Unit price cannot be negative.");
    const gross = decimal(multiplyMoney(line.unitPrice, line.quantity));
    const discount = decimal(line.lineDiscount ?? 0);
    if (discount.isNegative() || discount.greaterThan(gross)) throw new RangeError("A line discount must be between zero and its line gross.");
    return {
      quantity: line.quantity,
      unitPrice: money(line.unitPrice),
      lineGross: money(gross),
      lineDiscount: money(discount),
      lineTotal: money(gross.minus(discount)),
    };
  });

  const subtotal = lines.reduce((sum, line) => sum.plus(line.lineGross), decimal(0));
  const lineDiscountTotal = lines.reduce((sum, line) => sum.plus(line.lineDiscount), decimal(0));
  const afterLineDiscount = subtotal.minus(lineDiscountTotal);
  const discountRule = input.orderDiscount ?? { kind: "FIXED" as const, amount: 0 };
  const orderDiscount = decimal(calculateDiscount(afterLineDiscount, discountRule));
  if (decimal(discountRule.amount).isNegative() || (discountRule.kind === "FIXED" && decimal(discountRule.amount).greaterThan(afterLineDiscount)) || (discountRule.kind === "PERCENT" && decimal(discountRule.amount).greaterThan(100))) {
    throw new RangeError("Order discount cannot exceed the discounted order subtotal.");
  }
  const deliveryCharge = decimal(input.deliveryCharge ?? 0);
  const amountAlreadyPaid = decimal(input.amountAlreadyPaid ?? 0);
  if (deliveryCharge.isNegative() || amountAlreadyPaid.isNegative()) throw new RangeError("Charges and collections cannot be negative.");
  const customerCollectable = afterLineDiscount.minus(orderDiscount).plus(deliveryCharge);
  if (amountAlreadyPaid.greaterThan(customerCollectable)) throw new RangeError("Collected amount cannot exceed the customer collectable amount.");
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
