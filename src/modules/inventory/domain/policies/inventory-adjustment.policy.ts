import type { InventoryBucket } from "./inventory-movement.policy";
import type { PermissionKey } from "@/modules/identity-access/domain/policies/permission-catalog.policy";

const workflowOwned = new Set<InventoryBucket>(["BOOKED", "OUTGOING_TRANSIT", "COMPLETE", "IN_AIR", "LOST_IN_AIR"]);
export function validateAdjustment(input: { sourceBucket: InventoryBucket | null; destinationBucket: InventoryBucket | null; reason: string; note: string; creatorId: string; approverId: string; permissions: ReadonlySet<PermissionKey> }): void {
  if (!input.reason || !input.note.trim()) throw new RangeError("An adjustment reason and explanation are required.");
  if (input.creatorId === input.approverId && !input.permissions.has("inventory.override")) throw new Error("A staff member cannot approve their own adjustment.");
  if ((input.sourceBucket && workflowOwned.has(input.sourceBucket)) || (input.destinationBucket && workflowOwned.has(input.destinationBucket))) {
    if (input.reason !== "OTHER" || !input.permissions.has("inventory.override")) throw new Error("Workflow-owned buckets require an administrator inventory override and explanation.");
  }
}
