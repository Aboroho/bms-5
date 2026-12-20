export type ReadyParcelDecision = "UNPROCESSED" | "PACKAGED" | "SKIPPED";
export type ReadyParcelStatus = "ACTIVE" | "PAUSED" | "COMPLETED" | "DISCARDED";

export interface ReadyParcelEntry {
  orderId: string;
  sequence: number;
  decision: ReadyParcelDecision;
  orderVersion: number;
  frozenAllocations: readonly { rackId: string; rackNumber: string; stockItemId: string; quantity: number; expectedVersion: number }[] | null;
}
