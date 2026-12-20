export interface RackCandidate {
  rackId: string;
  rackNumber: string;
  stockItemId: string;
  quantity: number;
  version: number;
  hasPendingWork: boolean;
}
export interface RackAllocation {
  rackId: string;
  rackNumber: string;
  stockItemId: string;
  quantity: number;
  expectedVersion: number;
}

export function rackStockKey(rackId: string, stockItemId: string): string {
  return JSON.stringify([rackId, stockItemId]);
}

export function pickFromRacks(
  stockItemId: string,
  requestedQuantity: number,
  candidates: readonly RackCandidate[],
): RackAllocation[] {
  if (!Number.isSafeInteger(requestedQuantity) || requestedQuantity <= 0)
    throw new RangeError("Pick quantity must be a positive whole number.");
  const sorted = candidates
    .filter(
      (candidate) =>
        candidate.stockItemId === stockItemId &&
        candidate.quantity > 0 &&
        !candidate.hasPendingWork,
    )
    .sort(
      (a, b) =>
        a.quantity - b.quantity ||
        a.rackNumber.localeCompare(b.rackNumber, undefined, { numeric: true }) ||
        a.rackId.localeCompare(b.rackId),
    );
  const allocations: RackAllocation[] = [];
  let remaining = requestedQuantity;
  for (const rack of sorted) {
    if (remaining === 0) break;
    const quantity = Math.min(rack.quantity, remaining);
    allocations.push({
      rackId: rack.rackId,
      rackNumber: rack.rackNumber,
      stockItemId,
      quantity,
      expectedVersion: rack.version,
    });
    remaining -= quantity;
  }
  if (remaining > 0)
    throw new RangeError(`Rack stock is short by ${remaining} unit${remaining === 1 ? "" : "s"}.`);
  return allocations;
}

export function validateFrozenAllocation(
  allocations: readonly RackAllocation[],
  currentRackVersions: ReadonlyMap<string, number>,
  currentRackQuantities: ReadonlyMap<string, number>,
): void {
  for (const allocation of allocations) {
    const key = rackStockKey(allocation.rackId, allocation.stockItemId);
    if (currentRackVersions.get(key) !== allocation.expectedVersion)
      throw new Error(`Rack ${allocation.rackNumber} changed after the pick was frozen.`);
    if ((currentRackQuantities.get(key) ?? 0) < allocation.quantity)
      throw new Error(`Rack ${allocation.rackNumber} no longer has enough stock.`);
  }
}
