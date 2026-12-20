import { Prisma } from "@prisma/client";
import { z } from "zod";
import { assertAuthorized } from "@/modules/identity-access/domain/policies/authorization.policy";
import type { RequestActor } from "@/modules/identity-access/infrastructure/request-actor";
import { ApplicationError } from "@/shared/application/application-error";
import { money } from "@/shared/domain/money";
import { getPrisma } from "@/shared/infrastructure/database";

const moneyText = z
  .string()
  .regex(
    /^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/,
    "Enter a non-negative amount with up to two decimals.",
  );

export const verifyCourierPaymentInputSchema = z
  .object({
    receivedAmount: moneyText,
    correctionReason: z.string().trim().min(5).max(500).optional(),
  })
  .strict();

export async function verifyCourierPaymentCommand(
  actor: RequestActor,
  paymentId: string,
  rawInput: unknown,
) {
  const input = verifyCourierPaymentInputSchema.parse(rawInput);
  const receivedAmount = money(input.receivedAmount);
  try {
    assertAuthorized(actor, ["payments.match"]);
  } catch {
    throw new ApplicationError(
      "FORBIDDEN",
      "You do not have permission to verify courier payouts.",
    );
  }

  return getPrisma().$transaction(
    async (transaction) => {
      const verifyLock = `courier-payment-verify:${paymentId}`;
      await transaction.$executeRaw(
        Prisma.sql`SELECT pg_advisory_xact_lock(hashtextextended(${verifyLock}, 0))`,
      );
      const payment = await transaction.courierPayment.findUnique({
        where: { id: paymentId },
        select: {
          id: true,
          providerPaymentId: true,
          reportedPayoutAmount: true,
          correctedReceivedAmount: true,
          correctionReason: true,
          verified: true,
          associations: {
            where: { active: true },
            select: { orderId: true, order: { select: { storeId: true } } },
          },
        },
      });
      if (!payment) throw new ApplicationError("NOT_FOUND", "Courier payout batch not found.");

      const storeIds = [
        ...new Set(payment.associations.map((association) => association.order.storeId)),
      ];
      try {
        assertAuthorized(actor, ["payments.match"], storeIds);
      } catch (error) {
        const storeDenied = error instanceof Error && error.message.startsWith("FORBIDDEN_STORE:");
        throw new ApplicationError(
          "FORBIDDEN",
          storeDenied
            ? "You do not have access to every store represented in this courier payout."
            : "You do not have permission to verify courier payouts.",
        );
      }

      if (payment.reportedPayoutAmount === null) {
        throw new ApplicationError(
          "PRECONDITION_FAILED",
          "This payout has no reported amount to reconcile against.",
        );
      }
      const reportedAmount = payment.reportedPayoutAmount.toFixed(2);
      if (payment.verified) {
        if (payment.correctedReceivedAmount?.toFixed(2) === receivedAmount) {
          return {
            id: payment.id,
            providerPaymentId: payment.providerPaymentId,
            verified: true,
            reportedPayoutAmount: reportedAmount,
            correctedReceivedAmount: receivedAmount,
            correctionReason: payment.correctionReason,
          };
        }
        throw new ApplicationError(
          "CONFLICT",
          "This payout has already been verified with a different received amount.",
        );
      }

      const hasDifference = receivedAmount !== reportedAmount;
      if (hasDifference && !input.correctionReason) {
        throw new ApplicationError(
          "VALIDATION_ERROR",
          "Explain the difference between the reported payout and the amount received.",
        );
      }

      const now = new Date();
      const updated = await transaction.courierPayment.update({
        where: { id: payment.id },
        data: {
          verified: true,
          correctedReceivedAmount: receivedAmount,
          correctionReason: input.correctionReason ?? null,
          correctedById: actor.userId,
          correctedAt: now,
        },
        select: {
          id: true,
          providerPaymentId: true,
          reportedPayoutAmount: true,
          correctedReceivedAmount: true,
          correctionReason: true,
          verified: true,
        },
      });

      const orderIds = [...new Set(payment.associations.map((association) => association.orderId))];
      if (orderIds.length > 0) {
        await transaction.order.updateMany({
          where: { id: { in: orderIds }, settlementStatus: "IN_PAYMENT" },
          data: { settlementStatus: "SETTLED", version: { increment: 1 } },
        });
      }
      await transaction.activityLog.create({
        data: {
          userId: actor.userId,
          actorName: actor.name,
          storeId: storeIds.length === 1 ? storeIds[0]! : null,
          action: "COURIER_PAYMENT_VERIFIED",
          entityType: "CourierPayment",
          entityId: payment.id,
          operationId: `courier-payment-verify:${payment.id}`,
          before: { verified: false, reportedPayoutAmount: reportedAmount },
          after: {
            verified: true,
            reportedPayoutAmount: reportedAmount,
            correctedReceivedAmount: receivedAmount,
            correctionReason: input.correctionReason ?? null,
          },
        },
      });
      return {
        id: updated.id,
        providerPaymentId: updated.providerPaymentId,
        verified: updated.verified,
        reportedPayoutAmount: updated.reportedPayoutAmount?.toFixed(2) ?? null,
        correctedReceivedAmount: updated.correctedReceivedAmount?.toFixed(2) ?? null,
        correctionReason: updated.correctionReason,
      };
    },
    { maxWait: 5_000, timeout: 15_000 },
  );
}
