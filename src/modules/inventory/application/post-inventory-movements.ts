import { Prisma } from "@prisma/client";
import type { InventoryMovement } from "@prisma/client";
import { ApplicationError } from "@/shared/application/application-error";
import { getPrisma } from "@/shared/infrastructure/database";
import {
  balanceKey,
  simulateInventoryMovements,
  type InventoryMovementInput,
} from "@/modules/inventory/domain/policies/inventory-movement.policy";

type Transaction = Prisma.TransactionClient;

export type InventoryLedgerEntry = InventoryMovementInput & {
  reason?: string | null;
  actorId?: string | null;
  actorName?: string | null;
  reversalOfId?: string | null;
};

export interface InventoryOperation {
  operationId: string;
  movements: readonly InventoryLedgerEntry[];
}

function sameRequest(existing: InventoryMovement, requested: InventoryLedgerEntry): boolean {
  return (
    existing.stockItemId === requested.stockItemId &&
    existing.sourceBucket === requested.sourceBucket &&
    existing.destinationBucket === requested.destinationBucket &&
    existing.sourceStoreId === requested.sourceStoreId &&
    existing.destinationStoreId === requested.destinationStoreId &&
    existing.quantity === requested.quantity &&
    existing.type === requested.type &&
    existing.origin === requested.origin &&
    existing.referenceId === requested.referenceId &&
    existing.orderLineId === (requested.orderLineId ?? null) &&
    existing.purchaseLineId === (requested.purchaseLineId ?? null) &&
    existing.purchaseReceiptLineId === (requested.purchaseReceiptLineId ?? null) &&
    existing.adjustmentLineId === (requested.adjustmentLineId ?? null) &&
    existing.transferLineId === (requested.transferLineId ?? null) &&
    existing.reversalOfId === (requested.reversalOfId ?? null) &&
    existing.reason === (requested.reason ?? null)
  );
}

export async function postInventoryMovements(operation: InventoryOperation) {
  return getPrisma().$transaction(
    (transaction) => postInventoryMovementsInTransaction(transaction, operation),
    { maxWait: 5_000, timeout: 20_000 },
  );
}

/**
 * The only application write path for inventory quantities. Call this inside
 * the same transaction as the business document that caused each movement.
 */
export async function postInventoryMovementsInTransaction(
  transaction: Transaction,
  operation: InventoryOperation,
) {
  const { operationId, movements } = operation;
  if (!operationId.trim() || movements.length === 0) {
    throw new ApplicationError(
      "VALIDATION_ERROR",
      "An inventory operation needs an ID and at least one movement.",
    );
  }

  const keys = new Set<string>();
  for (const movement of movements) {
    if (movement.operationId !== operationId) {
      throw new ApplicationError(
        "VALIDATION_ERROR",
        "All movements in an operation must share the same operation ID.",
      );
    }
    if (keys.has(movement.idempotencyKey)) {
      throw new ApplicationError(
        "VALIDATION_ERROR",
        "Idempotency keys must be unique within an inventory operation.",
      );
    }
    keys.add(movement.idempotencyKey);
  }

  const balanceReferences = movements.flatMap((movement) => [
    ...(movement.sourceBucket
      ? [
          {
            stockItemId: movement.stockItemId,
            storeId: movement.sourceStoreId!,
            bucket: movement.sourceBucket,
          },
        ]
      : []),
    ...(movement.destinationBucket
      ? [
          {
            stockItemId: movement.stockItemId,
            storeId: movement.destinationStoreId!,
            bucket: movement.destinationBucket,
          },
        ]
      : []),
  ]);
  const lockKeys = [
    ...movements.map((movement) => `idempotency:${operationId}:${movement.idempotencyKey}`),
    ...balanceReferences.map(
      ({ stockItemId, storeId, bucket }) => `balance:${balanceKey(stockItemId, storeId, bucket)}`,
    ),
  ];

  // Advisory locks cover missing balance rows as well as existing rows. Every
  // operation acquires the same lock keys in lexical order to avoid deadlocks.
  for (const lockKey of [...new Set(lockKeys)].sort()) {
    await transaction.$executeRaw(
      Prisma.sql`SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))`,
    );
  }

  const existing = await transaction.inventoryMovement.findMany({
    where: { operationId, idempotencyKey: { in: [...keys] } },
  });
  if (existing.length > 0) {
    if (existing.length !== movements.length) {
      throw new ApplicationError(
        "CONFLICT",
        "A previous attempt only committed part of this inventory operation. Reconcile the document before retrying.",
      );
    }
    const existingByKey = new Map(existing.map((movement) => [movement.idempotencyKey, movement]));
    for (const requested of movements) {
      const prior = existingByKey.get(requested.idempotencyKey);
      if (!prior || !sameRequest(prior, requested)) {
        throw new ApplicationError(
          "CONFLICT",
          "This idempotency key was already used for different inventory data.",
        );
      }
    }
    return movements.map((movement) => existingByKey.get(movement.idempotencyKey)!);
  }

  const balanceRows = await transaction.inventoryBalance.findMany({
    where: {
      OR: balanceReferences.map((reference) => ({
        stockItemId: reference.stockItemId,
        storeId: reference.storeId,
        bucket: reference.bucket,
      })),
    },
    select: { stockItemId: true, storeId: true, bucket: true, quantity: true },
  });
  const simulated = simulateInventoryMovements(
    balanceRows.map((row) => ({ ...row, bucket: row.bucket })),
    movements,
  );

  let snapshotIndex = 0;
  const created = [];
  for (const movement of movements) {
    let sourceBalanceAfter: number | null = null;
    let destinationBalanceAfter: number | null = null;

    if (movement.sourceBucket) {
      sourceBalanceAfter = simulated.snapshots[snapshotIndex++]!.after;
      await transaction.inventoryBalance.update({
        where: {
          stockItemId_storeId_bucket: {
            stockItemId: movement.stockItemId,
            storeId: movement.sourceStoreId!,
            bucket: movement.sourceBucket,
          },
        },
        data: { quantity: { decrement: movement.quantity }, version: { increment: 1 } },
      });
    }

    if (movement.destinationBucket) {
      destinationBalanceAfter = simulated.snapshots[snapshotIndex++]!.after;
      await transaction.inventoryBalance.upsert({
        where: {
          stockItemId_storeId_bucket: {
            stockItemId: movement.stockItemId,
            storeId: movement.destinationStoreId!,
            bucket: movement.destinationBucket,
          },
        },
        create: {
          stockItemId: movement.stockItemId,
          storeId: movement.destinationStoreId!,
          bucket: movement.destinationBucket,
          quantity: movement.quantity,
        },
        update: { quantity: { increment: movement.quantity }, version: { increment: 1 } },
      });
    }

    created.push(
      await transaction.inventoryMovement.create({
        data: {
          operationId,
          idempotencyKey: movement.idempotencyKey,
          stockItemId: movement.stockItemId,
          sourceBucket: movement.sourceBucket,
          destinationBucket: movement.destinationBucket,
          sourceStoreId: movement.sourceStoreId,
          destinationStoreId: movement.destinationStoreId,
          quantity: movement.quantity,
          type: movement.type,
          origin: movement.origin,
          referenceId: movement.referenceId,
          orderLineId: movement.orderLineId ?? null,
          purchaseLineId: movement.purchaseLineId ?? null,
          purchaseReceiptLineId: movement.purchaseReceiptLineId ?? null,
          adjustmentLineId: movement.adjustmentLineId ?? null,
          transferLineId: movement.transferLineId ?? null,
          reversalOfId: movement.reversalOfId ?? null,
          reason: movement.reason ?? null,
          actorId: movement.actorId ?? null,
          actorName: movement.actorName ?? null,
          sourceBalanceAfter,
          destinationBalanceAfter,
        },
      }),
    );
  }

  return created;
}
