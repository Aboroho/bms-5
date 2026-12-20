import { createHash } from "node:crypto";
import { OrderChannel, OrderLineStatus, OrderStatus, PaymentMethod, Prisma } from "@prisma/client";
import { z } from "zod";
import { assertAuthorized } from "@/modules/identity-access/domain/policies/authorization.policy";
import type { PermissionKey } from "@/modules/identity-access/domain/policies/permission-catalog.policy";
import type { RequestActor } from "@/modules/identity-access/infrastructure/request-actor";
import { calculateOrderPricing } from "@/modules/orders/domain/policies/order-pricing.policy";
import { deriveOrderStatus } from "@/modules/orders/domain/policies/order-status-derivation.policy";
import { balanceKey } from "@/modules/inventory/domain/policies/inventory-movement.policy";
import { canReserveWholeOrder } from "@/modules/inventory/domain/policies/inventory-availability.policy";
import {
  postInventoryMovementsInTransaction,
  type InventoryLedgerEntry,
} from "@/modules/inventory/application/post-inventory-movements";
import { ApplicationError } from "@/shared/application/application-error";
import { money } from "@/shared/domain/money";
import { getPrisma } from "@/shared/infrastructure/database";
import { assertNewHoldUntil, parseBusinessDate } from "@/shared/utilities/business-date";
import { normalizeBangladeshPhone } from "@/shared/utilities/bangladesh-phone";

const moneyText = z
  .string()
  .regex(/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/, "Enter an amount with up to two decimal places.");

export const createOrderInputSchema = z
  .object({
    storeId: z.string().min(1).max(128),
    idempotencyKey: z.string().trim().min(8).max(128),
    customerId: z.string().min(1).max(128).optional(),
    customerName: z.string().trim().min(1).max(160),
    phone: z.string().trim().max(32).optional(),
    alternatePhone: z.string().trim().max(32).optional(),
    address: z.string().trim().max(500).optional(),
    district: z.string().trim().max(100).optional(),
    upazila: z.string().trim().max(100).optional(),
    channel: z.enum(["FACEBOOK", "INSTAGRAM", "IN_STORE", "OTHER", "WEBSITE"]),
    lines: z
      .array(
        z
          .object({
            stockItemId: z.string().min(1).max(128),
            quantity: z.number().int().positive().max(100_000),
            lineDiscount: z
              .union([
                moneyText,
                z.object({ kind: z.enum(["FIXED", "PERCENT"]), amount: moneyText }).strict(),
              ])
              .default("0"),
          })
          .strict(),
      )
      .min(1)
      .max(100),
    orderDiscount: z
      .object({ kind: z.enum(["FIXED", "PERCENT"]), amount: moneyText })
      .default({ kind: "FIXED", amount: "0" }),
    deliveryCharge: moneyText.default("0"),
    advanceAmount: moneyText.default("0"),
    collectionMethod: z
      .enum(["CASH", "BKASH", "NAGAD", "BANK_TRANSFER", "CARD", "OTHER"])
      .default("CASH"),
    collectionReference: z.string().trim().max(160).optional(),
    orderDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    holdUntil: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    note: z.string().trim().max(2_000).optional(),
  })
  .strict();

export type CreateOrderInput = z.infer<typeof createOrderInputSchema>;

function requestFingerprint(
  input: CreateOrderInput,
  phone: string | null,
  alternatePhone: string | null,
): string {
  return createHash("sha256")
    .update(JSON.stringify({ ...input, phone, alternatePhone }))
    .digest("hex");
}

function serializeCreatedOrder(order: {
  id: string;
  code: string;
  storeId: string;
  channel: OrderChannel;
  status: OrderStatus;
  customerName: string;
  customerPhone: string | null;
  deliveryAddress: string | null;
  subtotal: Prisma.Decimal;
  lineDiscountTotal: Prisma.Decimal;
  orderDiscount: Prisma.Decimal;
  deliveryCharge: Prisma.Decimal;
  customerCollectable: Prisma.Decimal;
  advanceAmount: Prisma.Decimal;
  createdAt: Date;
  lines: {
    id: string;
    titleSnapshot: string;
    skuSnapshot: string;
    variantSnapshot: string | null;
    quantity: number;
    status: OrderLineStatus;
    unitPrice: Prisma.Decimal;
    lineDiscount: Prisma.Decimal;
    lineDiscountKind: "FIXED" | "PERCENT";
    lineDiscountInput: Prisma.Decimal;
    lineTotal: Prisma.Decimal;
  }[];
}) {
  return {
    id: order.id,
    code: order.code,
    storeId: order.storeId,
    channel: order.channel,
    status: order.status,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    deliveryAddress: order.deliveryAddress,
    subtotal: order.subtotal.toFixed(2),
    lineDiscountTotal: order.lineDiscountTotal.toFixed(2),
    orderDiscount: order.orderDiscount.toFixed(2),
    deliveryCharge: order.deliveryCharge.toFixed(2),
    customerCollectable: order.customerCollectable.toFixed(2),
    advanceAmount: order.advanceAmount.toFixed(2),
    createdAt: order.createdAt.toISOString(),
    lines: order.lines.map((line) => ({
      id: line.id,
      title: line.titleSnapshot,
      sku: line.skuSnapshot,
      variant: line.variantSnapshot,
      quantity: line.quantity,
      status: line.status,
      unitPrice: line.unitPrice.toFixed(2),
      lineDiscount: line.lineDiscount.toFixed(2),
      lineDiscountKind: line.lineDiscountKind,
      lineDiscountInput: line.lineDiscountInput.toFixed(2),
      lineTotal: line.lineTotal.toFixed(2),
    })),
  };
}

export async function createOrderCommand(actor: RequestActor, rawInput: unknown) {
  const input = createOrderInputSchema.parse(rawInput);
  const isCounterSale = input.channel === "IN_STORE";
  const advanceAmount = money(input.advanceAmount);
  const permissions: PermissionKey[] = ["orders.create"];
  const hasDiscount = money(input.orderDiscount.amount) !== "0.00" || input.lines.some((line) => {
    const discount = typeof line.lineDiscount === "string" ? line.lineDiscount : line.lineDiscount.amount;
    return money(discount) !== "0.00";
  });
  if (hasDiscount) permissions.push("orders.edit_price");
  if (isCounterSale) permissions.push("payments.in_store.create");
  else if (advanceAmount !== "0.00") permissions.push("payments.create");
  try {
    assertAuthorized(actor, permissions, [input.storeId]);
  } catch (error) {
    const storeDenied = error instanceof Error && error.message.startsWith("FORBIDDEN_STORE:");
    throw new ApplicationError(
      "FORBIDDEN",
      storeDenied
        ? "You do not have access to the requested store."
        : "You do not have permission to create this order or record its collection.",
    );
  }

  if (isCounterSale && advanceAmount !== "0.00") {
    throw new ApplicationError(
      "VALIDATION_ERROR",
      "Counter sales are recorded as fully collected; do not enter a separate advance.",
    );
  }
  if (!isCounterSale && !input.address) {
    throw new ApplicationError(
      "VALIDATION_ERROR",
      "A delivery address is required for non-counter orders.",
    );
  }
  if (new Set(input.lines.map((line) => line.stockItemId)).size !== input.lines.length) {
    throw new ApplicationError(
      "VALIDATION_ERROR",
      "Use one line per stock item; combine duplicate quantities before submitting.",
    );
  }

  const phone = input.phone ? normalizeBangladeshPhone(input.phone) : null;
  const alternatePhone = input.alternatePhone
    ? normalizeBangladeshPhone(input.alternatePhone)
    : null;
  const orderDate = input.orderDate ? parseBusinessDate(input.orderDate) : null;
  const holdUntil = input.holdUntil ? assertNewHoldUntil(input.holdUntil) : null;
  const fingerprint = requestFingerprint(input, phone, alternatePhone);
  const prisma = getPrisma();

  return prisma.$transaction(
    async (transaction) => {
      const requestLock = `order-create:${input.storeId}:${input.idempotencyKey}`;
      await transaction.$executeRaw(
        Prisma.sql`SELECT pg_advisory_xact_lock(hashtextextended(${requestLock}, 0))`,
      );

      const previous = await transaction.order.findUnique({
        where: {
          storeId_idempotencyKey: { storeId: input.storeId, idempotencyKey: input.idempotencyKey },
        },
        include: { lines: { orderBy: { id: "asc" } } },
      });
      if (previous) {
        if (previous.createRequestHash !== fingerprint) {
          throw new ApplicationError(
            "CONFLICT",
            "This order idempotency key has already been used for different data.",
          );
        }
        return serializeCreatedOrder(previous);
      }

      const store = await transaction.store.findUnique({
        where: { id: input.storeId },
        select: { id: true, code: true, active: true },
      });
      if (!store?.active)
        throw new ApplicationError("NOT_FOUND", "The requested store is not active.");

      let customerId: string;
      if (input.customerId) {
        const customer = await transaction.customer.findFirst({
          where: {
            id: input.customerId,
            active: true,
            archivedAt: null,
            storeLinks: { some: { storeId: input.storeId } },
          },
          select: { id: true },
        });
        if (!customer) {
          throw new ApplicationError(
            "NOT_FOUND",
            "The selected customer is not active or is not linked to this store.",
          );
        }
        customerId = customer.id;
      } else {
        const existingCustomer = await transaction.customer.findFirst({
          where: {
            name: input.customerName,
            phone,
            active: true,
            archivedAt: null,
            storeLinks: { some: { storeId: input.storeId } },
          },
          orderBy: { createdAt: "asc" },
          select: { id: true },
        });
        if (existingCustomer) {
          customerId = existingCustomer.id;
        } else {
          const customer = await transaction.customer.create({
            data: {
              name: input.customerName,
              phone,
              alternatePhone,
              storeLinks: { create: { storeId: input.storeId } },
              ...(input.address
                ? {
                    addresses: {
                      create: {
                        address: input.address,
                        district: input.district ?? "",
                        upazila: input.upazila ?? null,
                        phone,
                        isDefault: true,
                      },
                    },
                  }
                : {}),
            },
            select: { id: true },
          });
          customerId = customer.id;
        }
      }

      const stockItems = await transaction.stockItem.findMany({
        where: {
          id: { in: input.lines.map((line) => line.stockItemId) },
          active: true,
          product: { active: true, archivedAt: null },
        },
        select: {
          id: true,
          sku: true,
          variantLabel: true,
          price: true,
          currentCost: true,
          product: { select: { title: true } },
        },
      });
      const stockItemById = new Map(stockItems.map((stockItem) => [stockItem.id, stockItem]));
      if (stockItems.length !== input.lines.length) {
        throw new ApplicationError(
          "VALIDATION_ERROR",
          "One or more selected stock items are inactive or unavailable.",
        );
      }

      const pricing = calculateOrderPricing({
        lines: input.lines.map((line) => ({
          quantity: line.quantity,
          unitPrice: stockItemById.get(line.stockItemId)!.price.toString(),
          lineDiscount: line.lineDiscount,
        })),
        orderDiscount: input.orderDiscount,
        deliveryCharge: isCounterSale ? "0" : input.deliveryCharge,
        amountAlreadyPaid: advanceAmount,
      });

      // Lock every requested Available balance before evaluating the basket. The
      // movement writer uses these exact advisory keys, including for missing
      // balance rows, so the reservation decision and its later ledger writes
      // observe one serialized stock state.
      const availabilityLockKeys = input.lines
        .map((line) => `balance:${balanceKey(line.stockItemId, store.id, "AVAILABLE")}`)
        .sort();
      for (const lockKey of availabilityLockKeys) {
        await transaction.$executeRaw(
          Prisma.sql`SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))`,
        );
      }

      const availableRows = await transaction.inventoryBalance.findMany({
        where: {
          storeId: store.id,
          bucket: "AVAILABLE",
          stockItemId: { in: input.lines.map((line) => line.stockItemId) },
        },
        select: { stockItemId: true, quantity: true },
      });
      const availableByStockItemId = new Map(
        availableRows.map((row) => [row.stockItemId, row.quantity]),
      );
      const allLinesAvailable = canReserveWholeOrder(
        input.lines.map((line) => ({
          requested: line.quantity,
          available: availableByStockItemId.get(line.stockItemId) ?? 0,
        })),
      );
      if (isCounterSale && !allLinesAvailable) {
        const shortLine = input.lines.find(
          (line) => (availableByStockItemId.get(line.stockItemId) ?? 0) < line.quantity,
        )!;
        const shortItem = stockItemById.get(shortLine.stockItemId)!;
        throw new ApplicationError(
          "PRECONDITION_FAILED",
          `Insufficient Available stock for ${shortItem.sku} to complete a counter sale.`,
        );
      }

      const defaultLineStatus = isCounterSale
        ? OrderLineStatus.DELIVERED
        : allLinesAvailable
          ? OrderLineStatus.PENDING
          : OrderLineStatus.PRE_ORDER;
      const linePlans = input.lines.map((requestedLine, index) => ({
        requestedLine,
        item: stockItemById.get(requestedLine.stockItemId)!,
        pricedLine: pricing.lines[index]!,
        status: defaultLineStatus,
      }));

      const internalStatus = isCounterSale
        ? "DELIVERED"
        : deriveOrderStatus(
            linePlans.map((line) => ({
              status: line.status,
              quantity: line.requestedLine.quantity,
            })),
          );
      const codeSequenceKey = { storeId: store.id, kind: "ORDER" };
      const sequence = await transaction.documentSequence.upsert({
        where: { storeId_kind: codeSequenceKey },
        create: { ...codeSequenceKey, prefix: store.code, nextValue: 1 },
        update: {},
        select: { id: true, prefix: true },
      });
      const advancedSequence = await transaction.documentSequence.update({
        where: { id: sequence.id },
        data: { nextValue: { increment: 1 }, version: { increment: 1 } },
        select: { nextValue: true },
      });
      const orderCode = `${sequence.prefix}-${String(advancedSequence.nextValue - 1).padStart(6, "0")}`;

      const order = await transaction.order.create({
        data: {
          code: orderCode,
          storeId: store.id,
          idempotencyKey: input.idempotencyKey,
          createRequestHash: fingerprint,
          customerId,
          channel: input.channel as OrderChannel,
          status: internalStatus as OrderStatus,
          customerName: input.customerName,
          customerPhone: phone,
          alternatePhone,
          deliveryAddress: input.address ?? null,
          district: input.district ?? null,
          upazila: input.upazila ?? null,
          note: input.note ?? null,
          orderDate,
          holdUntil,
          subtotal: pricing.subtotal,
          lineDiscountTotal: pricing.lineDiscountTotal,
          orderDiscount: pricing.orderDiscount,
          orderDiscountKind: input.orderDiscount.kind,
          orderDiscountInput: money(input.orderDiscount.amount),
          deliveryCharge: isCounterSale ? "0.00" : money(input.deliveryCharge),
          customerCollectable: pricing.customerCollectable,
          advanceAmount: isCounterSale ? "0.00" : advanceAmount,
          inStoreCollected: isCounterSale ? pricing.customerCollectable : "0.00",
          createdById: actor.userId,
        },
      });

      const createdLines = [];
      const movements: InventoryLedgerEntry[] = [];
      for (const plan of linePlans) {
        const line = await transaction.orderLine.create({
          data: {
            orderId: order.id,
            stockItemId: plan.item.id,
            titleSnapshot: plan.item.product.title,
            skuSnapshot: plan.item.sku,
            variantSnapshot: plan.item.variantLabel,
            quantity: plan.requestedLine.quantity,
            status: plan.status,
            unitPrice: plan.pricedLine.unitPrice,
            lineDiscount: plan.pricedLine.lineDiscount,
            lineDiscountKind: plan.pricedLine.lineDiscountKind,
            lineDiscountInput: plan.pricedLine.lineDiscountInput,
            lineTotal: plan.pricedLine.lineTotal,
            historicalUnitCost: plan.item.currentCost,
          },
        });
        createdLines.push(line);

        if (isCounterSale || plan.status === OrderLineStatus.PENDING) {
          movements.push({
            stockItemId: plan.item.id,
            sourceBucket: "AVAILABLE",
            destinationBucket: isCounterSale ? "COMPLETE" : "BOOKED",
            sourceStoreId: store.id,
            destinationStoreId: store.id,
            quantity: plan.requestedLine.quantity,
            type: isCounterSale ? "COUNTER_SALE" : "ORDER_RESERVE",
            origin: "ORDER",
            referenceId: line.id,
            operationId: `order:${order.id}`,
            idempotencyKey: `order-line:${line.id}:create`,
            orderLineId: line.id,
            reason: isCounterSale ? "Counter sale" : "Order reservation",
            actorId: actor.userId,
            actorName: actor.name,
          });
        }
      }

      if (movements.length > 0) {
        await postInventoryMovementsInTransaction(transaction, {
          operationId: `order:${order.id}`,
          movements,
        });
      }

      if (isCounterSale && pricing.customerCollectable !== "0.00") {
        await transaction.inStorePayment.create({
          data: {
            orderId: order.id,
            amount: pricing.customerCollectable,
            method: input.collectionMethod as PaymentMethod,
            reference: input.collectionReference ?? null,
            actorId: actor.userId,
          },
        });
      } else if (!isCounterSale && advanceAmount !== "0.00") {
        await transaction.orderAdvancePayment.create({
          data: {
            orderId: order.id,
            amount: advanceAmount,
            method: input.collectionMethod as PaymentMethod,
            reference: input.collectionReference ?? null,
            actorId: actor.userId,
          },
        });
      }

      await transaction.orderStatusHistory.create({
        data: {
          orderId: order.id,
          fromStatus: null,
          toStatus: order.status,
          actorId: actor.userId,
          actorName: actor.name,
          reason: isCounterSale ? "Counter sale created" : "Order created",
        },
      });
      await transaction.activityLog.create({
        data: {
          userId: actor.userId,
          actorName: actor.name,
          storeId: store.id,
          action: "ORDER_CREATED",
          entityType: "Order",
          entityId: order.id,
          operationId: `order:${order.id}`,
          after: {
            code: order.code,
            channel: order.channel,
            status: order.status,
            lineCount: createdLines.length,
            customerCollectable: pricing.customerCollectable,
          },
        },
      });

      return serializeCreatedOrder({ ...order, lines: createdLines });
    },
    { maxWait: 5_000, timeout: 20_000 },
  );
}
