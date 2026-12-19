import { describe, expect, it } from "vitest";
import {
  matchPayoutRows,
  type LocalConsignment,
  type PayoutRow,
} from "@/modules/courier-payments/domain/policies/payment-matching.policy";

function payoutRow(overrides: Partial<PayoutRow> = {}): PayoutRow {
  return {
    provider: "STEADFAST",
    consignmentId: "SFD-123",
    collectedAmount: "1250.00",
    codCharge: "0.00",
    deliveryCharge: "80.00",
    otherDeductions: "0.00",
    ...overrides,
  };
}

function consignment(overrides: Partial<LocalConsignment> = {}): LocalConsignment {
  return {
    provider: "STEADFAST",
    consignmentId: "SFD-123",
    orderId: "order-1",
    ...overrides,
  };
}

describe("courier payout matching", () => {
  it("matches only exact provider and consignment identifiers", () => {
    const result = matchPayoutRows(
      [payoutRow(), payoutRow({ provider: "OTHER", consignmentId: "SFD-999" })],
      [consignment()],
    );

    expect(result.matched).toEqual([{ row: payoutRow(), consignment: consignment() }]);
    expect(result.unmatched).toEqual([payoutRow({ provider: "OTHER", consignmentId: "SFD-999" })]);
  });

  it("does not normalize provider or consignment identifiers during matching", () => {
    const result = matchPayoutRows(
      [payoutRow({ provider: "steadfast", consignmentId: " SFD-123 " })],
      [consignment()],
    );
    expect(result.matched).toEqual([]);
    expect(result.unmatched).toHaveLength(1);
  });

  it("rejects duplicate local identifiers before matching", () => {
    expect(() =>
      matchPayoutRows([payoutRow()], [consignment(), consignment({ orderId: "order-2" })]),
    ).toThrow(/duplicate local/i);
  });

  it("rejects duplicate provider payout rows", () => {
    expect(() => matchPayoutRows([payoutRow(), payoutRow()], [consignment()])).toThrow(
      /duplicate provider payout row/i,
    );
  });

  it("rejects already-associated consignments and already-settled orders", () => {
    expect(() =>
      matchPayoutRows([payoutRow()], [consignment()], {
        existingActiveAssociations: [{ ...consignment(), paymentId: "payment-1" }],
      }),
    ).toThrow(/active payout batch/i);

    expect(() =>
      matchPayoutRows([payoutRow()], [consignment()], {
        existingActiveAssociations: [
          { ...consignment({ consignmentId: "SFD-OLD" }), paymentId: "payment-1" },
        ],
      }),
    ).toThrow(/settled more than once/i);
  });

  it("rejects multiple consignment rows that would settle the same order", () => {
    expect(() =>
      matchPayoutRows(
        [payoutRow(), payoutRow({ consignmentId: "SFD-456" })],
        [consignment(), consignment({ consignmentId: "SFD-456" })],
      ),
    ).toThrow(/settled more than once/i);
  });

  it("allows an idempotent rematch of the same current payout", () => {
    const existing = { ...consignment(), paymentId: "payment-1" };
    expect(
      matchPayoutRows([payoutRow()], [consignment()], {
        existingActiveAssociations: [existing],
        currentPaymentId: "payment-1",
      }).matched,
    ).toHaveLength(1);
  });
});
