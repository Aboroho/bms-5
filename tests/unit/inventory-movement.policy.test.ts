import { describe, expect, it } from "vitest";
import {
  balanceKey,
  simulateInventoryMovements,
  validateMovement,
  type InventoryMovementInput,
} from "@/modules/inventory/domain/policies/inventory-movement.policy";

function movement(overrides: Partial<InventoryMovementInput> = {}): InventoryMovementInput {
  return {
    stockItemId: "sku-1",
    sourceBucket: "AVAILABLE",
    destinationBucket: "BOOKED",
    sourceStoreId: "store-1",
    destinationStoreId: "store-1",
    quantity: 2,
    type: "ORDER_RESERVE",
    origin: "ORDER",
    referenceId: "line-1",
    orderLineId: "line-1",
    operationId: "op-1",
    idempotencyKey: "line-1-reserve",
    ...overrides,
  };
}

describe("inventory movement policy", () => {
  it("requires a store for every counted bucket and no store for NULL", () => {
    expect(() => validateMovement(movement({ sourceStoreId: null }))).toThrow(
      /source counted bucket/i,
    );
    expect(() =>
      validateMovement(
        movement({
          sourceBucket: null,
          sourceStoreId: "store-1",
          type: "PURCHASE_EXTRA_RECEIPT",
          origin: "PURCHASE",
          orderLineId: null,
          purchaseLineId: "purchase-line",
          destinationBucket: "AVAILABLE",
        }),
      ),
    ).toThrow(/balancing side/i);
  });

  it("requires positive whole units and the exact typed line", () => {
    expect(() => validateMovement(movement({ quantity: 0 }))).toThrow(/positive whole/i);
    expect(() =>
      validateMovement(movement({ orderLineId: null, purchaseLineId: "purchase-line" })),
    ).toThrow(/OrderLine/i);
  });

  it("allows direct inter-store Available transfers only", () => {
    expect(() =>
      validateMovement(
        movement({
          type: "TRANSFER",
          origin: "TRANSFER",
          sourceBucket: "AVAILABLE",
          destinationBucket: "AVAILABLE",
          sourceStoreId: "store-1",
          destinationStoreId: "store-2",
          transferLineId: "transfer-line",
          orderLineId: null,
          referenceId: "transfer-line",
        }),
      ),
    ).not.toThrow();
    expect(() =>
      validateMovement(movement({ sourceStoreId: "store-1", destinationStoreId: "store-2" })),
    ).toThrow(/cross-store/i);
  });

  it("simulates declared order and rejects any real bucket going negative", () => {
    const result = simulateInventoryMovements(
      [{ stockItemId: "sku-1", storeId: "store-1", bucket: "AVAILABLE", quantity: 4 }],
      [
        movement({ quantity: 3 }),
        movement({ quantity: 1, orderLineId: "line-2", referenceId: "line-2" }),
      ],
    );
    expect(result.balances.get(balanceKey("sku-1", "store-1", "AVAILABLE"))).toBe(0);
    expect(result.balances.get(balanceKey("sku-1", "store-1", "BOOKED"))).toBe(4);
    expect(() =>
      simulateInventoryMovements(
        [{ stockItemId: "sku-1", storeId: "store-1", bucket: "AVAILABLE", quantity: 1 }],
        [movement({ quantity: 2 })],
      ),
    ).toThrow(/insufficient/i);
  });

  it("rejects movement pairs not owned by the movement type", () => {
    expect(() =>
      validateMovement(
        movement({
          type: "ORDER_DISPATCH",
          sourceBucket: "AVAILABLE",
          destinationBucket: "OUTGOING_TRANSIT",
        }),
      ),
    ).toThrow(/bucket pair/i);
  });
});
