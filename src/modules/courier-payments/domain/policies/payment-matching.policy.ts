export interface PayoutRow {
  provider: string;
  consignmentId: string;
  collectedAmount: string | null;
  codCharge: string | null;
  deliveryCharge: string | null;
  otherDeductions: string | null;
}

export interface LocalConsignment {
  provider: string;
  consignmentId: string;
  orderId: string;
}

export interface ActivePayoutAssociation extends LocalConsignment {
  paymentId: string;
}

export interface MatchPayoutRowsOptions {
  existingActiveAssociations?: readonly ActivePayoutAssociation[];
  currentPaymentId?: string;
}

export interface PayoutMatchResult {
  matched: Array<{ row: PayoutRow; consignment: LocalConsignment }>;
  unmatched: PayoutRow[];
}

function exactKey(provider: string, consignmentId: string): string {
  return JSON.stringify([provider, consignmentId]);
}

export function matchPayoutRows(
  rows: readonly PayoutRow[],
  consignments: readonly LocalConsignment[],
  options: MatchPayoutRowsOptions = {},
): PayoutMatchResult {
  const byExactKey = new Map<string, LocalConsignment>();
  for (const consignment of consignments) {
    const key = exactKey(consignment.provider, consignment.consignmentId);
    if (byExactKey.has(key)) {
      throw new RangeError(
        `Duplicate local provider/consignment identifier: ${consignment.provider} / ${consignment.consignmentId}.`,
      );
    }
    byExactKey.set(key, consignment);
  }

  const seenProviderRows = new Set<string>();
  for (const row of rows) {
    const key = exactKey(row.provider, row.consignmentId);
    if (seenProviderRows.has(key)) {
      throw new RangeError(
        `Duplicate provider payout row: ${row.provider} / ${row.consignmentId}.`,
      );
    }
    seenProviderRows.add(key);
  }

  const activeByConsignment = new Map<string, ActivePayoutAssociation>();
  const activeByOrder = new Map<string, ActivePayoutAssociation>();
  for (const association of options.existingActiveAssociations ?? []) {
    if (association.paymentId === options.currentPaymentId) continue;
    const key = exactKey(association.provider, association.consignmentId);
    if (activeByConsignment.has(key)) {
      throw new RangeError(
        `Ambiguous active payout associations exist for ${association.provider} / ${association.consignmentId}.`,
      );
    }
    if (activeByOrder.has(association.orderId)) {
      throw new RangeError(
        `Order ${association.orderId} is already associated with multiple active payouts.`,
      );
    }
    activeByConsignment.set(key, association);
    activeByOrder.set(association.orderId, association);
  }

  const matched: PayoutMatchResult["matched"] = [];
  const unmatched: PayoutRow[] = [];
  const matchedOrderIds = new Set<string>();
  for (const row of rows) {
    const key = exactKey(row.provider, row.consignmentId);
    const consignment = byExactKey.get(key);
    if (!consignment) {
      unmatched.push(row);
      continue;
    }
    if (activeByConsignment.has(key)) {
      throw new RangeError(
        `Consignment ${row.provider} / ${row.consignmentId} already belongs to an active payout batch.`,
      );
    }
    if (activeByOrder.has(consignment.orderId) || matchedOrderIds.has(consignment.orderId)) {
      throw new RangeError(`Order ${consignment.orderId} would be settled more than once.`);
    }
    matchedOrderIds.add(consignment.orderId);
    matched.push({ row, consignment });
  }

  return { matched, unmatched };
}
