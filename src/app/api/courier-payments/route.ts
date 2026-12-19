import { ApplicationError, toApiErrorResponse } from "@/shared/application/application-error";
import { decimal, money } from "@/shared/domain/money";
import { getPrisma } from "@/shared/infrastructure/database";
import { assertAuthorized } from "@/modules/identity-access/domain/policies/authorization.policy";
import {
  getActorStoreScope,
  getRequestActor,
} from "@/modules/identity-access/infrastructure/request-actor";
import { importCourierPaymentCommand } from "@/modules/courier-payments/application/import-courier-payment";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const actor = await getRequestActor();
    const url = new URL(request.url);
    const requestedStoreId = url.searchParams.get("storeId");
    const storeIds = requestedStoreId ? [requestedStoreId] : getActorStoreScope(actor);
    if (storeIds.length === 0) return Response.json({ data: [], nextCursor: null });
    try {
      assertAuthorized(actor, ["payments.view"], storeIds);
    } catch {
      throw new ApplicationError("FORBIDDEN", "You do not have access to these payment records.");
    }

    const limit = url.searchParams.has("limit") ? Number(url.searchParams.get("limit")) : 50;
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
      throw new ApplicationError(
        "VALIDATION_ERROR",
        "Page size must be an integer between 1 and 100.",
      );
    }
    const cursor = url.searchParams.get("cursor");
    const storeAssociation = { order: { storeId: { in: storeIds } } };
    const where = actor.isAdministrator
      ? {
          OR: [{ associations: { some: storeAssociation } }, { associations: { none: {} } }],
        }
      : { associations: { some: storeAssociation } };
    const payments = await getPrisma().courierPayment.findMany({
      where,
      orderBy: [{ syncedAt: "desc" }, { id: "desc" }],
      take: limit,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: {
        id: true,
        providerPaymentId: true,
        paymentDate: true,
        providerStatus: true,
        verified: true,
        syncedAt: true,
        batchCollectedAmount: true,
        batchCharges: true,
        reportedPayoutAmount: true,
        correctedReceivedAmount: true,
        courierAccount: { select: { name: true, provider: true } },
        associations: {
          where: storeAssociation,
          orderBy: { matchedAt: "asc" },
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
        _count: { select: { unmatchedRows: true } },
      },
    });
    const data = payments.map((payment) => {
      const visibleTotals = payment.associations.reduce(
        (totals, association) => ({
          collected: totals.collected.plus(association.collectedAmount ?? 0),
          charges: totals.charges
            .plus(association.codCharge ?? 0)
            .plus(association.deliveryCharge ?? 0)
            .plus(association.otherDeductions ?? 0),
          received: totals.received.plus(association.receivedAmount ?? 0),
        }),
        { collected: decimal(0), charges: decimal(0), received: decimal(0) },
      );
      return {
        id: payment.id,
        providerPaymentId: payment.providerPaymentId,
        provider: payment.courierAccount.provider,
        courierAccountName: payment.courierAccount.name,
        paymentDate: payment.paymentDate?.toISOString() ?? null,
        providerStatus: payment.providerStatus,
        verified: payment.verified,
        syncedAt: payment.syncedAt.toISOString(),
        visibleCollectedAmount: money(visibleTotals.collected),
        visibleCharges: money(visibleTotals.charges),
        visibleReceivedAmount: money(visibleTotals.received),
        ...(actor.isAdministrator ? { unmatchedCount: payment._count.unmatchedRows } : {}),
        matchedCount: payment.associations.length,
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
      };
    });
    const nextCursor = payments.length === limit ? (payments.at(-1)?.id ?? null) : null;
    return Response.json({ data, nextCursor });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await getRequestActor();
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApplicationError("VALIDATION_ERROR", "The request body must contain valid JSON.");
    }
    const payment = await importCourierPaymentCommand(actor, body);
    return Response.json({ data: payment }, { status: 201 });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
