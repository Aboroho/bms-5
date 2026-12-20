import { describe, expect, it } from "vitest";
import { importCourierPaymentInputSchema } from "@/modules/courier-payments/application/import-courier-payment";

describe("courier payout import validation", () => {
  it("preserves exact consignment IDs and requires the complete fee breakdown", () => {
    expect(
      importCourierPaymentInputSchema.parse({
        courierAccountId: "courier-1",
        providerPaymentId: "payment-1",
        rows: [
          {
            consignmentId: "SFD-001",
            collectedAmount: "100",
            codCharge: "0",
            deliveryCharge: "0",
            otherDeductions: "0",
          },
        ],
      }),
    ).toMatchObject({
      rows: [
        {
          consignmentId: "SFD-001",
          collectedAmount: "100",
          codCharge: "0",
          deliveryCharge: "0",
          otherDeductions: "0",
        },
      ],
    });
  });

  it("rejects whitespace-altered identifiers, incomplete fees and negative amounts", () => {
    const base = {
      courierAccountId: "courier-1",
      providerPaymentId: "payment-1",
      rows: [
        {
          consignmentId: "SFD-001",
          collectedAmount: "100",
          codCharge: "0",
          deliveryCharge: "0",
          otherDeductions: "0",
        },
      ],
    };
    expect(
      importCourierPaymentInputSchema.safeParse({
        ...base,
        rows: [{ ...base.rows[0]!, consignmentId: " SFD-001" }],
      }).success,
    ).toBe(false);
    expect(
      importCourierPaymentInputSchema.safeParse({
        ...base,
        rows: [{ ...base.rows[0]!, otherDeductions: undefined }],
      }).success,
    ).toBe(false);
    expect(
      importCourierPaymentInputSchema.safeParse({
        ...base,
        rows: [{ ...base.rows[0]!, collectedAmount: "-1" }],
      }).success,
    ).toBe(false);
  });
});
