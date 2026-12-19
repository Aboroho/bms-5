export function validateTransfer(input: { sourceStoreId: string; destinationStoreId: string; sourceActive: boolean; destinationActive: boolean; accessibleStoreIds: ReadonlySet<string>; lines: readonly { stockItemId: string; quantity: number; available: number }[] }): void {
  if (!input.sourceActive || !input.destinationActive) throw new Error("Both transfer stores must be active.");
  if (!input.sourceStoreId || !input.destinationStoreId || input.sourceStoreId === input.destinationStoreId) throw new RangeError("Choose two different stores for the transfer.");
  if (!input.accessibleStoreIds.has(input.sourceStoreId) || !input.accessibleStoreIds.has(input.destinationStoreId)) throw new Error("Transfer access to both stores is required.");
  if (input.lines.length === 0) throw new RangeError("A transfer needs at least one item.");
  const seen = new Set<string>();
  for (const line of input.lines) {
    if (seen.has(line.stockItemId)) throw new RangeError("A stock item can only appear once in a transfer.");
    seen.add(line.stockItemId);
    if (!Number.isSafeInteger(line.quantity) || line.quantity <= 0) throw new RangeError("Transfer quantity must be a positive whole number.");
    if (line.quantity > line.available) throw new RangeError(`Insufficient Available stock for ${line.stockItemId}.`);
  }
}
