export type InventoryBucket =
  | "IN_AIR"
  | "LOST_IN_AIR"
  | "AVAILABLE"
  | "BOOKED"
  | "INCOMING_TRANSIT"
  | "OUTGOING_TRANSIT"
  | "DAMAGED"
  | "COMPLETE"
  | "LOST";
export type MovementOrigin = "ORDER" | "PURCHASE" | "ADJUSTMENT" | "TRANSFER";
export type MovementType =
  | "PURCHASE_ORDER"
  | "PURCHASE_RECEIPT"
  | "PURCHASE_EXTRA_RECEIPT"
  | "PURCHASE_LOST"
  | "PURCHASE_CANCEL"
  | "ORDER_RESERVE"
  | "ORDER_RELEASE"
  | "ORDER_DISPATCH"
  | "ORDER_DELIVER"
  | "ORDER_RETURN_START"
  | "COURIER_RETURN_START"
  | "RETURN_RECEIPT"
  | "COUNTER_SALE"
  | "ADJUSTMENT"
  | "TRANSFER"
  | "REVERSAL"
  | "DAMAGE"
  | "DAMAGE_RECOVERY";

export interface TypedMovementReferences {
  orderLineId?: string | null;
  purchaseLineId?: string | null;
  purchaseReceiptLineId?: string | null;
  adjustmentLineId?: string | null;
  transferLineId?: string | null;
}

export interface InventoryMovementInput extends TypedMovementReferences {
  stockItemId: string;
  sourceBucket: InventoryBucket | null;
  destinationBucket: InventoryBucket | null;
  sourceStoreId: string | null;
  destinationStoreId: string | null;
  quantity: number;
  type: MovementType;
  origin: MovementOrigin;
  referenceId: string;
  operationId: string;
  idempotencyKey: string;
}

const movementPairs: Partial<
  Record<MovementType, readonly [InventoryBucket | null, InventoryBucket | null][]>
> = {
  PURCHASE_ORDER: [[null, "IN_AIR"]],
  PURCHASE_RECEIPT: [["IN_AIR", "AVAILABLE"]],
  PURCHASE_EXTRA_RECEIPT: [[null, "AVAILABLE"]],
  PURCHASE_LOST: [["IN_AIR", "LOST_IN_AIR"]],
  PURCHASE_CANCEL: [
    ["IN_AIR", null],
    ["AVAILABLE", null],
    ["LOST_IN_AIR", null],
  ],
  ORDER_RESERVE: [["AVAILABLE", "BOOKED"]],
  ORDER_RELEASE: [["BOOKED", "AVAILABLE"]],
  ORDER_DISPATCH: [["BOOKED", "OUTGOING_TRANSIT"]],
  ORDER_DELIVER: [["OUTGOING_TRANSIT", "COMPLETE"]],
  ORDER_RETURN_START: [["COMPLETE", "INCOMING_TRANSIT"]],
  COURIER_RETURN_START: [["OUTGOING_TRANSIT", "INCOMING_TRANSIT"]],
  RETURN_RECEIPT: [
    ["INCOMING_TRANSIT", "AVAILABLE"],
    ["INCOMING_TRANSIT", "DAMAGED"],
    ["INCOMING_TRANSIT", "LOST"],
  ],
  COUNTER_SALE: [["AVAILABLE", "COMPLETE"]],
  DAMAGE: [["AVAILABLE", "DAMAGED"]],
  DAMAGE_RECOVERY: [["DAMAGED", "AVAILABLE"]],
  TRANSFER: [["AVAILABLE", "AVAILABLE"]],
  ADJUSTMENT: [
    [null, "AVAILABLE"],
    ["AVAILABLE", null],
    ["AVAILABLE", "DAMAGED"],
    ["DAMAGED", "AVAILABLE"],
  ],
};

export function validateMovement(movement: InventoryMovementInput): void {
  if (
    !movement.stockItemId ||
    !movement.referenceId ||
    !movement.operationId ||
    !movement.idempotencyKey.trim()
  )
    throw new RangeError(
      "Stock item, document reference, operation ID, and idempotency key are required.",
    );
  if (!Number.isSafeInteger(movement.quantity) || movement.quantity <= 0)
    throw new RangeError("Movement quantity must be a positive whole number.");
  validateBucketStore(movement.sourceBucket, movement.sourceStoreId, "source");
  validateBucketStore(movement.destinationBucket, movement.destinationStoreId, "destination");
  if (movement.sourceBucket === null && movement.destinationBucket === null)
    throw new RangeError("A movement must have at least one real inventory bucket.");
  if (
    movement.sourceBucket === movement.destinationBucket &&
    movement.sourceStoreId === movement.destinationStoreId
  )
    throw new RangeError("A movement cannot move stock to the same bucket and store.");
  const pairAllowed =
    movement.type === "REVERSAL"
      ? true
      : (movementPairs[movement.type]?.some(
          ([source, destination]) =>
            source === movement.sourceBucket && destination === movement.destinationBucket,
        ) ?? false);
  if (!pairAllowed)
    throw new RangeError(`Bucket pair is not allowed for movement type ${movement.type}.`);
  if (
    movement.type === "TRANSFER" &&
    (!movement.sourceStoreId ||
      !movement.destinationStoreId ||
      movement.sourceStoreId === movement.destinationStoreId)
  ) {
    throw new RangeError("A transfer must move Available stock between two distinct stores.");
  }
  if (
    movement.type !== "TRANSFER" &&
    movement.sourceBucket !== null &&
    movement.destinationBucket !== null &&
    movement.sourceStoreId !== movement.destinationStoreId
  ) {
    throw new RangeError("Cross-store movement is only allowed for direct transfers.");
  }
  validateTypedReference(movement);
}

function validateBucketStore(
  bucket: InventoryBucket | null,
  storeId: string | null,
  side: string,
): void {
  if (bucket === null && storeId !== null)
    throw new RangeError(`The ${side} balancing side cannot have a store.`);
  if (bucket !== null && !storeId)
    throw new RangeError(`The ${side} counted bucket must be store-scoped.`);
}

function validateTypedReference(movement: InventoryMovementInput): void {
  const present = [
    movement.orderLineId,
    movement.purchaseLineId,
    movement.adjustmentLineId,
    movement.transferLineId,
  ].filter(Boolean).length;
  const hasReceiptLine = Boolean(movement.purchaseReceiptLineId);
  if (
    movement.origin === "ORDER" &&
    (present !== 1 ||
      !movement.orderLineId ||
      movement.purchaseLineId ||
      movement.adjustmentLineId ||
      movement.transferLineId ||
      hasReceiptLine)
  )
    throw new RangeError("Order movements must reference exactly one OrderLine.");
  if (movement.origin === "PURCHASE") {
    const expectsReceipt = ["PURCHASE_RECEIPT", "PURCHASE_EXTRA_RECEIPT"].includes(movement.type);
    if (
      !movement.purchaseLineId ||
      movement.orderLineId ||
      movement.adjustmentLineId ||
      movement.transferLineId ||
      expectsReceipt !== hasReceiptLine
    )
      throw new RangeError(
        "Purchase movements must reference the exact PurchaseLine and receipt line when applicable.",
      );
  }
  if (
    movement.origin === "ADJUSTMENT" &&
    (present !== 1 ||
      !movement.adjustmentLineId ||
      movement.orderLineId ||
      movement.purchaseLineId ||
      movement.transferLineId ||
      hasReceiptLine)
  )
    throw new RangeError("Adjustment movements must reference exactly one AdjustmentLine.");
  if (
    movement.origin === "TRANSFER" &&
    (present !== 1 ||
      !movement.transferLineId ||
      movement.orderLineId ||
      movement.purchaseLineId ||
      movement.adjustmentLineId ||
      hasReceiptLine)
  )
    throw new RangeError("Transfer movements must reference exactly one TransferLine.");
}

export interface BalanceState {
  stockItemId: string;
  storeId: string;
  bucket: InventoryBucket;
  quantity: number;
}
export interface BalanceSnapshot {
  key: string;
  before: number;
  after: number;
}

export function balanceKey(stockItemId: string, storeId: string, bucket: InventoryBucket): string {
  return JSON.stringify([stockItemId, storeId, bucket]);
}

export function simulateInventoryMovements(
  initialBalances: readonly BalanceState[],
  movements: readonly InventoryMovementInput[],
): { balances: Map<string, number>; snapshots: BalanceSnapshot[] } {
  const balances = new Map<string, number>();
  for (const row of initialBalances) {
    if (!Number.isSafeInteger(row.quantity) || row.quantity < 0)
      throw new RangeError("Stored inventory balances must be non-negative whole units.");
    balances.set(balanceKey(row.stockItemId, row.storeId, row.bucket), row.quantity);
  }
  const snapshots: BalanceSnapshot[] = [];
  for (const movement of movements) {
    validateMovement(movement);
    if (movement.sourceBucket) {
      const key = balanceKey(movement.stockItemId, movement.sourceStoreId!, movement.sourceBucket);
      const before = balances.get(key) ?? 0;
      if (before < movement.quantity)
        throw new RangeError(
          `Insufficient ${movement.sourceBucket.toLowerCase().replaceAll("_", " ")} stock for item ${movement.stockItemId}.`,
        );
      const after = before - movement.quantity;
      balances.set(key, after);
      snapshots.push({ key, before, after });
    }
    if (movement.destinationBucket) {
      const key = balanceKey(
        movement.stockItemId,
        movement.destinationStoreId!,
        movement.destinationBucket,
      );
      const before = balances.get(key) ?? 0;
      const after = before + movement.quantity;
      balances.set(key, after);
      snapshots.push({ key, before, after });
    }
  }
  return { balances, snapshots };
}
