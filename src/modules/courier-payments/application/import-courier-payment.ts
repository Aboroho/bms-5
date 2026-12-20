import { createHash } from "node:crypto";
import { Prisma, type ProviderKind } from "@prisma/client";
import { z } from "zod";
import { assertAuthorized } from "@/modules/identity-access/domain/policies/authorization.policy";
import type { RequestActor } from "@/modules/identity-access/infrastructure/request-actor";
import {
  matchPayoutRows,
  type PayoutRow,
} from "@/modules/courier-payments/domain/policies/payment-matching.policy";
import { ApplicationError } from "@/shared/application/application-error";
import { decimal, money } from "@/shared/domain/money";
import { getPrisma } from "@/shared/infrastructure/database";

const moneyText = z
  .string()
  .regex(
    /^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/,
    "Enter a non-negative amount with up to two decimals.",
  );

export const importCourierPaymentInputSchema = z
  .object({
    courierAccountId: z.string().min(1).max(128),
    providerPaymentId: z.string().trim().min(1).max(160),
    paymentDate: z.string().datetime({ offset: true }).optional(),
    providerStatus: z.string().trim().max(80).optional(),
    rows: z
      .array(
        z
          .object({
            consignmentId: z
              .string()
              .min(1)
              .max(160)
              .refine(
                (value) => value === value.trim(),
                "Consignment ID must be provided exactly as received.",
              ),
            collectedAmount: moneyText,
            codCharge: moneyText,
            deliveryCharge: moneyText,
            otherDeductions: moneyText,
          })
          .strict(),
      )
      .min(1)
      .max(10_000),
  })
  .strict();

export type ImportCourierPaymentInput = z.infer<typeof importCourierPaymentInputSchema>;

function requestFingerprint(input: ImportCourierPaymentInput): string {
  return createHash("sha256").update(JSON.stringify(input)).digest("hex");
}

function serializePayment(payment: {
  id: string;
  providerPaymentId: string;
  provider: ProviderKind;
  batchCollectedAmount: Prisma.Decimal | null;
  batchCharges: Prisma.Decimal | null;
  reportedPayoutAmount: Prisma.Decimal | null;
  verified: boolean;
  associations: Array<{
    id: string;
    orderId: string;
    consignmentId: string;
    collectedAmount: Prisma.Decimal | null;
    codCharge: Prisma.Decimal | null;
    deliveryCharge: Prisma.Decimal | null;
    otherDeductions: Prisma.Decimal | null;
    receivedAmount: Prisma.Decimal | null;
  }>;
  unmatchedRows: Array<{ id: string; providerConsignmentId: string | null }>;
}) {
  return {
    id: payment.id,
    providerPaymentId: payment.providerPaymentId,
    provider: payment.provider,
    batchCollectedAmount: payment.batchCollectedAmount?.toFixed(2) ?? null,
    batchCharges: payment.batchCharges?.toFixed(2) ?? null,
    reportedPayoutAmount: payment.reportedPayoutAmount?.toFixed(2) ?? null,
    verified: payment.verified,
    matchedCount: payment.associations.length,
    unmatchedCount: payment.unmatchedRows.length,
    associations: payment.associations.map((association) => ({
      id: association.id,
      orderId: association.orderId,
      consignmentId: association.consignmentId,
      collectedAmount: association.collectedAmount?.toFixed(2) ?? null,
      codCharge: association.codCharge?.toFixed(2) ?? null,
      deliveryCharge: association.deliveryCharge?.toFixed(2) ?? null,
      otherDeductions: association.otherDeductions?.toFixed(2) ?? null,
      receivedAmount: association.receivedAmount?.toFixed(2) ?? null,
    })),
    unmatchedRows: payment.unmatchedRows.map((row) => ({
      id: row.id,
      providerConsignmentId: row.providerConsignmentId,
    })),
  };
}

function assertPaymentPermissions(actor: RequestActor, storeIds: readonly string[] = []): void {
  try {
    assertAuthorized(actor, ["payments.sync", "payments.match"], storeIds);
  } catch (error) {
    const storeDenied = error instanceof Error && error.message.startsWith("FORBIDDEN_STORE:");
    throw new ApplicationError(
      "FORBIDDEN",
      storeDenied
        ? "You do not have access to every store represented in this courier payout."
        : "You do not have permission to import and match courier payouts.",
    );
  }
}

export async function importCourierPaymentCommand(actor: RequestActor, rawInput: unknown) {
  const input = importCourierPaymentInputSchema.parse(rawInput);
  assertPaymentPermissions(actor);
  const fingerprint = requestFingerprint(input);
  const prisma = getPrisma();

  try {
    return await prisma.$transaction(
      async (transaction) => {
        const importLock = `courier-payment:${input.courierAccountId}:${input.providerPaymentId}`;
        await transaction.$executeRaw(
          Prisma.sql`SELECT pg_advisory_xact_lock(hashtextextended(${importLock}, 0))`,
        );

        const previous = await transaction.courierPayment.findUnique({
          where: {
            courierAccountId_providerPaymentId: {
              courierAccountId: input.courierAccountId,
              providerPaymentId: input.providerPaymentId,
            },
          },
          include: {
            courierAccount: { select: { provider: true } },
            associations: {
              orderBy: { id: "asc" },
              select: {
                id: true,
                orderId: true,
                consignmentId: true,
                collectedAmount: true,
                codCharge: true,
                deliveryCharge: true,
                otherDeductions: true,
                receivedAmount: true,
                order: { select: { storeId: true } },
              },
            },
            unmatchedRows: {
              orderBy: { id: "asc" },
              select: { id: true, providerConsignmentId: true },
            },
          },
        });
        if (previous) {
          const priorFingerprint =
            previous.providerSnapshot &&
            typeof previous.providerSnapshot === "object" &&
            !Array.isArray(previous.providerSnapshot) &&
            "requestFingerprint" in previous.providerSnapshot
              ? previous.providerSnapshot.requestFingerprint
              : null;
          if (priorFingerprint !== fingerprint) {
            throw new ApplicationError(
              "CONFLICT",
              "This provider payment ID has already been imported with different payout rows.",
            );
          }
          assertPaymentPermissions(
            actor,
            previous.associations.map((association) => association.order.storeId),
          );
          return serializePayment({
            ...previous,
            provider: previous.courierAccount.provider,
          });
        }

        const account = await transaction.courierAccount.findUnique({
          where: { id: input.courierAccountId },
          select: { id: true, provider: true, active: true },
        });
        if (!account?.active) {
          throw new ApplicationError(
            "NOT_FOUND",
            "The courier account is inactive or unavailable.",
          );
        }

        const rows: PayoutRow[] = input.rows.map((row) => ({
          provider: account.provider,
          consignmentId: row.consignmentId,
          collectedAmount: money(row.collectedAmount),
          codCharge: money(row.codCharge),
          deliveryCharge: money(row.deliveryCharge),
          otherDeductions: money(row.otherDeductions),
        }));
        const consignments = await transaction.courierConsignment.findMany({
          where: { courierAccountId: account.id, providerConsignmentId: { not: null } },
          select: {
            id: true,
            providerConsignmentId: true,
            orderId: true,
            courierAccount: { select: { provider: true } },
          },
        });
        const localConsignments = consignments.map((consignment) => ({
          provider: consignment.courierAccount.provider,
          consignmentId: consignment.providerConsignmentId!,
          orderId: consignment.orderId,
        }));
        const matchResult = matchPayoutRows(rows, localConsignments);
        const matchedConsignmentIds = matchResult.matched.map(
          ({ consignment }) =>
            consignments.find(
              (candidate) =>
                candidate.orderId === consignment.orderId &&
                candidate.providerConsignmentId === consignment.consignmentId,
            )!.id,
        );
        const matchedOrderIds = [
          ...new Set(matchResult.matched.map(({ consignment }) => consignment.orderId)),
        ];
        let matchedStoreIds: string[] = [];

        if (matchedOrderIds.length > 0) {
          const orderScopes = await transaction.order.findMany({
            where: { id: { in: matchedOrderIds } },
            select: { id: true, storeId: true },
          });
          matchedStoreIds = [...new Set(orderScopes.map((order) => order.storeId))];
          assertPaymentPermissions(actor, matchedStoreIds);
        }

        const settlementLocks = new Set([
          ...matchedConsignmentIds.map((id) => `payout-consignment:${id}`),
          ...matchedOrderIds.map((id) => `payout-order:${id}`),
        ]);
        for (const lockKey of [...settlementLocks].sort()) {
          await transaction.$executeRaw(
            Prisma.sql`SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))`,
          );
        }

        const currentAccountAssociations = await transaction.orderPaymentAssociation.findMany({
          where: {
            active: true,
            OR: [
              { consignment: { courierAccountId: account.id } },
              ...(matchedOrderIds.length > 0 ? [{ orderId: { in: matchedOrderIds } }] : []),
            ],
          },
          select: {
            orderId: true,
            consignmentId: true,
            consignment: {
              select: {
                providerConsignmentId: true,
                courierAccount: { select: { provider: true } },
              },
            },
            payment: { select: { courierAccountId: true } },
          },
        });
        try {
          matchPayoutRows(rows, localConsignments, {
            existingActiveAssociations: currentAccountAssociations
              .filter(
                (association) =>
                  association.consignment.providerConsignmentId !== null &&
                  (association.payment.courierAccountId === account.id ||
                    matchedOrderIds.includes(association.orderId)),
              )
              .map((association) => ({
                provider: association.consignment.courierAccount.provider,
                consignmentId: association.consignment.providerConsignmentId!,
                orderId: association.orderId,
                paymentId: "active-payment",
              })),
          });
        } catch (error) {
          throw new ApplicationError(
            "CONFLICT",
            error instanceof Error ? error.message : "A matching payout settlement already exists.",
          );
        }

        const collectedTotal = rows.reduce(
          (sum, row) => sum.plus(decimal(row.collectedAmount ?? 0)),
          decimal(0),
        );
        const chargesTotal = rows.reduce(
          (sum, row) =>
            sum
              .plus(decimal(row.codCharge ?? 0))
              .plus(decimal(row.deliveryCharge ?? 0))
              .plus(decimal(row.otherDeductions ?? 0)),
          decimal(0),
        );
        const netPayoutTotal = collectedTotal.minus(chargesTotal);
        const payment = await transaction.courierPayment.create({
          data: {
            courierAccountId: account.id,
            providerPaymentId: input.providerPaymentId,
            paymentDate: input.paymentDate ? new Date(input.paymentDate) : null,
            providerStatus: input.providerStatus ?? null,
            batchCollectedAmount: money(collectedTotal),
            batchCharges: money(chargesTotal),
            reportedPayoutAmount: money(netPayoutTotal),
            providerSnapshot: {
              importVersion: 1,
              requestFingerprint: fingerprint,
              rowCount: rows.length,
            },
          },
        });

        const rowByKey = new Map(
          rows.map((row) => [JSON.stringify([row.provider, row.consignmentId]), row]),
        );
        const matchedKeys = new Set(
          matchResult.matched.map(({ row }) => JSON.stringify([row.provider, row.consignmentId])),
        );
        const associationByConsignmentId = new Map(
          matchResult.matched.map((match, index) => [matchedConsignmentIds[index]!, match]),
        );
        for (const [consignmentId, match] of associationByConsignmentId) {
          const row = rowByKey.get(JSON.stringify([match.row.provider, match.row.consignmentId]))!;
          const receivedAmount = decimal(row.collectedAmount ?? 0)
            .minus(row.codCharge ?? 0)
            .minus(row.deliveryCharge ?? 0)
            .minus(row.otherDeductions ?? 0);
          await transaction.orderPaymentAssociation.create({
            data: {
              paymentId: payment.id,
              consignmentId,
              orderId: match.consignment.orderId,
              collectedAmount: row.collectedAmount,
              codCharge: row.codCharge,
              deliveryCharge: row.deliveryCharge,
              otherDeductions: row.otherDeductions,
              receivedAmount: money(receivedAmount),
            },
          });
          await transaction.order.update({
            where: { id: match.consignment.orderId },
            data: {
              courierCollected: row.collectedAmount,
              codCharge: row.codCharge,
              courierDeliveryCharge: row.deliveryCharge,
              courierOtherDeductions: row.otherDeductions,
              courierFinancialComplete: true,
              settlementStatus: "IN_PAYMENT",
              version: { increment: 1 },
            },
          });
        }

        const unmatchedRows = rows.filter(
          (row) => !matchedKeys.has(JSON.stringify([row.provider, row.consignmentId])),
        );
        if (unmatchedRows.length > 0) {
          await transaction.courierPaymentUnmatchedRow.createMany({
            data: unmatchedRows.map((row) => ({
              paymentId: payment.id,
              providerConsignmentId: row.consignmentId,
              collectedAmount: row.collectedAmount,
              codCharge: row.codCharge,
              deliveryCharge: row.deliveryCharge,
              otherDeductions: row.otherDeductions,
              snapshot: {
                provider: row.provider,
                consignmentId: row.consignmentId,
                collectedAmount: row.collectedAmount,
                codCharge: row.codCharge,
                deliveryCharge: row.deliveryCharge,
                otherDeductions: row.otherDeductions,
              },
            })),
          });
        }

        await transaction.activityLog.create({
          data: {
            userId: actor.userId,
            actorName: actor.name,
            storeId: matchedStoreIds.length === 1 ? matchedStoreIds[0]! : null,
            action: "COURIER_PAYMENT_IMPORTED",
            entityType: "CourierPayment",
            entityId: payment.id,
            operationId: `courier-payment:${payment.id}`,
            after: {
              provider: account.provider,
              providerPaymentId: input.providerPaymentId,
              matchedCount: matchResult.matched.length,
              unmatchedCount: unmatchedRows.length,
              batchCollectedAmount: money(collectedTotal),
              batchCharges: money(chargesTotal),
              reportedPayoutAmount: money(netPayoutTotal),
            },
          },
        });

        const created = await transaction.courierPayment.findUniqueOrThrow({
          where: { id: payment.id },
          include: {
            courierAccount: { select: { provider: true } },
            associations: {
              orderBy: { id: "asc" },
              select: {
                id: true,
                orderId: true,
                consignmentId: true,
                collectedAmount: true,
                codCharge: true,
                deliveryCharge: true,
                otherDeductions: true,
                receivedAmount: true,
              },
            },
            unmatchedRows: {
              orderBy: { id: "asc" },
              select: { id: true, providerConsignmentId: true },
            },
          },
        });
        return serializePayment({ ...created, provider: created.courierAccount.provider });
      },
      { maxWait: 5_000, timeout: 30_000 },
    );
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      throw new ApplicationError(
        "CONFLICT",
        "The consignment or order already has an active payout settlement.",
      );
    }
    throw error;
  }
}
