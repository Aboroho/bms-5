import { describe, expect, it } from "vitest";
import {
  assertReceiptWithinPending,
  derivePurchaseStatus,
  pendingPurchaseQuantity,
  validatePurchaseQuantities,
} from "@/modules/purchasing/domain/policies/purchase-quantity.policy";

describe("purchase quantity policy", () => {
  it("preserves ordered = received + pending + lost", () => {
    expect(pendingPurchaseQuantity({ ordered: 12, received: 5, lost: 2 })).toBe(5);
    expect(derivePurchaseStatus({ ordered: 12, received: 5, lost: 2 })).toBe("PARTIALLY_RECEIVED");
    expect(() => validatePurchaseQuantities({ ordered: 5, received: 4, lost: 2 })).toThrow(
      /received \+ pending \+ lost/i,
    );
  });

  it("keeps a fully received purchase open until explicit completion", () => {
    const fullyReceived = { ordered: 5, received: 5, lost: 0 };
    expect(pendingPurchaseQuantity(fullyReceived)).toBe(0);
    expect(derivePurchaseStatus(fullyReceived)).toBe("PARTIALLY_RECEIVED");
    expect(derivePurchaseStatus(fullyReceived, "COMPLETE")).toBe("COMPLETE");
  });

  it("does not fold extra receipts into ordered quantities", () => {
    expect(pendingPurchaseQuantity({ ordered: 5, received: 2, lost: 0, extraReceived: 3 })).toBe(3);
  });

  it("rejects receipt quantities above current pending", () => {
    expect(() => assertReceiptWithinPending({ ordered: 6, received: 3, lost: 1 }, 3)).toThrow(
      /pending/i,
    );
  });
});
