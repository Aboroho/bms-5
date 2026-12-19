import { describe, expect, it } from "vitest";
import { calculateOrderPricing } from "@/modules/orders/domain/policies/order-pricing.policy";

describe("order pricing policy", () => {
  it("keeps line discounts and the order discount separate", () => {
    const result = calculateOrderPricing({
      lines: [{ quantity: 2, unitPrice: "1000.00", lineDiscount: "100.00" }],
      orderDiscount: { kind: "FIXED", amount: "50.00" },
      deliveryCharge: "80.00",
      amountAlreadyPaid: "200.00",
    });
    expect(result.subtotal).toBe("2000.00");
    expect(result.lineDiscountTotal).toBe("100.00");
    expect(result.orderDiscount).toBe("50.00");
    expect(result.customerCollectable).toBe("1930.00");
    expect(result.payableAfterAdvance).toBe("1730.00");
  });

  it("calculates percentage line and order discounts with half-up rounding", () => {
    const result = calculateOrderPricing({
      lines: [
        {
          quantity: 1,
          unitPrice: "99.99",
          lineDiscount: { kind: "PERCENT", amount: "12.5" },
        },
      ],
      orderDiscount: { kind: "PERCENT", amount: "12.5" },
    });
    expect(result.lines[0]).toMatchObject({
      lineDiscountKind: "PERCENT",
      lineDiscountInput: "12.50",
      lineDiscount: "12.50",
      lineTotal: "87.49",
    });
    expect(result.lineDiscountTotal).toBe("12.50");
    expect(result.orderDiscount).toBe("10.94");
    expect(result.customerCollectable).toBe("76.55");
  });

  it("rejects discounts above their applicable amount", () => {
    expect(() =>
      calculateOrderPricing({
        lines: [{ quantity: 1, unitPrice: "10" }],
        orderDiscount: { kind: "FIXED", amount: "10.01" },
      }),
    ).toThrow(/discount/i);
    expect(() =>
      calculateOrderPricing({
        lines: [{ quantity: 1, unitPrice: "10" }],
        orderDiscount: { kind: "PERCENT", amount: "100.01" },
      }),
    ).toThrow(/discount/i);
    expect(() =>
      calculateOrderPricing({ lines: [{ quantity: 1, unitPrice: "10", lineDiscount: "10.01" }] }),
    ).toThrow(/line discount/i);
  });

  it("does not accept over-collection", () => {
    expect(() =>
      calculateOrderPricing({
        lines: [{ quantity: 1, unitPrice: "100" }],
        amountAlreadyPaid: "100.01",
      }),
    ).toThrow(/collected amount/i);
  });
});
