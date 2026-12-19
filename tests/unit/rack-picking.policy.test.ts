import { describe, expect, it } from "vitest";
import {
  pickFromRacks,
  rackStockKey,
  validateFrozenAllocation,
  type RackCandidate,
} from "@/modules/inventory/domain/policies/rack-picking.policy";

const racks: RackCandidate[] = [
  {
    rackId: "c",
    rackNumber: "C-02",
    stockItemId: "SKU",
    quantity: 5,
    version: 1,
    hasPendingWork: false,
  },
  {
    rackId: "b",
    rackNumber: "A-10",
    stockItemId: "SKU",
    quantity: 2,
    version: 3,
    hasPendingWork: false,
  },
  {
    rackId: "a",
    rackNumber: "A-02",
    stockItemId: "SKU",
    quantity: 2,
    version: 2,
    hasPendingWork: false,
  },
  {
    rackId: "x",
    rackNumber: "A-01",
    stockItemId: "SKU",
    quantity: 9,
    version: 1,
    hasPendingWork: true,
  },
];

describe("rack picking policy", () => {
  it("chooses the smallest positive rack first and uses stable tie breakers", () => {
    const allocation = pickFromRacks("SKU", 4, racks);
    expect(allocation.map((item) => [item.rackNumber, item.quantity])).toEqual([
      ["A-02", 2],
      ["A-10", 2],
    ]);
  });
  it("does not silently return an underfilled pick", () =>
    expect(() => pickFromRacks("SKU", 20, racks)).toThrow(/short/i));
  it("checks the frozen rack version and quantity", () => {
    const pick = pickFromRacks("SKU", 1, racks);
    expect(() =>
      validateFrozenAllocation(
        pick,
        new Map([[rackStockKey("a", "SKU"), 3]]),
        new Map([[rackStockKey("a", "SKU"), 4]]),
      ),
    ).toThrow(/changed/i);
  });

  it("validates composite rack and StockItem state when racks hold multiple SKUs", () => {
    const sharedRack: RackCandidate[] = [
      {
        rackId: "shared",
        rackNumber: "R-01",
        stockItemId: "SKU-A",
        quantity: 1,
        version: 2,
        hasPendingWork: false,
      },
      {
        rackId: "shared",
        rackNumber: "R-01",
        stockItemId: "SKU-B",
        quantity: 100,
        version: 9,
        hasPendingWork: false,
      },
    ];
    const frozen = pickFromRacks("SKU-A", 1, sharedRack);
    const skuA = rackStockKey("shared", "SKU-A");
    const skuB = rackStockKey("shared", "SKU-B");

    expect(() =>
      validateFrozenAllocation(
        frozen,
        new Map([
          [skuA, 2],
          [skuB, 9],
        ]),
        new Map([
          [skuA, 1],
          [skuB, 100],
        ]),
      ),
    ).not.toThrow();
    expect(() =>
      validateFrozenAllocation(
        frozen,
        new Map([
          [skuA, 2],
          [skuB, 9],
        ]),
        new Map([
          [skuA, 0],
          [skuB, 100],
        ]),
      ),
    ).toThrow(/enough stock/i);
    expect(() =>
      validateFrozenAllocation(
        frozen,
        new Map([
          [skuA, 3],
          [skuB, 2],
        ]),
        new Map([
          [skuA, 1],
          [skuB, 100],
        ]),
      ),
    ).toThrow(/changed/i);
  });
});
