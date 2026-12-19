import { describe, expect, it } from "vitest";
import { pickFromRacks, validateFrozenAllocation, type RackCandidate } from "@/modules/inventory/domain/policies/rack-picking.policy";

const racks: RackCandidate[] = [
  { rackId: "c", rackNumber: "C-02", stockItemId: "SKU", quantity: 5, version: 1, hasPendingWork: false },
  { rackId: "b", rackNumber: "A-10", stockItemId: "SKU", quantity: 2, version: 3, hasPendingWork: false },
  { rackId: "a", rackNumber: "A-02", stockItemId: "SKU", quantity: 2, version: 2, hasPendingWork: false },
  { rackId: "x", rackNumber: "A-01", stockItemId: "SKU", quantity: 9, version: 1, hasPendingWork: true },
];

describe("rack picking policy", () => {
  it("chooses the smallest positive rack first and uses stable tie breakers", () => {
    const allocation = pickFromRacks("SKU", 4, racks);
    expect(allocation.map((item) => [item.rackNumber, item.quantity])).toEqual([["A-02", 2], ["A-10", 2]]);
  });
  it("does not silently return an underfilled pick", () => expect(() => pickFromRacks("SKU", 20, racks)).toThrow(/short/i));
  it("checks the frozen rack version and quantity", () => {
    const pick = pickFromRacks("SKU", 1, racks);
    expect(() => validateFrozenAllocation(pick, new Map([["a", 3]]), new Map([["a", 4]]))).toThrow(/changed/i);
  });
});
