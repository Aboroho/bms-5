import { decimal, money, type MoneyInput } from "@/shared/domain/money";
import type { InternalOrderStatus } from "@/modules/orders/domain/policies/order-status.policy";

export interface ProfitLine {
  quantity: number;
  status: InternalOrderStatus;
  historicalUnitCost: MoneyInput | null;
}
export interface ProfitInputs {
  lines: readonly ProfitLine[];
  preCollected: MoneyInput;
  inStoreCollected: MoneyInput;
  courierCollected: MoneyInput | null;
  codCharge: MoneyInput | null;
  courierDeliveryCharge: MoneyInput | null;
  courierOtherDeductions: MoneyInput | null;
  courierApplicable: boolean;
  courierFinancialComplete: boolean;
}
export interface ProfitResult {
  amount: string | null;
  complete: boolean;
  missingFields: string[];
  totalCollected: string;
  qualifyingCost: string;
}

const COST_STATUSES = new Set<InternalOrderStatus>([
  "DELIVERED",
  "EXCHANGED",
  "EXCHANGE_PROCESSING",
]);

export function calculateRegularOrderProfit(input: ProfitInputs): ProfitResult {
  const missingFields: string[] = [];
  const totalCollected = decimal(input.preCollected)
    .plus(input.inStoreCollected)
    .plus(input.courierCollected ?? 0);
  let qualifyingCost = decimal(0);
  for (const line of input.lines) {
    if (!Number.isSafeInteger(line.quantity) || line.quantity <= 0)
      throw new RangeError("Profit line quantities must be positive whole units.");
    if (COST_STATUSES.has(line.status)) {
      if (line.historicalUnitCost === null) missingFields.push("historical item cost");
      else
        qualifyingCost = qualifyingCost.plus(decimal(line.historicalUnitCost).times(line.quantity));
    }
  }
  if (input.courierApplicable) {
    if (input.courierCollected === null) missingFields.push("courier collection");
    if (input.codCharge === null) missingFields.push("COD charge");
    if (input.courierDeliveryCharge === null) missingFields.push("courier delivery charge");
    if (input.courierOtherDeductions === null) missingFields.push("other courier deductions");
    if (
      !input.courierFinancialComplete &&
      !missingFields.includes("per-consignment courier breakdown")
    )
      missingFields.push("per-consignment courier breakdown");
  }
  const complete = missingFields.length === 0;
  if (!complete)
    return {
      amount: null,
      complete,
      missingFields,
      totalCollected: money(totalCollected),
      qualifyingCost: money(qualifyingCost),
    };
  const deductions = input.courierApplicable
    ? decimal(input.codCharge!)
        .plus(input.courierDeliveryCharge!)
        .plus(input.courierOtherDeductions!)
    : decimal(0);
  return {
    amount: money(totalCollected.minus(deductions).minus(qualifyingCost)),
    complete,
    missingFields,
    totalCollected: money(totalCollected),
    qualifyingCost: money(qualifyingCost),
  };
}
