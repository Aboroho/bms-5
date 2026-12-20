import { randomUUID } from "node:crypto";
import { Prisma, type ExpenseType, type InventoryBucket, type OrderLineStatus, type OrderStatus, type PurchaseStatus } from "@prisma/client";
import { z } from "zod";
import { assertAuthorized } from "@/modules/identity-access/domain/policies/authorization.policy";
import type { RequestActor } from "@/modules/identity-access/infrastructure/request-actor";
import { ApplicationError } from "@/shared/application/application-error";
import { getPrisma } from "@/shared/infrastructure/database";
import { postInventoryMovementsInTransaction, type InventoryLedgerEntry } from "@/modules/inventory/application/post-inventory-movements";
import { assertOrderTransition, type InternalOrderStatus } from "@/modules/orders/domain/policies/order-status.policy";
import { deriveOrderStatus } from "@/modules/orders/domain/policies/order-status-derivation.policy";
import { assertReceiptWithinPending, pendingPurchaseQuantity } from "@/modules/purchasing/domain/policies/purchase-quantity.policy";
import { pickFromRacks, rackStockKey, validateFrozenAllocation, type RackAllocation, type RackCandidate } from "@/modules/inventory/domain/policies/rack-picking.policy";
import { validateReadyParcelConfirmation } from "@/modules/inventory/domain/policies/ready-parcel.policy";
import { validateAdjustment } from "@/modules/inventory/domain/policies/inventory-adjustment.policy";
import { normalizeBangladeshPhone } from "@/shared/utilities/bangladesh-phone";
import { parseBusinessDate } from "@/shared/utilities/business-date";

const idSchema = z.string().trim().min(1).max(128);
const moneySchema = z.string().regex(/^(?:0|[1-9]\d{0,11})(?:\.\d{1,2})?$/);
const businessDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const actionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create-product"), storeId: idSchema,
    title: z.string().trim().min(1).max(160), sku: z.string().trim().min(1).max(80),
    variant: z.string().trim().min(1).max(120), category: z.string().trim().min(1).max(100),
    price: moneySchema, cost: moneySchema, openingStock: z.number().int().min(0).max(1_000_000),
  }).strict(),
  z.object({ action: z.literal("archive-product"), storeId: idSchema, stockItemId: idSchema }).strict(),
  z.object({
    action: z.literal("create-customer"), storeId: idSchema,
    name: z.string().trim().min(1).max(160), phone: z.string().trim().min(1).max(32),
    address: z.string().trim().max(500).default(""), alternatePhone: z.string().trim().max(32).optional(),
  }).strict(),
  z.object({
    action: z.literal("create-purchase"), storeId: idSchema,
    supplier: z.string().trim().min(1).max(160), stockItemId: idSchema,
    quantity: z.number().int().positive().max(100_000), unitCost: moneySchema,
    extraCharge: moneySchema.default("0"), note: z.string().trim().max(2_000).optional(),
  }).strict(),
  z.object({
    action: z.literal("receive-purchase"), storeId: idSchema, purchaseId: idSchema,
    stockItemId: idSchema, quantity: z.number().int().positive().max(100_000),
    idempotencyKey: z.string().trim().min(8).max(128), note: z.string().trim().max(1_000).optional(),
  }).strict(),
  z.object({ action: z.literal("complete-purchase"), storeId: idSchema, purchaseId: idSchema }).strict(),
  z.object({
    action: z.literal("adjust-stock"), storeId: idSchema, stockItemId: idSchema,
    quantity: z.number().int().positive().max(100_000), kind: z.enum(["increase", "decrease", "damage", "recovery"]),
    reason: z.string().trim().min(1).max(500),
  }).strict(),
  z.object({ action: z.literal("approve-adjustment"), storeId: idSchema, adjustmentId: idSchema }).strict(),
  z.object({ action: z.literal("create-expense"), storeId: idSchema, type: z.enum(["ADVERTISEMENT", "SALARY", "PACKAGING_MATERIALS", "RENT", "OTHER"]), amount: moneySchema, expenseDate: businessDateSchema, note: z.string().trim().max(1_000).optional(), reference: z.string().trim().max(160).optional() }).strict(),
  z.object({ action: z.literal("create-rack"), storeId: idSchema, number: z.string().trim().min(1).max(40), label: z.string().trim().max(120).optional() }).strict(),
  z.object({ action: z.literal("set-rack-stock"), storeId: idSchema, rackId: idSchema, stockItemId: idSchema, quantity: z.number().int().min(0).max(1_000_000) }).strict(),
  z.object({ action: z.literal("order-action"), orderId: idSchema, command: z.enum(["confirm", "book", "dispatch", "deliver", "return", "accept-return", "damage-return", "lose-return", "cancel"]), courierName: z.string().trim().min(1).max(120).optional(), consignmentId: z.string().trim().min(1).max(160).optional() }).strict(),
  z.object({ action: z.literal("order-label"), orderId: idSchema, text: z.string().trim().min(1).max(80) }).strict(),
  z.object({ action: z.literal("ready-start"), storeId: idSchema }).strict(),
  z.object({ action: z.literal("ready-decision"), storeId: idSchema, batchId: idSchema, orderId: idSchema, decision: z.enum(["Packaged", "Skipped"]) }).strict(),
  z.object({ action: z.literal("ready-position"), storeId: idSchema, batchId: idSchema, index: z.number().int().min(0).max(100_000) }).strict(),
  z.object({ action: z.literal("ready-status"), storeId: idSchema, batchId: idSchema, status: z.enum(["PAUSED", "ACTIVE"]) }).strict(),
  z.object({ action: z.literal("ready-reset"), storeId: idSchema, batchId: idSchema, orderId: idSchema }).strict(),
  z.object({ action: z.literal("ready-confirm"), storeId: idSchema, batchId: idSchema }).strict(),
]);

type WorkflowInput = z.infer<typeof actionSchema>;

function authorize(actor: RequestActor, permission: string, storeIds: string[] = []): void {
  try {
    assertAuthorized(actor, [permission as never], storeIds);
  } catch (error) {
    const storeDenied = error instanceof Error && error.message.startsWith("FORBIDDEN_STORE:");
    throw new ApplicationError("FORBIDDEN", storeDenied ? "You do not have access to the requested store." : "You do not have permission to perform this action.");
  }
}

function conflictMessage(error: unknown): never {
  if (error instanceof ApplicationError) throw error;
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    throw new ApplicationError("CONFLICT", "A record with the same unique value already exists.");
  }
  throw error;
}

function shortCode(prefix: string): string {
  return `${prefix}-${randomUUID().replaceAll("-", "").slice(0, 10).toUpperCase()}`;
}

function activityData(actor: RequestActor, storeId: string | null, action: string, entityType: string, entityId: string, operationId: string, after: Prisma.InputJsonValue, before?: Prisma.InputJsonValue) {
  return {
    userId: actor.userId,
    actorName: actor.name,
    storeId,
    action,
    entityType,
    entityId,
    operationId,
    ...(before ? { before } : {}),
    after,
  };
}

async function createProduct(actor: RequestActor, input: Extract<WorkflowInput, { action: "create-product" }>) {
  authorize(actor, "products.create", [input.storeId]);
  if (input.openingStock > 0) authorize(actor, "inventory.adjust", [input.storeId]);
  const prisma = getPrisma();
  const slug = `${input.title.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "product"}-${randomUUID().slice(0, 8)}`;
  try {
    return await prisma.$transaction(async (transaction) => {
      const store = await transaction.store.findFirst({ where: { id: input.storeId, active: true }, select: { id: true } });
      if (!store) throw new ApplicationError("NOT_FOUND", "The selected store is not active.");
      const category = await transaction.category.upsert({ where: { name: input.category }, update: { active: true }, create: { name: input.category } });
      const product = await transaction.product.create({ data: { title: input.title, slug, categoryId: category.id } });
      const stockItem = await transaction.stockItem.create({
        data: {
          productId: product.id,
          sku: input.sku.toUpperCase(),
          variantLabel: input.variant,
          price: input.price,
          currentCost: input.cost,
        },
        select: { id: true },
      });
      let openingStockStatus: "NOT_REQUESTED" | "DRAFT" | "POSTED" = "NOT_REQUESTED";
      if (input.openingStock > 0) {
        const adjustment = await transaction.inventoryAdjustment.create({
          data: {
            code: shortCode("ADJ"),
            storeId: input.storeId,
            status: "DRAFT",
            reason: "FOUND",
            note: "Opening stock recorded during initial product setup.",
            createdById: actor.userId,
            lines: { create: { stockItemId: stockItem.id, sourceBucket: null, destinationBucket: "AVAILABLE", quantity: input.openingStock } },
          },
          include: { lines: true },
        });
        if (actor.isAdministrator || actor.permissions.has("inventory.override")) {
          await postAdjustment(transaction, actor, adjustment);
          openingStockStatus = "POSTED";
        } else {
          openingStockStatus = "DRAFT";
        }
      }
      await transaction.activityLog.create({
        data: activityData(actor, input.storeId, "PRODUCT_CREATED", "StockItem", stockItem.id, `product-create:${product.id}`, {
          productId: product.id, title: input.title, sku: input.sku.toUpperCase(), openingStock: input.openingStock, openingStockStatus,
        }),
      });
      return { id: stockItem.id, productId: product.id, openingStockStatus };
    });
  } catch (error) {
    conflictMessage(error);
  }
}

async function archiveProduct(actor: RequestActor, input: Extract<WorkflowInput, { action: "archive-product" }>) {
  authorize(actor, "products.archive", [input.storeId]);
  const prisma = getPrisma();
  const store = await prisma.store.findFirst({ where: { id: input.storeId, active: true }, select: { id: true } });
  if (!store) throw new ApplicationError("NOT_FOUND", "The selected store is not active.");
  const stockItem = await prisma.stockItem.findUnique({ where: { id: input.stockItemId }, select: { id: true, productId: true, active: true } });
  if (!stockItem || !stockItem.active) throw new ApplicationError("NOT_FOUND", "The sellable item is not active.");
  await prisma.$transaction(async (transaction) => {
    await transaction.stockItem.update({ where: { id: input.stockItemId }, data: { active: false } });
    const activeVariants = await transaction.stockItem.count({ where: { productId: stockItem.productId, active: true, id: { not: input.stockItemId } } });
    if (activeVariants === 0) {
      await transaction.product.update({ where: { id: stockItem.productId }, data: { active: false, archivedAt: new Date() } });
    }
    await transaction.activityLog.create({ data: activityData(actor, input.storeId, "PRODUCT_ARCHIVED", "StockItem", input.stockItemId, `product-archive:${input.stockItemId}:${randomUUID()}`, { productId: stockItem.productId }) });
  });
  return { id: input.stockItemId, archived: true };
}

async function createCustomer(actor: RequestActor, input: Extract<WorkflowInput, { action: "create-customer" }>) {
  authorize(actor, "customers.create", [input.storeId]);
  const phone = normalizeBangladeshPhone(input.phone);
  const alternatePhone = input.alternatePhone ? normalizeBangladeshPhone(input.alternatePhone) : null;
  try {
    return await getPrisma().$transaction(async (transaction) => {
      const customer = await transaction.customer.create({
        data: {
          name: input.name,
          phone,
          alternatePhone,
          storeLinks: { create: { storeId: input.storeId } },
          ...(input.address ? { addresses: { create: { address: input.address, district: "", phone, isDefault: true } } } : {}),
        },
        select: { id: true, name: true },
      });
      await transaction.activityLog.create({ data: activityData(actor, input.storeId, "CUSTOMER_CREATED", "Customer", customer.id, `customer:${customer.id}`, { name: customer.name, phone }) });
      return customer;
    });
  } catch (error) {
    conflictMessage(error);
  }
}

async function createPurchase(actor: RequestActor, input: Extract<WorkflowInput, { action: "create-purchase" }>) {
  authorize(actor, "purchases.create", [input.storeId]);
  const prisma = getPrisma();
  return prisma.$transaction(async (transaction) => {
    const store = await transaction.store.findFirst({ where: { id: input.storeId, active: true }, select: { id: true, code: true } });
    if (!store) throw new ApplicationError("NOT_FOUND", "The selected store is not active.");
    const stockItem = await transaction.stockItem.findFirst({ where: { id: input.stockItemId, active: true, product: { active: true, archivedAt: null } }, select: { id: true, sku: true, price: true, variantLabel: true, currentCost: true, product: { select: { title: true } } } });
    if (!stockItem) throw new ApplicationError("NOT_FOUND", "The selected sellable item is not active.");
    let supplier = await transaction.supplier.findFirst({ where: { active: true, name: { equals: input.supplier, mode: "insensitive" } }, select: { id: true } });
    if (!supplier) supplier = await transaction.supplier.create({ data: { name: input.supplier }, select: { id: true } });
    const sequenceKey = { storeId: input.storeId, kind: "PURCHASE" };
    const sequence = await transaction.documentSequence.upsert({
      where: { storeId_kind: sequenceKey },
      create: { ...sequenceKey, prefix: `PO-${store.code}`, nextValue: 1 },
      update: { prefix: `PO-${store.code}` },
      select: { id: true, prefix: true },
    });
    const advanced = await transaction.documentSequence.update({ where: { id: sequence.id }, data: { nextValue: { increment: 1 }, version: { increment: 1 } }, select: { nextValue: true } });
    const code = `${sequence.prefix}-${String(advanced.nextValue - 1).padStart(6, "0")}`;
    const purchase = await transaction.purchase.create({
      data: {
        code,
        storeId: input.storeId,
        supplierId: supplier.id,
        supplierName: input.supplier,
        status: "PENDING",
        extraCharge: input.extraCharge,
        note: input.note ?? null,
        createdById: actor.userId,
        lines: { create: { stockItemId: stockItem.id, titleSnapshot: stockItem.product.title, skuSnapshot: stockItem.sku, variantSnapshot: stockItem.variantLabel, orderedQty: input.quantity, unitCost: input.unitCost } },
      },
      include: { lines: { select: { id: true } } },
    });
    const lineId = purchase.lines[0]!.id;
    const operationId = `purchase:${purchase.id}:create`;
    await postInventoryMovementsInTransaction(transaction, {
      operationId,
      movements: [{
        stockItemId: stockItem.id,
        sourceBucket: null,
        destinationBucket: "IN_AIR",
        sourceStoreId: null,
        destinationStoreId: input.storeId,
        quantity: input.quantity,
        type: "PURCHASE_ORDER",
        origin: "PURCHASE",
        referenceId: lineId,
        operationId,
        idempotencyKey: `purchase-line:${lineId}:create`,
        purchaseLineId: lineId,
        reason: "Purchase order created",
        actorId: actor.userId,
        actorName: actor.name,
      }],
    });
    await transaction.activityLog.create({ data: activityData(actor, input.storeId, "PURCHASE_CREATED", "Purchase", purchase.id, operationId, { code, stockItemId: stockItem.id, quantity: input.quantity, unitCost: input.unitCost }) });
    return { id: purchase.id, code };
  });
}

async function receivePurchase(actor: RequestActor, input: Extract<WorkflowInput, { action: "receive-purchase" }>) {
  authorize(actor, "purchases.receive", [input.storeId]);
  const prisma = getPrisma();
  return prisma.$transaction(async (transaction) => {
    const lockKey = `purchase:${input.purchaseId}`;
    await transaction.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))`);
    const previous = await transaction.purchaseReceipt.findUnique({ where: { idempotencyKey: input.idempotencyKey }, select: { id: true, purchaseId: true, code: true } });
    if (previous) {
      if (previous.purchaseId !== input.purchaseId) throw new ApplicationError("CONFLICT", "This receipt key was already used for another purchase.");
      return { id: previous.id, code: previous.code, replayed: true };
    }
    const purchase = await transaction.purchase.findFirst({
      where: { id: input.purchaseId, storeId: input.storeId },
      select: { id: true, status: true, lines: { where: { stockItemId: input.stockItemId }, select: { id: true, stockItemId: true, orderedQty: true, receivedQty: true, lostQty: true, unitCost: true } } },
    });
    if (!purchase) throw new ApplicationError("NOT_FOUND", "Purchase not found in this store.");
    if (purchase.status === "CANCELLED" || purchase.status === "COMPLETE") throw new ApplicationError("PRECONDITION_FAILED", "This purchase is closed to receipts.");
    const line = purchase.lines[0];
    if (!line) throw new ApplicationError("NOT_FOUND", "The selected sellable item is not on this purchase.");
    try {
      assertReceiptWithinPending({ ordered: line.orderedQty, received: line.receivedQty, lost: line.lostQty }, input.quantity);
    } catch (error) {
      throw new ApplicationError("PRECONDITION_FAILED", error instanceof Error ? error.message : "Receipt quantity is invalid.");
    }
    const receipt = await transaction.purchaseReceipt.create({ data: { code: shortCode("PR"), purchaseId: purchase.id, createdById: actor.userId, idempotencyKey: input.idempotencyKey, note: input.note ?? null } });
    const receiptLine = await transaction.purchaseReceiptLine.create({ data: { receiptId: receipt.id, purchaseLineId: line.id, receivedQty: input.quantity, unitCost: line.unitCost } });
    const operationId = `purchase-receipt:${receipt.id}`;
    await postInventoryMovementsInTransaction(transaction, {
      operationId,
      movements: [{
        stockItemId: line.stockItemId,
        sourceBucket: "IN_AIR",
        destinationBucket: "AVAILABLE",
        sourceStoreId: input.storeId,
        destinationStoreId: input.storeId,
        quantity: input.quantity,
        type: "PURCHASE_RECEIPT",
        origin: "PURCHASE",
        referenceId: receiptLine.id,
        operationId,
        idempotencyKey: `receipt-line:${receiptLine.id}:receive`,
        purchaseLineId: line.id,
        purchaseReceiptLineId: receiptLine.id,
        reason: "Purchase receipt",
        actorId: actor.userId,
        actorName: actor.name,
      }],
    });
    const updatedLine = await transaction.purchaseLine.update({ where: { id: line.id }, data: { receivedQty: { increment: input.quantity } }, select: { orderedQty: true, receivedQty: true, lostQty: true } });
    const pending = pendingPurchaseQuantity({ ordered: updatedLine.orderedQty, received: updatedLine.receivedQty, lost: updatedLine.lostQty });
    const progressed = updatedLine.receivedQty + updatedLine.lostQty > 0;
    const nextStatus: PurchaseStatus = pending === 0 ? "COMPLETE" : progressed ? "PARTIALLY_RECEIVED" : "PENDING";
    await transaction.purchase.update({ where: { id: purchase.id }, data: { status: nextStatus, completedAt: nextStatus === "COMPLETE" ? new Date() : null, version: { increment: 1 } } });
    await transaction.stockItem.update({ where: { id: line.stockItemId }, data: { currentCost: line.unitCost } });
    await transaction.activityLog.create({ data: activityData(actor, input.storeId, "PURCHASE_RECEIVED", "PurchaseReceipt", receipt.id, operationId, { purchaseId: purchase.id, stockItemId: line.stockItemId, quantity: input.quantity }) });
    return { id: receipt.id, code: receipt.code, replayed: false };
  }, { maxWait: 5_000, timeout: 20_000 });
}

async function completePurchase(actor: RequestActor, input: Extract<WorkflowInput, { action: "complete-purchase" }>) {
  authorize(actor, "purchases.complete", [input.storeId]);
  const prisma = getPrisma();
  return prisma.$transaction(async (transaction) => {
    const lockKey = `purchase:${input.purchaseId}`;
    await transaction.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))`);
    const purchase = await transaction.purchase.findFirst({ where: { id: input.purchaseId, storeId: input.storeId }, select: { id: true, code: true, status: true, lines: { select: { id: true, stockItemId: true, orderedQty: true, receivedQty: true, lostQty: true } } } });
    if (!purchase) throw new ApplicationError("NOT_FOUND", "Purchase not found in this store.");
    if (purchase.status === "COMPLETE") return { id: purchase.id, status: "COMPLETE", replayed: true };
    if (purchase.status === "CANCELLED") throw new ApplicationError("PRECONDITION_FAILED", "Cancelled purchases cannot be completed.");
    const movements: InventoryLedgerEntry[] = [];
    for (const line of purchase.lines) {
      const pending = pendingPurchaseQuantity({ ordered: line.orderedQty, received: line.receivedQty, lost: line.lostQty });
      if (pending > 0) movements.push({
        stockItemId: line.stockItemId,
        sourceBucket: "IN_AIR",
        destinationBucket: "LOST_IN_AIR",
        sourceStoreId: input.storeId,
        destinationStoreId: input.storeId,
        quantity: pending,
        type: "PURCHASE_LOST",
        origin: "PURCHASE",
        referenceId: line.id,
        operationId: `purchase:${purchase.id}:complete`,
        idempotencyKey: `purchase-line:${line.id}:complete`,
        purchaseLineId: line.id,
        reason: "Unreceived purchase quantity closed as lost in air",
        actorId: actor.userId,
        actorName: actor.name,
      });
    }
    if (movements.length) await postInventoryMovementsInTransaction(transaction, { operationId: `purchase:${purchase.id}:complete`, movements });
    for (const line of purchase.lines) {
      const pending = pendingPurchaseQuantity({ ordered: line.orderedQty, received: line.receivedQty, lost: line.lostQty });
      if (pending > 0) await transaction.purchaseLine.update({ where: { id: line.id }, data: { lostQty: { increment: pending } } });
    }
    await transaction.purchase.update({ where: { id: purchase.id }, data: { status: "COMPLETE", completedAt: new Date(), version: { increment: 1 } } });
    await transaction.activityLog.create({ data: activityData(actor, input.storeId, "PURCHASE_COMPLETED", "Purchase", purchase.id, `purchase:${purchase.id}:complete`, { code: purchase.code, closedAsLost: movements.reduce((sum, movement) => sum + movement.quantity, 0) }) });
    return { id: purchase.id, status: "COMPLETE", replayed: false };
  }, { maxWait: 5_000, timeout: 20_000 });
}

const adjustmentDefinition = {
  increase: { reason: "FOUND", sourceBucket: null, destinationBucket: "AVAILABLE", type: "ADJUSTMENT" },
  decrease: { reason: "LOST", sourceBucket: "AVAILABLE", destinationBucket: null, type: "ADJUSTMENT" },
  damage: { reason: "WRITE_OFF", sourceBucket: "AVAILABLE", destinationBucket: "DAMAGED", type: "DAMAGE" },
  recovery: { reason: "DAMAGE_RECOVERY", sourceBucket: "DAMAGED", destinationBucket: "AVAILABLE", type: "DAMAGE_RECOVERY" },
} as const;

type AdjustmentKind = keyof typeof adjustmentDefinition;

async function postAdjustment(transaction: Prisma.TransactionClient, actor: RequestActor, adjustment: { id: string; storeId: string; createdById: string; note: string; reason: string; lines: { id: string; stockItemId: string; sourceBucket: InventoryBucket | null; destinationBucket: InventoryBucket | null; quantity: number }[] }) {
  const permissions = new Set(actor.permissions);
  if (actor.isAdministrator) permissions.add("inventory.override");
  validateAdjustment({
    sourceBucket: adjustment.lines[0]?.sourceBucket ?? null,
    destinationBucket: adjustment.lines[0]?.destinationBucket ?? null,
    reason: adjustment.reason,
    note: adjustment.note,
    creatorId: adjustment.createdById,
    approverId: actor.userId,
    permissions,
  });
  const operationId = `adjustment:${adjustment.id}`;
  const movements: InventoryLedgerEntry[] = adjustment.lines.map((line) => ({
    stockItemId: line.stockItemId,
    sourceBucket: line.sourceBucket,
    destinationBucket: line.destinationBucket,
    sourceStoreId: line.sourceBucket ? adjustment.storeId : null,
    destinationStoreId: line.destinationBucket ? adjustment.storeId : null,
    quantity: line.quantity,
    type: line.sourceBucket === "AVAILABLE" && line.destinationBucket === "DAMAGED" ? "DAMAGE" : line.sourceBucket === "DAMAGED" ? "DAMAGE_RECOVERY" : "ADJUSTMENT",
    origin: "ADJUSTMENT",
    referenceId: line.id,
    operationId,
    idempotencyKey: `adjustment-line:${line.id}:post`,
    adjustmentLineId: line.id,
    reason: adjustment.note,
    actorId: actor.userId,
    actorName: actor.name,
  }));
  await postInventoryMovementsInTransaction(transaction, { operationId, movements });
  await transaction.inventoryAdjustment.update({ where: { id: adjustment.id }, data: { status: "POSTED", approvedById: actor.userId, postedAt: new Date(), version: { increment: 1 } } });
}

async function adjustStock(actor: RequestActor, input: Extract<WorkflowInput, { action: "adjust-stock" }>) {
  authorize(actor, "inventory.adjust", [input.storeId]);
  const definition = adjustmentDefinition[input.kind as AdjustmentKind];
  const stockItem = await getPrisma().stockItem.findFirst({ where: { id: input.stockItemId, active: true, product: { active: true, archivedAt: null } }, select: { id: true } });
  if (!stockItem) throw new ApplicationError("NOT_FOUND", "The sellable item is not active.");
  const permissions = new Set(actor.permissions);
  if (actor.isAdministrator) permissions.add("inventory.override");
  const adjustment = await getPrisma().$transaction(async (transaction) => {
    const created = await transaction.inventoryAdjustment.create({
      data: {
        code: shortCode("ADJ"),
        storeId: input.storeId,
        status: "DRAFT",
        reason: definition.reason,
        note: input.reason,
        createdById: actor.userId,
        lines: { create: { stockItemId: input.stockItemId, sourceBucket: definition.sourceBucket, destinationBucket: definition.destinationBucket, quantity: input.quantity, note: input.reason } },
      },
      include: { lines: true },
    });
    let status: "DRAFT" | "POSTED" = "DRAFT";
    if (actor.isAdministrator || permissions.has("inventory.override")) {
      await postAdjustment(transaction, actor, created);
      status = "POSTED";
    }
    await transaction.activityLog.create({ data: activityData(actor, input.storeId, status === "POSTED" ? "INVENTORY_ADJUSTMENT_POSTED" : "INVENTORY_ADJUSTMENT_SUBMITTED", "InventoryAdjustment", created.id, `adjustment:${created.id}`, { code: created.code, stockItemId: input.stockItemId, quantity: input.quantity, status }) });
    return { id: created.id, code: created.code, status };
  }, { maxWait: 5_000, timeout: 20_000 });
  return adjustment;
}

async function approveAdjustment(actor: RequestActor, input: Extract<WorkflowInput, { action: "approve-adjustment" }>) {
  authorize(actor, "inventory.adjust.approve", [input.storeId]);
  const prisma = getPrisma();
  return prisma.$transaction(async (transaction) => {
    const adjustment = await transaction.inventoryAdjustment.findFirst({ where: { id: input.adjustmentId, storeId: input.storeId }, include: { lines: true } });
    if (!adjustment) throw new ApplicationError("NOT_FOUND", "Inventory adjustment not found in this store.");
    if (adjustment.status === "POSTED") return { id: adjustment.id, status: "POSTED", replayed: true };
    if (adjustment.status !== "DRAFT") throw new ApplicationError("PRECONDITION_FAILED", "This adjustment cannot be approved.");
    try {
      await postAdjustment(transaction, actor, adjustment);
    } catch (error) {
      if (error instanceof Error && error.message.startsWith("A staff member cannot approve")) {
        throw new ApplicationError("FORBIDDEN", "The adjustment creator cannot approve their own adjustment.");
      }
      throw error;
    }
    await transaction.activityLog.create({ data: activityData(actor, input.storeId, "INVENTORY_ADJUSTMENT_POSTED", "InventoryAdjustment", adjustment.id, `adjustment:${adjustment.id}`, { code: adjustment.code, status: "POSTED" }) });
    return { id: adjustment.id, status: "POSTED", replayed: false };
  }, { maxWait: 5_000, timeout: 20_000 });
}

async function createExpense(actor: RequestActor, input: Extract<WorkflowInput, { action: "create-expense" }>) {
  authorize(actor, "expenses.create", [input.storeId]);
  let expenseDate: Date;
  try {
    expenseDate = parseBusinessDate(input.expenseDate);
  } catch {
    throw new ApplicationError("VALIDATION_ERROR", "Enter a valid expense date.");
  }
  return getPrisma().$transaction(async (transaction) => {
    const expense = await transaction.expense.create({
      data: {
        storeId: input.storeId,
        type: input.type as ExpenseType,
        amount: input.amount,
        expenseDate,
        note: input.note ?? null,
        reference: input.reference ?? null,
        createdById: actor.userId,
        updatedById: actor.userId,
      },
      select: { id: true, amount: true },
    });
    await transaction.activityLog.create({ data: activityData(actor, input.storeId, "EXPENSE_CREATED", "Expense", expense.id, `expense:${expense.id}`, { type: input.type, amount: expense.amount.toFixed(2), expenseDate: input.expenseDate }) });
    return { id: expense.id, amount: expense.amount.toFixed(2) };
  });
}

async function createRack(actor: RequestActor, input: Extract<WorkflowInput, { action: "create-rack" }>) {
  authorize(actor, "inventory.racks.manage", [input.storeId]);
  try {
    return await getPrisma().$transaction(async (transaction) => {
      const rack = await transaction.inventoryRack.create({ data: { storeId: input.storeId, number: input.number, label: input.label ?? null }, select: { id: true, number: true, label: true } });
      await transaction.activityLog.create({ data: activityData(actor, input.storeId, "RACK_CREATED", "InventoryRack", rack.id, `rack:${rack.id}`, { number: rack.number, label: rack.label }) });
      return rack;
    });
  } catch (error) {
    conflictMessage(error);
  }
}

async function setRackStock(actor: RequestActor, input: Extract<WorkflowInput, { action: "set-rack-stock" }>) {
  authorize(actor, "inventory.racks.view", [input.storeId]);
  const prisma = getPrisma();
  return prisma.$transaction(async (transaction) => {
    await lockRackStockForStore(transaction, input.storeId);
    const [rack, stockItem, availableBalance, bookedBalance, existingRacks] = await Promise.all([
      transaction.inventoryRack.findFirst({ where: { id: input.rackId, storeId: input.storeId, active: true }, select: { id: true } }),
      transaction.stockItem.findFirst({ where: { id: input.stockItemId, active: true, product: { active: true, archivedAt: null } }, select: { id: true } }),
      transaction.inventoryBalance.findUnique({ where: { stockItemId_storeId_bucket: { stockItemId: input.stockItemId, storeId: input.storeId, bucket: "AVAILABLE" } }, select: { quantity: true } }),
      transaction.inventoryBalance.findUnique({ where: { stockItemId_storeId_bucket: { stockItemId: input.stockItemId, storeId: input.storeId, bucket: "BOOKED" } }, select: { quantity: true } }),
      transaction.rackStock.findMany({ where: { stockItemId: input.stockItemId, rack: { storeId: input.storeId } }, select: { rackId: true, quantity: true, version: true } }),
    ]);
    if (!rack || !stockItem) throw new ApplicationError("NOT_FOUND", "Rack or sellable item is not active in this store.");
    const currentRackStock = existingRacks.find((row) => row.rackId === input.rackId);
    const currentQty = currentRackStock?.quantity ?? 0;
    if (input.quantity === currentQty) return { quantity: currentQty, version: currentRackStock?.version ?? 0 };
    if (input.quantity > currentQty) authorize(actor, "inventory.racks.in", [input.storeId]);
    if (input.quantity < currentQty) authorize(actor, "inventory.racks.out", [input.storeId]);
    const totalOnRacks = existingRacks.reduce((sum, row) => sum + row.quantity, 0);
    const availableAndBooked = (availableBalance?.quantity ?? 0) + (bookedBalance?.quantity ?? 0);
    if (input.quantity > currentQty && totalOnRacks - currentQty + input.quantity > availableAndBooked) {
      throw new ApplicationError("PRECONDITION_FAILED", "Rack allocation cannot exceed the store's available and booked ledger stock.");
    }
    const row = await transaction.rackStock.upsert({
      where: { rackId_stockItemId: { rackId: input.rackId, stockItemId: input.stockItemId } },
      create: { rackId: input.rackId, stockItemId: input.stockItemId, quantity: input.quantity },
      update: { quantity: input.quantity, version: { increment: 1 } },
      select: { quantity: true, version: true },
    });
    await transaction.activityLog.create({ data: activityData(actor, input.storeId, "RACK_STOCK_SET", "RackStock", `${input.rackId}:${input.stockItemId}`, `rack-stock:${input.rackId}:${input.stockItemId}:${row.version}`, { quantity: row.quantity, version: row.version }, { quantity: currentQty }) });
    return row;
  });
}

const toInternalStatus: Record<OrderStatus, InternalOrderStatus> = {
  PENDING: "PENDING", CONFIRMED: "CONFIRMED", PRE_ORDER: "PRE_ORDER", ON_HOLD: "ON_HOLD", READY_TO_DISPATCH: "READY_TO_DISPATCH", PACKAGED: "PACKAGED", DISPATCHED: "DISPATCHED", DELIVERED: "DELIVERED", RETURN_PROCESSING: "RETURN_PROCESSING", EXCHANGE_PROCESSING: "EXCHANGE_PROCESSING", RETURNED: "RETURNED", EXCHANGED: "EXCHANGED", DAMAGED: "DAMAGED", LOST: "LOST", CANCELLED: "CANCELLED", PD_PROCESSING: "PD_PROCESSING", PX_PROCESSING: "PX_PROCESSING", PARTIALLY_DELIVERED: "PARTIALLY_DELIVERED", PARTIALLY_EXCHANGED: "PARTIALLY_EXCHANGED", MIXED: "MIXED",
};

async function appendOrderHistory(transaction: Prisma.TransactionClient, actor: RequestActor, orderId: string, fromStatus: OrderStatus, toStatus: OrderStatus, reason: string) {
  await transaction.orderStatusHistory.create({ data: { orderId, fromStatus, toStatus, actorId: actor.userId, actorName: actor.name, reason } });
}

async function orderAction(actor: RequestActor, input: Extract<WorkflowInput, { action: "order-action" }>) {
  const prisma = getPrisma();
  const order = await prisma.order.findUnique({ where: { id: input.orderId }, select: { id: true, storeId: true, status: true } });
  if (!order) throw new ApplicationError("NOT_FOUND", "Order not found.");
  const permissions: Record<Extract<WorkflowInput, { action: "order-action" }>["command"], string> = {
    confirm: "orders.confirm", book: "orders.book_courier", dispatch: "orders.mark_dispatched", deliver: "returns.delivery_result", return: "returns.manage", "accept-return": "returns.outcome", "damage-return": "returns.outcome", "lose-return": "returns.outcome", cancel: "orders.cancel",
  };
  authorize(actor, permissions[input.command], [order.storeId]);
  return prisma.$transaction(async (transaction) => {
    await lockOrderWorkflow(transaction, order.id);
    const current = await transaction.order.findUnique({ where: { id: order.id }, include: { lines: { orderBy: { id: "asc" }, select: { id: true, stockItemId: true, quantity: true, status: true } }, consignments: { orderBy: [{ bookedAt: "desc" }, { id: "desc" }], take: 1, select: { id: true, status: true, bookedAt: true, courierAccountId: true } } } });
    if (!current) throw new ApplicationError("NOT_FOUND", "Order not found.");
    const from = current.status;
    const operationBase = `order:${current.id}:${input.command}`;
    if (input.command === "confirm") {
      assertOrderTransition(toInternalStatus[from], "CONFIRMED", { source: "MANUAL" });
      await transaction.order.update({ where: { id: current.id }, data: { status: "CONFIRMED", version: { increment: 1 } } });
      await transaction.orderLine.updateMany({ where: { orderId: current.id, status: "PENDING" }, data: { status: "CONFIRMED", version: { increment: 1 } } });
      await appendOrderHistory(transaction, actor, current.id, from, "CONFIRMED", "Order confirmed");
    } else if (input.command === "book") {
      if (!input.courierName || !input.consignmentId) throw new ApplicationError("VALIDATION_ERROR", "Enter the courier name and the real consignment reference supplied by that courier.");
      assertOrderTransition(toInternalStatus[from], "READY_TO_DISPATCH", { source: "COURIER_BOOKING", courierBooked: true });
      if (from !== "CONFIRMED") throw new ApplicationError("PRECONDITION_FAILED", "Only confirmed orders can be booked with a courier.");
      if (current.consignments.some((consignment) => consignment.bookedAt && consignment.status !== "CANCELLED")) throw new ApplicationError("CONFLICT", "This order already has an active courier consignment.");
      let account = await transaction.courierAccount.findFirst({ where: { provider: "MANUAL", name: input.courierName, active: true }, select: { id: true } });
      if (!account) account = await transaction.courierAccount.create({ data: { provider: "MANUAL", name: input.courierName, active: true, capabilities: { manualBooking: true } }, select: { id: true } });
      const consignment = await transaction.courierConsignment.create({ data: { orderId: current.id, courierAccountId: account.id, providerConsignmentId: input.consignmentId, stableReference: `manual:${input.consignmentId}`, status: "BOOKED", bookedAt: new Date(), metadata: { entryMode: "MANUAL" } } });
      await transaction.order.update({ where: { id: current.id }, data: { status: "READY_TO_DISPATCH", courierStatus: "BOOKED", version: { increment: 1 } } });
      await appendOrderHistory(transaction, actor, current.id, from, "READY_TO_DISPATCH", "Courier consignment recorded manually");
      await transaction.activityLog.create({ data: activityData(actor, current.storeId, "COURIER_CONSIGNMENT_RECORDED", "CourierConsignment", consignment.id, operationBase, { courier: input.courierName, consignmentId: input.consignmentId, entryMode: "MANUAL" }) });
      return { id: current.id, status: "READY_TO_DISPATCH" };
    } else if (input.command === "dispatch") {
      if (from !== "READY_TO_DISPATCH" && from !== "PACKAGED") throw new ApplicationError("PRECONDITION_FAILED", "Only courier-booked or packaged orders can be marked dispatched.");
      if (!current.consignments.some((consignment) => consignment.bookedAt && consignment.status !== "CANCELLED")) throw new ApplicationError("PRECONDITION_FAILED", "Record a courier consignment before dispatch.");
      assertOrderTransition(toInternalStatus[from], "DISPATCHED", { source: "PHYSICAL_HANDOFF", courierBooked: true });
      if (from === "READY_TO_DISPATCH") {
        const movements: InventoryLedgerEntry[] = current.lines.map((line) => ({ stockItemId: line.stockItemId, sourceBucket: "BOOKED", destinationBucket: "OUTGOING_TRANSIT", sourceStoreId: current.storeId, destinationStoreId: current.storeId, quantity: line.quantity, type: "ORDER_DISPATCH", origin: "ORDER", referenceId: line.id, operationId: operationBase, idempotencyKey: `order-line:${line.id}:dispatch`, orderLineId: line.id, reason: "Physical courier handoff", actorId: actor.userId, actorName: actor.name }));
        if (movements.length) await postInventoryMovementsInTransaction(transaction, { operationId: operationBase, movements });
      }
      await transaction.order.update({ where: { id: current.id }, data: { status: "DISPATCHED", courierStatus: "IN_TRANSIT", version: { increment: 1 } } });
      await transaction.orderLine.updateMany({ where: { orderId: current.id, status: { in: ["READY_TO_DISPATCH", "PACKAGED"] } }, data: { status: "DISPATCHED", version: { increment: 1 } } });
      if (current.consignments[0]) await transaction.courierConsignment.update({ where: { id: current.consignments[0].id }, data: { status: "IN_TRANSIT", syncedAt: new Date() } });
      await appendOrderHistory(transaction, actor, current.id, from, "DISPATCHED", "Physical courier handoff recorded");
    } else if (input.command === "deliver") {
      if (from !== "DISPATCHED") throw new ApplicationError("PRECONDITION_FAILED", "Only dispatched orders can be recorded as delivered.");
      const movements: InventoryLedgerEntry[] = current.lines.map((line) => ({ stockItemId: line.stockItemId, sourceBucket: "OUTGOING_TRANSIT", destinationBucket: "COMPLETE", sourceStoreId: current.storeId, destinationStoreId: current.storeId, quantity: line.quantity, type: "ORDER_DELIVER", origin: "ORDER", referenceId: line.id, operationId: operationBase, idempotencyKey: `order-line:${line.id}:deliver`, orderLineId: line.id, reason: "Physical delivery result recorded", actorId: actor.userId, actorName: actor.name }));
      if (movements.length) await postInventoryMovementsInTransaction(transaction, { operationId: operationBase, movements });
      await transaction.order.update({ where: { id: current.id }, data: { status: "DELIVERED", version: { increment: 1 } } });
      await transaction.orderLine.updateMany({ where: { orderId: current.id, status: "DISPATCHED" }, data: { status: "DELIVERED", version: { increment: 1 } } });
      await appendOrderHistory(transaction, actor, current.id, from, "DELIVERED", "Physical delivery result recorded");
      await transaction.orderDeliveryLog.create({ data: { orderId: current.id, action: "DELIVERED", actorId: actor.userId, actorName: actor.name } });
    } else if (input.command === "return") {
      if (from !== "DELIVERED" && from !== "DISPATCHED") throw new ApplicationError("PRECONDITION_FAILED", "Only delivered or dispatched orders can start a physical return.");
      const destination = from === "DELIVERED" ? "COMPLETE" : "OUTGOING_TRANSIT";
      const movements: InventoryLedgerEntry[] = current.lines.map((line) => ({ stockItemId: line.stockItemId, sourceBucket: destination, destinationBucket: "INCOMING_TRANSIT", sourceStoreId: current.storeId, destinationStoreId: current.storeId, quantity: line.quantity, type: from === "DELIVERED" ? "ORDER_RETURN_START" : "COURIER_RETURN_START", origin: "ORDER", referenceId: line.id, operationId: operationBase, idempotencyKey: `order-line:${line.id}:return-start`, orderLineId: line.id, reason: "Physical return initiated", actorId: actor.userId, actorName: actor.name }));
      if (movements.length) await postInventoryMovementsInTransaction(transaction, { operationId: operationBase, movements });
      for (const line of current.lines) await transaction.returnEntry.create({ data: { code: shortCode("RET"), orderLineId: line.id, quantity: line.quantity, reason: from === "DISPATCHED" ? "COURIER_RETURN" : "OTHER", expectedStoreId: current.storeId, status: "IN_TRANSIT", startedById: actor.userId, note: "Return initiated from order workflow." } });
      await transaction.order.update({ where: { id: current.id }, data: { status: "RETURN_PROCESSING", version: { increment: 1 } } });
      await transaction.orderLine.updateMany({ where: { orderId: current.id, status: { in: ["DELIVERED", "DISPATCHED"] } }, data: { status: "RETURN_PROCESSING", version: { increment: 1 } } });
      await appendOrderHistory(transaction, actor, current.id, from, "RETURN_PROCESSING", "Physical return initiated");
    } else if (input.command === "accept-return" || input.command === "damage-return" || input.command === "lose-return") {
      if (from !== "RETURN_PROCESSING") throw new ApplicationError("PRECONDITION_FAILED", "The order has no return awaiting inspection.");
      const disposition = input.command === "accept-return" ? "SELLABLE" : input.command === "damage-return" ? "DAMAGED" : "LOST";
      const lineStatus: OrderLineStatus = disposition === "SELLABLE" ? "RETURNED" : disposition;
      const destination = disposition === "SELLABLE" ? "AVAILABLE" : disposition;
      const entries = await transaction.returnEntry.findMany({ where: { orderLine: { orderId: current.id }, status: "IN_TRANSIT" }, select: { id: true, orderLineId: true, quantity: true, orderLine: { select: { stockItemId: true } } } });
      if (!entries.length) throw new ApplicationError("PRECONDITION_FAILED", "No physical return is awaiting inspection.");
      const movements: InventoryLedgerEntry[] = entries.map((entry) => ({ stockItemId: entry.orderLine.stockItemId, sourceBucket: "INCOMING_TRANSIT", destinationBucket: destination, sourceStoreId: current.storeId, destinationStoreId: current.storeId, quantity: entry.quantity, type: "RETURN_RECEIPT", origin: "ORDER", referenceId: entry.id, operationId: operationBase, idempotencyKey: `return-entry:${entry.id}:inspect`, orderLineId: entry.orderLineId, reason: `Return inspected as ${disposition.toLowerCase()}`, actorId: actor.userId, actorName: actor.name }));
      await postInventoryMovementsInTransaction(transaction, { operationId: operationBase, movements });
      for (const entry of entries) await transaction.returnEntry.update({ where: { id: entry.id }, data: { status: "RECEIVED", disposition, receivedById: actor.userId, receivedAt: new Date() } });
      await transaction.orderLine.updateMany({ where: { id: { in: entries.map((entry) => entry.orderLineId) } }, data: { status: lineStatus, version: { increment: 1 } } });
      const linesAfter = await transaction.orderLine.findMany({ where: { orderId: current.id }, select: { status: true, quantity: true } });
      const status = deriveOrderStatus(linesAfter.map((line) => ({ status: line.status as InternalOrderStatus, quantity: line.quantity }))) as OrderStatus;
      await transaction.order.update({ where: { id: current.id }, data: { status, version: { increment: 1 } } });
      await appendOrderHistory(transaction, actor, current.id, from, status, `Return received: ${disposition.toLowerCase()}`);
    } else if (input.command === "cancel") {
      if (!["PENDING", "CONFIRMED", "PRE_ORDER", "ON_HOLD"].includes(from)) throw new ApplicationError("PRECONDITION_FAILED", "This order can no longer be cancelled through the current workflow.");
      assertOrderTransition(toInternalStatus[from], "CANCELLED", { source: "MANUAL" });
      const reservedLines = current.lines.filter((line) => ["PENDING", "CONFIRMED", "ON_HOLD"].includes(line.status));
      const movements: InventoryLedgerEntry[] = reservedLines.map((line) => ({ stockItemId: line.stockItemId, sourceBucket: "BOOKED", destinationBucket: "AVAILABLE", sourceStoreId: current.storeId, destinationStoreId: current.storeId, quantity: line.quantity, type: "ORDER_RELEASE", origin: "ORDER", referenceId: line.id, operationId: operationBase, idempotencyKey: `order-line:${line.id}:cancel`, orderLineId: line.id, reason: "Order cancelled", actorId: actor.userId, actorName: actor.name }));
      if (movements.length) await postInventoryMovementsInTransaction(transaction, { operationId: operationBase, movements });
      await transaction.order.update({ where: { id: current.id }, data: { status: "CANCELLED", version: { increment: 1 } } });
      await transaction.orderLine.updateMany({ where: { orderId: current.id, status: { in: ["PENDING", "CONFIRMED", "PRE_ORDER", "ON_HOLD"] } }, data: { status: "CANCELLED", version: { increment: 1 } } });
      await appendOrderHistory(transaction, actor, current.id, from, "CANCELLED", "Order cancelled");
    }
    await transaction.orderDeliveryLog.create({ data: { orderId: current.id, action: input.command.toUpperCase().replaceAll("-", "_"), actorId: actor.userId, actorName: actor.name } });
    await transaction.activityLog.create({ data: activityData(actor, current.storeId, `ORDER_${input.command.toUpperCase().replaceAll("-", "_")}`, "Order", current.id, operationBase, { from, command: input.command }) });
    const nextStatus = input.command === "cancel" ? "CANCELLED" : input.command === "deliver" ? "DELIVERED" : input.command === "return" ? "RETURN_PROCESSING" : input.command === "dispatch" ? "DISPATCHED" : input.command === "confirm" ? "CONFIRMED" : from;
    return { id: current.id, status: nextStatus };
  }, { maxWait: 5_000, timeout: 30_000 });
}

async function addOrderLabel(actor: RequestActor, input: Extract<WorkflowInput, { action: "order-label" }>) {
  const order = await getPrisma().order.findUnique({ where: { id: input.orderId }, select: { id: true, storeId: true } });
  if (!order) throw new ApplicationError("NOT_FOUND", "Order not found.");
  authorize(actor, "orders.labels.manage", [order.storeId]);
  return getPrisma().orderLabel.create({ data: { orderId: order.id, text: input.text, type: "ATTENTION", source: "MANUAL", actorId: actor.userId, actorName: actor.name }, select: { id: true, text: true } });
}

interface FrozenAllocation extends RackAllocation { lineId: string }

async function getRackCandidates(transaction: Prisma.TransactionClient, storeId: string) {
  const rows = await transaction.rackStock.findMany({ where: { rack: { storeId, active: true }, quantity: { gt: 0 } }, select: { rackId: true, stockItemId: true, quantity: true, version: true, rack: { select: { number: true } }, stockItem: { select: { rackPendings: { where: { storeId, status: "OPEN" }, select: { id: true } } } } } });
  return rows.map((row): RackCandidate => ({ rackId: row.rackId, rackNumber: row.rack.number, stockItemId: row.stockItemId, quantity: row.quantity, version: row.version, hasPendingWork: row.stockItem.rackPendings.length > 0 }));
}

async function lockReadyParcelBatch(transaction: Prisma.TransactionClient, batchId: string) {
  await transaction.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtextextended(${`ready-parcel:${batchId}`}, 0))`);
}

async function lockOrderWorkflow(transaction: Prisma.TransactionClient, orderId: string) {
  await transaction.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtextextended(${`order-workflow:${orderId}`}, 0))`);
}

async function lockRackStockForStore(transaction: Prisma.TransactionClient, storeId: string) {
  await transaction.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtextextended(${`rack-stock:${storeId}`}, 0))`);
}

async function readyStart(actor: RequestActor, input: Extract<WorkflowInput, { action: "ready-start" }>) {
  authorize(actor, "inventory.ready_parcel.start", [input.storeId]);
  authorize(actor, "inventory.racks.view", [input.storeId]);
  return getPrisma().$transaction(async (transaction) => {
    const storeBatchLock = `ready-parcel-store:${input.storeId}`;
    await transaction.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtextextended(${storeBatchLock}, 0))`);
    const existing = await transaction.readyParcelBatch.findFirst({ where: { storeId: input.storeId, status: { in: ["ACTIVE", "PAUSED"] } }, select: { id: true } });
    if (existing) throw new ApplicationError("CONFLICT", "This store already has an active Ready Parcel batch.");
    const eligibleOrderIds = await transaction.order.findMany({
      where: { storeId: input.storeId, status: "READY_TO_DISPATCH", consignments: { some: { status: "BOOKED", bookedAt: { not: null } } } },
      orderBy: { id: "asc" },
      select: { id: true },
    });
    for (const order of eligibleOrderIds) await lockOrderWorkflow(transaction, order.id);
    const orders = await transaction.order.findMany({
      where: { id: { in: eligibleOrderIds.map((order) => order.id) }, storeId: input.storeId, status: "READY_TO_DISPATCH", consignments: { some: { status: "BOOKED", bookedAt: { not: null } } } },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { id: true, code: true, version: true, customerName: true, customerPhone: true, deliveryAddress: true, customerCollectable: true, lines: { orderBy: { id: "asc" }, select: { id: true, stockItemId: true, titleSnapshot: true, skuSnapshot: true, variantSnapshot: true, quantity: true, unitPrice: true } } },
    });
    if (!orders.length) throw new ApplicationError("PRECONDITION_FAILED", "No courier-booked orders are ready to prepare.");
    const batch = await transaction.readyParcelBatch.create({
      data: {
        code: shortCode("RP"),
        storeId: input.storeId,
        createdById: actor.userId,
        entries: {
          create: orders.map((order, index) => ({
            orderId: order.id,
            sequence: index + 1,
            orderVersion: order.version,
            orderSnapshot: {
              code: order.code,
              customerName: order.customerName,
              customerPhone: order.customerPhone,
              deliveryAddress: order.deliveryAddress,
              customerCollectable: order.customerCollectable.toFixed(2),
              lines: order.lines.map((line) => ({
                id: line.id,
                stockItemId: line.stockItemId,
                title: line.titleSnapshot,
                sku: line.skuSnapshot,
                variant: line.variantSnapshot,
                quantity: line.quantity,
                unitPrice: line.unitPrice.toFixed(2),
              })),
            },
          })),
        },
      },
    });
    await transaction.readyParcelBatchEvent.create({ data: { batchId: batch.id, action: "STARTED", actorId: actor.userId, actorName: actor.name, details: { orderCount: orders.length } } });
    return { id: batch.id, orderCount: orders.length };
  }, { maxWait: 5_000, timeout: 20_000 });
}

async function readyDecision(actor: RequestActor, input: Extract<WorkflowInput, { action: "ready-decision" }>) {
  authorize(actor, "inventory.ready_parcel.update", [input.storeId]);
  const prisma = getPrisma();
  return prisma.$transaction(async (transaction) => {
    await lockReadyParcelBatch(transaction, input.batchId);
    await lockOrderWorkflow(transaction, input.orderId);
    if (input.decision !== "Skipped") await lockRackStockForStore(transaction, input.storeId);
    const batch = await transaction.readyParcelBatch.findFirst({
      where: { id: input.batchId, storeId: input.storeId, status: "ACTIVE" },
      include: {
        entries: {
          orderBy: { sequence: "asc" },
          include: {
            order: {
              select: {
                id: true,
                version: true,
                status: true,
                lines: { select: { id: true, stockItemId: true, quantity: true } },
              },
            },
          },
        },
      },
    });
    if (!batch) throw new ApplicationError("NOT_FOUND", "Active Ready Parcel batch not found.");
    const entry = batch.entries.find((candidate) => candidate.orderId === input.orderId);
    if (!entry) throw new ApplicationError("NOT_FOUND", "Order is not part of this batch.");
    if (input.decision === "Skipped") {
      if (entry.frozenAt) throw new ApplicationError("CONFLICT", "Reset the frozen pick explicitly before skipping this order.");
      await transaction.readyParcelBatchOrder.update({ where: { id: entry.id }, data: { decision: "SKIPPED", frozenAllocations: Prisma.DbNull, frozenAt: null } });
    } else {
      if (entry.order.status !== "READY_TO_DISPATCH") throw new ApplicationError("PRECONDITION_FAILED", "Order status changed after the batch started.");
      const candidates = await getRackCandidates(transaction, input.storeId);
      const frozenByKey = new Map<string, number>();
      for (const other of batch.entries) {
        if (other.id === entry.id || !Array.isArray(other.frozenAllocations)) continue;
        for (const item of other.frozenAllocations as unknown as FrozenAllocation[]) {
          const key = rackStockKey(item.rackId, item.stockItemId);
          frozenByKey.set(key, (frozenByKey.get(key) ?? 0) + item.quantity);
        }
      }
      const availableCandidates = candidates.map((candidate) => ({ ...candidate, quantity: Math.max(0, candidate.quantity - (frozenByKey.get(rackStockKey(candidate.rackId, candidate.stockItemId)) ?? 0)) }));
      const allocations: FrozenAllocation[] = [];
      for (const line of entry.order.lines) {
        try {
          const lineAllocations = pickFromRacks(line.stockItemId, line.quantity, availableCandidates);
          allocations.push(...lineAllocations.map((allocation) => ({ ...allocation, lineId: line.id })));
          for (const allocation of lineAllocations) {
            const candidate = availableCandidates.find((item) => item.rackId === allocation.rackId && item.stockItemId === allocation.stockItemId);
            if (candidate) candidate.quantity -= allocation.quantity;
          }
        } catch (error) {
          throw new ApplicationError("PRECONDITION_FAILED", error instanceof Error ? error.message : "Rack stock is insufficient for this order.");
        }
      }
      const updated = await transaction.readyParcelBatchOrder.update({ where: { id: entry.id }, data: { decision: "PACKAGED", frozenAllocations: allocations as unknown as Prisma.InputJsonValue, frozenAt: new Date(), orderVersion: entry.order.version } });
      void updated;
    }
    const updatedEntries = await transaction.readyParcelBatchOrder.findMany({ where: { batchId: batch.id }, orderBy: { sequence: "asc" }, select: { id: true, decision: true, sequence: true } });
    const next = updatedEntries.find((item) => item.decision === "UNPROCESSED");
    await transaction.readyParcelBatch.update({ where: { id: batch.id }, data: { currentPosition: next ? next.sequence - 1 : Math.max(0, batch.entries.findIndex((item) => item.id === entry.id)) } });
    await transaction.readyParcelBatchEvent.create({ data: { batchId: batch.id, orderId: entry.orderId, action: input.decision.toUpperCase(), actorId: actor.userId, actorName: actor.name } });
    return { id: entry.id, decision: input.decision };
  }, { maxWait: 5_000, timeout: 20_000 });
}

async function readyPosition(actor: RequestActor, input: Extract<WorkflowInput, { action: "ready-position" }>) {
  authorize(actor, "inventory.ready_parcel.update", [input.storeId]);
  const prisma = getPrisma();
  return prisma.$transaction(async (transaction) => {
    await lockReadyParcelBatch(transaction, input.batchId);
    const batch = await transaction.readyParcelBatch.findFirst({ where: { id: input.batchId, storeId: input.storeId, status: { in: ["ACTIVE", "PAUSED"] } }, include: { entries: { orderBy: { sequence: "asc" }, select: { sequence: true, decision: true } } } });
    if (!batch || input.index >= batch.entries.length) throw new ApplicationError("NOT_FOUND", "Ready Parcel order position is unavailable.");
    await transaction.readyParcelBatch.update({ where: { id: batch.id }, data: { currentPosition: input.index } });
    return { currentPosition: input.index };
  });
}

async function readyStatus(actor: RequestActor, input: Extract<WorkflowInput, { action: "ready-status" }>) {
  authorize(actor, "inventory.ready_parcel.update", [input.storeId]);
  const prisma = getPrisma();
  return prisma.$transaction(async (transaction) => {
    await lockReadyParcelBatch(transaction, input.batchId);
    const batch = await transaction.readyParcelBatch.findFirst({ where: { id: input.batchId, storeId: input.storeId, status: { in: ["ACTIVE", "PAUSED"] } }, select: { id: true, status: true } });
    if (!batch) throw new ApplicationError("NOT_FOUND", "Ready Parcel batch not found.");
    if (batch.status === input.status) return { id: batch.id, status: batch.status };
    await transaction.readyParcelBatch.update({ where: { id: batch.id }, data: { status: input.status } });
    await transaction.readyParcelBatchEvent.create({ data: { batchId: batch.id, action: input.status, actorId: actor.userId, actorName: actor.name } });
    return { id: batch.id, status: input.status };
  });
}

async function readyReset(actor: RequestActor, input: Extract<WorkflowInput, { action: "ready-reset" }>) {
  authorize(actor, "inventory.ready_parcel.update", [input.storeId]);
  const prisma = getPrisma();
  return prisma.$transaction(async (transaction) => {
    await lockReadyParcelBatch(transaction, input.batchId);
    const batch = await transaction.readyParcelBatch.findFirst({ where: { id: input.batchId, storeId: input.storeId, status: { in: ["ACTIVE", "PAUSED"] } }, select: { id: true } });
    if (!batch) throw new ApplicationError("NOT_FOUND", "Ready Parcel batch not found.");
    const entry = await transaction.readyParcelBatchOrder.findFirst({ where: { batchId: batch.id, orderId: input.orderId }, select: { id: true, decision: true, frozenAt: true } });
    if (!entry || (!entry.frozenAt && entry.decision !== "SKIPPED")) throw new ApplicationError("PRECONDITION_FAILED", "This order has no frozen pick or skipped decision to reset.");
    await transaction.readyParcelBatchOrder.update({ where: { id: entry.id }, data: { decision: "UNPROCESSED", frozenAllocations: Prisma.DbNull, frozenAt: null } });
    await transaction.readyParcelBatchEvent.create({ data: { batchId: batch.id, orderId: input.orderId, action: "PICK_RESET", actorId: actor.userId, actorName: actor.name } });
    return { id: entry.id, reset: true };
  });
}

async function readyConfirm(actor: RequestActor, input: Extract<WorkflowInput, { action: "ready-confirm" }>) {
  authorize(actor, "inventory.ready_parcel.confirm", [input.storeId]);
  const prisma = getPrisma();
  return prisma.$transaction(async (transaction) => {
    await lockReadyParcelBatch(transaction, input.batchId);
    const entries = await transaction.readyParcelBatchOrder.findMany({
      where: { batch: { id: input.batchId, storeId: input.storeId, status: "ACTIVE" } },
      orderBy: { orderId: "asc" },
      select: { orderId: true },
    });
    for (const entry of entries) await lockOrderWorkflow(transaction, entry.orderId);
    await lockRackStockForStore(transaction, input.storeId);
    const batch = await transaction.readyParcelBatch.findFirst({
      where: { id: input.batchId, storeId: input.storeId, status: "ACTIVE" },
      include: {
        entries: {
          orderBy: { sequence: "asc" },
          include: {
            order: {
              include: {
                lines: { orderBy: { id: "asc" } },
                consignments: {
                  where: { status: "BOOKED", bookedAt: { not: null } },
                  take: 1,
                  select: { id: true },
                },
              },
            },
          },
        },
      },
    });
    if (!batch) throw new ApplicationError("NOT_FOUND", "Active Ready Parcel batch not found.");
    try {
      validateReadyParcelConfirmation(batch.entries.map((entry) => ({ internalStatus: entry.order.status, courierBooked: entry.order.consignments.length > 0, decision: entry.decision, frozenAllocationCount: Array.isArray(entry.frozenAllocations) ? entry.frozenAllocations.length : 0 })));
    } catch (error) {
      throw new ApplicationError("PRECONDITION_FAILED", error instanceof Error ? error.message : "The batch cannot be confirmed.");
    }
    const rackStockRows = await transaction.rackStock.findMany({ where: { rack: { storeId: input.storeId, active: true } }, select: { rackId: true, stockItemId: true, quantity: true, version: true, rack: { select: { number: true } } } });
    const versions = new Map(rackStockRows.map((row) => [rackStockKey(row.rackId, row.stockItemId), row.version]));
    const quantities = new Map(rackStockRows.map((row) => [rackStockKey(row.rackId, row.stockItemId), row.quantity]));
    const packed = batch.entries.filter((entry) => entry.decision === "PACKAGED");
    const allocatedByRack = new Map<string, number>();
    for (const entry of packed) {
      const allocations = entry.frozenAllocations as unknown as FrozenAllocation[];
      validateFrozenAllocation(allocations, versions, quantities);
      for (const allocation of allocations) {
        const key = rackStockKey(allocation.rackId, allocation.stockItemId);
        allocatedByRack.set(key, (allocatedByRack.get(key) ?? 0) + allocation.quantity);
      }
      if (entry.order.version !== entry.orderVersion || entry.order.status !== "READY_TO_DISPATCH" || entry.order.consignments.length === 0) {
        throw new ApplicationError("CONFLICT", `Order ${entry.order.code} changed after its pick was frozen.`);
      }
    }
    for (const [key, quantity] of allocatedByRack) {
      if (quantity > (quantities.get(key) ?? 0)) throw new ApplicationError("CONFLICT", "Rack quantities changed after picks were frozen.");
      const [rackId, stockItemId] = JSON.parse(key) as [string, string];
      const row = rackStockRows.find((item) => item.rackId === rackId && item.stockItemId === stockItemId)!;
      const allocations = packed.flatMap((entry) => entry.frozenAllocations as unknown as FrozenAllocation[]).filter((allocation) => allocation.rackId === rackId && allocation.stockItemId === stockItemId);
      const expectedVersion = allocations[0]?.expectedVersion;
      if (allocations.some((allocation) => allocation.expectedVersion !== expectedVersion) || row.version !== expectedVersion) {
        throw new ApplicationError("CONFLICT", `Rack ${row.rack.number} changed after picks were frozen.`);
      }
      await transaction.rackStock.update({ where: { rackId_stockItemId: { rackId, stockItemId } }, data: { quantity: { decrement: quantity }, version: { increment: 1 } } });
    }
    const movements: InventoryLedgerEntry[] = [];
    for (const entry of packed) {
      for (const line of entry.order.lines) {
        assertOrderTransition(toInternalStatus[entry.order.status], "PACKAGED", { source: "READY_PARCEL" });
        movements.push({ stockItemId: line.stockItemId, sourceBucket: "BOOKED", destinationBucket: "OUTGOING_TRANSIT", sourceStoreId: input.storeId, destinationStoreId: input.storeId, quantity: line.quantity, type: "ORDER_DISPATCH", origin: "ORDER", referenceId: line.id, operationId: `ready-parcel:${batch.id}`, idempotencyKey: `ready-parcel:${batch.id}:order-line:${line.id}`, orderLineId: line.id, reason: "Ready Parcel pick confirmed", actorId: actor.userId, actorName: actor.name });
      }
    }
    if (movements.length) await postInventoryMovementsInTransaction(transaction, { operationId: `ready-parcel:${batch.id}`, movements });
    for (const entry of packed) {
      await transaction.order.update({ where: { id: entry.order.id }, data: { status: "PACKAGED", version: { increment: 1 } } });
      await transaction.orderLine.updateMany({ where: { orderId: entry.order.id, status: "READY_TO_DISPATCH" }, data: { status: "PACKAGED", version: { increment: 1 } } });
      await appendOrderHistory(transaction, actor, entry.order.id, "READY_TO_DISPATCH", "PACKAGED", "Ready Parcel pick confirmed");
    }
    await transaction.readyParcelBatch.update({ where: { id: batch.id }, data: { status: "COMPLETED", completedAt: new Date(), completionSnapshot: { packagedCount: packed.length, skippedCount: batch.entries.length - packed.length } } });
    await transaction.readyParcelBatchEvent.create({ data: { batchId: batch.id, action: "CONFIRMED", actorId: actor.userId, actorName: actor.name, details: { packagedCount: packed.length, skippedCount: batch.entries.length - packed.length } } });
    await transaction.activityLog.create({ data: activityData(actor, input.storeId, "READY_PARCEL_CONFIRMED", "ReadyParcelBatch", batch.id, `ready-parcel:${batch.id}`, { packagedCount: packed.length, skippedCount: batch.entries.length - packed.length }) });
    return { id: batch.id, packagedCount: packed.length, skippedCount: batch.entries.length - packed.length };
  }, { maxWait: 5_000, timeout: 30_000 });
}

export async function executeWorkspaceAction(actor: RequestActor, rawInput: unknown): Promise<unknown> {
  const input = actionSchema.parse(rawInput);
  switch (input.action) {
    case "create-product": return createProduct(actor, input as Extract<WorkflowInput, { action: "create-product" }>);
    case "archive-product": return archiveProduct(actor, input as Extract<WorkflowInput, { action: "archive-product" }>);
    case "create-customer": return createCustomer(actor, input as Extract<WorkflowInput, { action: "create-customer" }>);
    case "create-purchase": return createPurchase(actor, input as Extract<WorkflowInput, { action: "create-purchase" }>);
    case "receive-purchase": return receivePurchase(actor, input as Extract<WorkflowInput, { action: "receive-purchase" }>);
    case "complete-purchase": return completePurchase(actor, input as Extract<WorkflowInput, { action: "complete-purchase" }>);
    case "adjust-stock": return adjustStock(actor, input as Extract<WorkflowInput, { action: "adjust-stock" }>);
    case "approve-adjustment": return approveAdjustment(actor, input as Extract<WorkflowInput, { action: "approve-adjustment" }>);
    case "create-expense": return createExpense(actor, input as Extract<WorkflowInput, { action: "create-expense" }>);
    case "create-rack": return createRack(actor, input as Extract<WorkflowInput, { action: "create-rack" }>);
    case "set-rack-stock": return setRackStock(actor, input as Extract<WorkflowInput, { action: "set-rack-stock" }>);
    case "order-action": return orderAction(actor, input as Extract<WorkflowInput, { action: "order-action" }>);
    case "order-label": return addOrderLabel(actor, input as Extract<WorkflowInput, { action: "order-label" }>);
    case "ready-start": return readyStart(actor, input as Extract<WorkflowInput, { action: "ready-start" }>);
    case "ready-decision": return readyDecision(actor, input as Extract<WorkflowInput, { action: "ready-decision" }>);
    case "ready-position": return readyPosition(actor, input as Extract<WorkflowInput, { action: "ready-position" }>);
    case "ready-status": return readyStatus(actor, input as Extract<WorkflowInput, { action: "ready-status" }>);
    case "ready-reset": return readyReset(actor, input as Extract<WorkflowInput, { action: "ready-reset" }>);
    case "ready-confirm": return readyConfirm(actor, input as Extract<WorkflowInput, { action: "ready-confirm" }>);
    default: throw new ApplicationError("VALIDATION_ERROR", "Unsupported workspace operation.");
  }
}

export async function createStoreCommand(actor: RequestActor, rawInput: unknown) {
  if (!actor.isAdministrator) throw new ApplicationError("FORBIDDEN", "Only an administrator can create a store.");
  const input = z.object({ code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{2,16}$/), name: z.string().trim().min(2).max(120), type: z.enum(["STORE", "WAREHOUSE"]), address: z.string().trim().max(500).optional(), district: z.string().trim().max(100).optional() }).strict().parse(rawInput);
  try {
    return await getPrisma().$transaction(async (transaction) => {
      const store = await transaction.store.create({ data: { code: input.code, name: input.name, type: input.type, address: input.address ?? null, district: input.district ?? null, active: true } });
      await transaction.userStore.create({ data: { userId: actor.userId, storeId: store.id } });
      await transaction.user.updateMany({ where: { id: actor.userId, primaryStoreId: null }, data: { primaryStoreId: store.id } });
      await transaction.activityLog.create({ data: activityData(actor, store.id, "STORE_CREATED", "Store", store.id, `store:${store.id}`, { code: store.code, name: store.name, type: store.type }) });
      return { id: store.id, code: store.code, name: store.name, type: store.type };
    });
  } catch (error) {
    conflictMessage(error);
  }
}
