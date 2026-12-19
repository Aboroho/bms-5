export interface PayoutRow { provider: string; consignmentId: string; collectedAmount: string | null; codCharge: string | null; deliveryCharge: string | null; otherDeductions: string | null }
export interface LocalConsignment { provider: string; consignmentId: string; orderId: string }
export function matchPayoutRows(rows: readonly PayoutRow[], consignments: readonly LocalConsignment[]): { matched: Array<{ row: PayoutRow; consignment: LocalConsignment }>; unmatched: PayoutRow[] } {
  const byExactKey = new Map(consignments.map((consignment) => [`${consignment.provider}\u0000${consignment.consignmentId}`, consignment]));
  const matched: Array<{ row: PayoutRow; consignment: LocalConsignment }> = [];
  const unmatched: PayoutRow[] = [];
  for (const row of rows) {
    const consignment = byExactKey.get(`${row.provider}\u0000${row.consignmentId}`);
    if (consignment) matched.push({ row, consignment });
    else unmatched.push(row);
  }
  return { matched, unmatched };
}
