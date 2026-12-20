import { ApplicationError, toApiErrorResponse } from "@/shared/application/application-error";
import { getPrisma } from "@/shared/infrastructure/database";
import { assertAuthorized } from "@/modules/identity-access/domain/policies/authorization.policy";
import { createOrderCommand } from "@/modules/orders/application/create-order";
import {
  getActorStoreScope,
  getRequestActor,
} from "@/modules/identity-access/infrastructure/request-actor";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const actor = await getRequestActor();
    const url = new URL(request.url);
    const requestedStoreId = url.searchParams.get("storeId");
    const storeIds = requestedStoreId ? [requestedStoreId] : getActorStoreScope(actor);
    if (storeIds.length === 0) return Response.json({ data: [], nextCursor: null });

    try {
      assertAuthorized(actor, ["orders.view"], storeIds);
    } catch {
      throw new ApplicationError("FORBIDDEN", "You do not have access to these orders or stores.");
    }

    const limitParam = url.searchParams.get("limit");
    const limit = limitParam ? Number(limitParam) : 50;
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
      throw new ApplicationError(
        "VALIDATION_ERROR",
        "Page size must be an integer between 1 and 100.",
      );
    }
    const cursor = url.searchParams.get("cursor");
    const canViewPayments = actor.isAdministrator || actor.permissions.has("payments.view");
    const canViewInStorePayments = actor.isAdministrator || actor.permissions.has("payments.in_store.view");
    const orders = await getPrisma().order.findMany({
      where: { storeId: { in: storeIds } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: limit,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: {
        id: true,
        code: true,
        storeId: true,
        channel: true,
        status: true,
        courierStatus: true,
        settlementStatus: canViewPayments,
        courierCollected: canViewPayments,
        codCharge: canViewPayments,
        courierDeliveryCharge: canViewPayments,
        courierOtherDeductions: canViewPayments,
        courierFinancialComplete: canViewPayments,
        customerName: true,
        customerPhone: true,
        deliveryAddress: true,
        subtotal: true,
        lineDiscountTotal: true,
        orderDiscount: true,
        deliveryCharge: true,
        customerCollectable: true,
        advanceAmount: canViewPayments,
        inStoreCollected: canViewPayments || canViewInStorePayments,
        createdAt: true,
        lines: {
          orderBy: { id: "asc" },
          select: {
            id: true,
            titleSnapshot: true,
            skuSnapshot: true,
            variantSnapshot: true,
            quantity: true,
            status: true,
            unitPrice: true,
            lineDiscount: true,
            lineDiscountKind: true,
            lineDiscountInput: true,
            lineTotal: true,
          },
        },
      },
    });

    const data = orders.map((order) => {
      const {
        advanceAmount,
        inStoreCollected,
        courierCollected,
        codCharge,
        courierDeliveryCharge,
        courierOtherDeductions,
        courierFinancialComplete,
        settlementStatus,
        ...safeOrder
      } = order;
      return {
        ...safeOrder,
        subtotal: order.subtotal.toFixed(2),
        lineDiscountTotal: order.lineDiscountTotal.toFixed(2),
        orderDiscount: order.orderDiscount.toFixed(2),
        deliveryCharge: order.deliveryCharge.toFixed(2),
        customerCollectable: order.customerCollectable.toFixed(2),
        ...(canViewPayments
          ? {
              advanceAmount: advanceAmount?.toFixed(2) ?? "0.00",
              inStoreCollected: inStoreCollected?.toFixed(2) ?? "0.00",
              courierCollected: courierCollected?.toFixed(2) ?? null,
              codCharge: codCharge?.toFixed(2) ?? null,
              courierDeliveryCharge: courierDeliveryCharge?.toFixed(2) ?? null,
              courierOtherDeductions: courierOtherDeductions?.toFixed(2) ?? null,
              courierFinancialComplete,
              settlementStatus,
            }
          : canViewInStorePayments && order.channel === "IN_STORE"
            ? { inStoreCollected: inStoreCollected?.toFixed(2) ?? "0.00" }
            : {}),
        createdAt: order.createdAt.toISOString(),
        lines: order.lines.map((line) => ({
          ...line,
          unitPrice: line.unitPrice.toFixed(2),
          lineDiscount: line.lineDiscount.toFixed(2),
          lineTotal: line.lineTotal.toFixed(2),
        })),
      };
    });
    const nextCursor = orders.length === limit ? (orders.at(-1)?.id ?? null) : null;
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
    const order = await createOrderCommand(actor, body);
    return Response.json({ data: order }, { status: 201 });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
