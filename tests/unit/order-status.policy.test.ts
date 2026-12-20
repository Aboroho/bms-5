import { describe, expect, it } from "vitest";
import { deriveOrderStatus } from "@/modules/orders/domain/policies/order-status-derivation.policy";
import { isOrderTransitionAllowed } from "@/modules/orders/domain/policies/order-status.policy";

describe("order status policies", () => {
  it("derives partial states by quantity, not row count", () => {
    expect(
      deriveOrderStatus([
        { status: "DELIVERED", quantity: 5 },
        { status: "RETURN_PROCESSING", quantity: 1 },
      ]),
    ).toBe("PD_PROCESSING");
    expect(
      deriveOrderStatus([
        { status: "DELIVERED", quantity: 3 },
        { status: "RETURNED", quantity: 2 },
      ]),
    ).toBe("PARTIALLY_DELIVERED");
    expect(
      deriveOrderStatus([
        { status: "DELIVERED", quantity: 4 },
        { status: "EXCHANGED", quantity: 1 },
      ]),
    ).toBe("PARTIALLY_EXCHANGED");
  });

  it("uses specific processing and mixed rules before general rules", () => {
    expect(
      deriveOrderStatus([
        { status: "DELIVERED", quantity: 2 },
        { status: "EXCHANGE_PROCESSING", quantity: 1 },
      ]),
    ).toBe("PX_PROCESSING");
    expect(
      deriveOrderStatus([
        { status: "DELIVERED", quantity: 2 },
        { status: "LOST", quantity: 1 },
      ]),
    ).toBe("MIXED");
    expect(
      deriveOrderStatus([
        { status: "CONFIRMED", quantity: 5 },
        { status: "PENDING", quantity: 1 },
      ]),
    ).toBe("PENDING");
  });

  it("allows ordinary cancellation after booking but protects Packaged orders", () => {
    expect(
      isOrderTransitionAllowed("READY_TO_DISPATCH", "CANCELLED", {
        source: "MANUAL",
        courierBooked: true,
      }),
    ).toBe(true);
    expect(
      isOrderTransitionAllowed("READY_TO_DISPATCH", "CANCELLED", {
        source: "COURIER_BOOKING",
        courierBooked: true,
      }),
    ).toBe(false);
    expect(isOrderTransitionAllowed("PACKAGED", "CANCELLED", { source: "MANUAL" })).toBe(false);
    expect(
      isOrderTransitionAllowed("PACKAGED", "CANCELLED", {
        source: "ROLLBACK",
        rollbackComplete: true,
      }),
    ).toBe(true);
  });

  it("keeps Packaged system-owned and dispatch physical-handoff only", () => {
    expect(isOrderTransitionAllowed("READY_TO_DISPATCH", "PACKAGED", { source: "MANUAL" })).toBe(
      false,
    );
    expect(
      isOrderTransitionAllowed("READY_TO_DISPATCH", "PACKAGED", { source: "READY_PARCEL" }),
    ).toBe(true);
    expect(
      isOrderTransitionAllowed("READY_TO_DISPATCH", "DISPATCHED", {
        source: "MANUAL",
        courierBooked: true,
      }),
    ).toBe(false);
    expect(
      isOrderTransitionAllowed("READY_TO_DISPATCH", "DISPATCHED", {
        source: "PHYSICAL_HANDOFF",
        courierBooked: true,
      }),
    ).toBe(true);
  });
});
