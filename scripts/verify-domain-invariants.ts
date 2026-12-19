import assert from "node:assert/strict";
import { canReserveWholeOrder } from "../src/modules/inventory/domain/policies/inventory-availability.policy";
import {
  rackStockKey,
  validateFrozenAllocation,
} from "../src/modules/inventory/domain/policies/rack-picking.policy";
import { calculateOrderPricing } from "../src/modules/orders/domain/policies/order-pricing.policy";
import { assertOrderTransition } from "../src/modules/orders/domain/policies/order-status.policy";
import { matchPayoutRows } from "../src/modules/courier-payments/domain/policies/payment-matching.policy";
import { derivePurchaseStatus } from "../src/modules/purchasing/domain/policies/purchase-quantity.policy";

assert.equal(
  canReserveWholeOrder([
    { requested: 1, available: 1 },
    { requested: 2, available: 1 },
  ]),
  false,
  "A mixed basket cannot reserve only its available lines.",
);
assert.equal(rackStockKey("rack-1", "sku-1"), JSON.stringify(["rack-1", "sku-1"]));
assert.notEqual(rackStockKey("rack-1", "sku-1"), rackStockKey("rack-1", "sku-2"));
assert.throws(
  () =>
    validateFrozenAllocation(
      [
        {
          rackId: "rack-1",
          rackNumber: "1",
          stockItemId: "sku-1",
          quantity: 1,
          expectedVersion: 2,
        },
      ],
      new Map([[rackStockKey("rack-1", "sku-2"), 2]]),
      new Map([[rackStockKey("rack-1", "sku-2"), 1]]),
    ),
  /changed/i,
);

const completedPurchase = derivePurchaseStatus({ ordered: 3, received: 3, lost: 0 });
assert.equal(
  completedPurchase,
  "PARTIALLY_RECEIVED",
  "A fully received purchase must remain open until explicit completion.",
);
assert.equal(
  derivePurchaseStatus({ ordered: 3, received: 2, lost: 0 }, "COMPLETE"),
  "COMPLETE",
  "Purchase completion must be explicit.",
);

assert.doesNotThrow(() =>
  assertOrderTransition("READY_TO_DISPATCH", "CANCELLED", { source: "MANUAL" }),
);
assert.throws(
  () => assertOrderTransition("PACKAGED", "CANCELLED", { source: "MANUAL" }),
  /not allowed/i,
);

const price = calculateOrderPricing({
  lines: [
    {
      quantity: 1,
      unitPrice: "99.99",
      lineDiscount: { kind: "PERCENT", amount: "12.5" },
    },
  ],
  orderDiscount: { kind: "PERCENT", amount: "12.5" },
});
assert.equal(price.lines[0]?.lineDiscount, "12.50");
assert.equal(price.orderDiscount, "10.94");
assert.equal(price.customerCollectable, "76.55");

const payoutRow = {
  provider: "STEADFAST",
  consignmentId: "SFD-1",
  collectedAmount: "100.00",
  codCharge: "0.00",
  deliveryCharge: "0.00",
  otherDeductions: "0.00",
};
assert.throws(
  () => matchPayoutRows([payoutRow, payoutRow], [{ ...payoutRow, orderId: "order-1" }]),
  /duplicate provider payout row/i,
);
assert.throws(
  () =>
    matchPayoutRows([payoutRow], [{ ...payoutRow, orderId: "order-1" }], {
      existingActiveAssociations: [{ ...payoutRow, orderId: "order-1", paymentId: "payment-1" }],
    }),
  /active payout batch/i,
);

console.log("Critical domain invariants valid.");
