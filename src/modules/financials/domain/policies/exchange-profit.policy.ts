import { decimal, money } from "@/shared/domain/money";
import type { ProfitInputs, ProfitResult } from "./order-profit.policy";
import { calculateRegularOrderProfit } from "./order-profit.policy";

export interface LinkedExchangeCost { quantity: number; historicalOriginalUnitCost: string | null; linkId: string }

/** Replacement-order cost is deducted; linked original item cost is added once per exchange-link quantity. */
export function calculateExchangeOrderProfit(input: ProfitInputs, links: readonly LinkedExchangeCost[]): ProfitResult & { linkedOriginalItemCost: string } {
  const base = calculateRegularOrderProfit(input);
  const seen = new Set<string>();
  let linkedCost = decimal(0);
  const missing = [...base.missingFields];
  for (const link of links) {
    if (seen.has(link.linkId)) throw new RangeError("Exchange link cost must not be counted more than once.");
    seen.add(link.linkId);
    if (!Number.isSafeInteger(link.quantity) || link.quantity <= 0) throw new RangeError("Exchange quantity must be positive whole units.");
    if (link.historicalOriginalUnitCost === null) missing.push("linked original item cost");
    else linkedCost = linkedCost.plus(decimal(link.historicalOriginalUnitCost).times(link.quantity));
  }
  const complete = missing.length === 0;
  return {
    ...base,
    amount: complete && base.amount !== null ? money(decimal(base.amount).plus(linkedCost)) : null,
    complete,
    missingFields: [...new Set(missing)],
    linkedOriginalItemCost: money(linkedCost),
  };
}
