import { describe, expect, it } from "vitest";
import { calculateRegularOrderProfit } from "@/modules/financials/domain/policies/order-profit.policy";
import { calculateExchangeOrderProfit } from "@/modules/financials/domain/policies/exchange-profit.policy";

describe("operational profit policy", () => {
  it("uses historical cost only for qualifying realized line statuses", () => {
    const result = calculateRegularOrderProfit({
      lines: [
        { quantity: 2, status: "DELIVERED", historicalUnitCost: "100.00" },
        { quantity: 1, status: "DISPATCHED", historicalUnitCost: "100.00" },
        { quantity: 1, status: "EXCHANGE_PROCESSING", historicalUnitCost: "80.00" },
      ],
      preCollected: "50.00",
      inStoreCollected: "0.00",
      courierCollected: "500.00",
      codCharge: "12.00",
      courierDeliveryCharge: "20.00",
      courierOtherDeductions: "5.00",
      courierApplicable: true,
      courierFinancialComplete: true,
    });
    expect(result.complete).toBe(true);
    expect(result.totalCollected).toBe("550.00");
    expect(result.qualifyingCost).toBe("280.00");
    expect(result.amount).toBe("233.00");
  });

  it("does not claim a final profit when consignment costs are missing", () => {
    const result = calculateRegularOrderProfit({
      lines: [{ quantity: 1, status: "DELIVERED", historicalUnitCost: "10.00" }],
      preCollected: "0",
      inStoreCollected: "0",
      courierCollected: null,
      codCharge: null,
      courierDeliveryCharge: null,
      courierOtherDeductions: null,
      courierApplicable: true,
      courierFinancialComplete: false,
    });
    expect(result.amount).toBeNull();
    expect(result.complete).toBe(false);
    expect(result.missingFields).toContain("per-consignment courier breakdown");
  });

  it("adds linked original exchange cost once, not replacement line cost", () => {
    const input = {
      lines: [{ quantity: 1, status: "DELIVERED" as const, historicalUnitCost: "70.00" }],
      preCollected: "0",
      inStoreCollected: "0",
      courierCollected: "200.00",
      codCharge: "5.00",
      courierDeliveryCharge: "10.00",
      courierOtherDeductions: "0.00",
      courierApplicable: true,
      courierFinancialComplete: true,
    };
    const result = calculateExchangeOrderProfit(input, [
      { linkId: "x-1", quantity: 1, historicalOriginalUnitCost: "50.00" },
    ]);
    expect(result.linkedOriginalItemCost).toBe("50.00");
    expect(result.amount).toBe("165.00");
    expect(() =>
      calculateExchangeOrderProfit(input, [
        { linkId: "x-1", quantity: 1, historicalOriginalUnitCost: "50.00" },
        { linkId: "x-1", quantity: 1, historicalOriginalUnitCost: "50.00" },
      ]),
    ).toThrow(/more than once/i);
  });
});
