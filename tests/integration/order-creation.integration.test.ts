// @vitest-environment node
import { readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import type { PrismaClient } from "@prisma/client";
import {
  createOrderCommand,
  type CreateOrderInput,
} from "@/modules/orders/application/create-order";
import { importCourierPaymentCommand } from "@/modules/courier-payments/application/import-courier-payment";
import { verifyCourierPaymentCommand } from "@/modules/courier-payments/application/verify-courier-payment";
import type { RequestActor } from "@/modules/identity-access/infrastructure/request-actor";
import { closeDatabaseConnections, getPrisma } from "@/shared/infrastructure/database";

const migrationsPath = resolve(process.cwd(), "prisma/migrations");
let database: PGlite | undefined;
let socketServer: PGLiteSocketServer | undefined;
let prisma: PrismaClient;
let fixtureNumber = 0;

async function seedStoreAndStockItems(quantities: readonly number[]) {
  fixtureNumber += 1;
  const storeId = `integration-store-${fixtureNumber}`;
  const actorId = `integration-actor-${fixtureNumber}`;
  const now = new Date();

  await prisma.store.create({
    data: { id: storeId, code: `T${fixtureNumber}`, name: "Integration Store" },
  });
  await prisma.user.create({
    data: {
      id: actorId,
      name: "Integration Tester",
      email: `integration-${fixtureNumber}@example.test`,
    },
  });

  const stockItemIds: string[] = [];
  for (const [index, quantity] of quantities.entries()) {
    const productId = `integration-product-${fixtureNumber}-${index + 1}`;
    const stockItemId = `integration-stock-${fixtureNumber}-${index + 1}`;
    stockItemIds.push(stockItemId);
    await prisma.product.create({
      data: {
        id: productId,
        title: `Test product ${index + 1}`,
        slug: `integration-product-${fixtureNumber}-${index + 1}`,
        updatedAt: now,
      },
    });
    await prisma.stockItem.create({
      data: {
        id: stockItemId,
        productId,
        sku: `INT-${fixtureNumber}-${index + 1}`,
        price: "125.00",
        currentCost: "50.00",
      },
    });
    await prisma.inventoryBalance.create({
      data: {
        id: `integration-balance-${fixtureNumber}-${index + 1}`,
        stockItemId,
        storeId,
        bucket: "AVAILABLE",
        quantity,
      },
    });
  }

  const actor: RequestActor = {
    userId: actorId,
    name: "Integration Tester",
    email: `integration-${fixtureNumber}@example.test`,
    primaryStoreId: storeId,
    isAdministrator: true,
    permissions: new Set(),
    accessibleStoreIds: new Set([storeId]),
    activeStoreIds: new Set([storeId]),
  };

  return { actor, storeId, stockItemIds };
}

async function seedStoreAndStock(quantity: number) {
  const seeded = await seedStoreAndStockItems([quantity]);
  return { ...seeded, stockItemId: seeded.stockItemIds[0]! };
}

function deliveryOrder(
  storeId: string,
  stockItemId: string,
  idempotencyKey: string,
): CreateOrderInput {
  return {
    storeId,
    idempotencyKey,
    customerName: "Integration Customer",
    address: "123 Test Road",
    district: "Bogura",
    channel: "FACEBOOK",
    lines: [{ stockItemId, quantity: 2, lineDiscount: "10.00" }],
    orderDiscount: { kind: "FIXED", amount: "5.00" },
    deliveryCharge: "60.00",
    advanceAmount: "25.00",
    collectionMethod: "BKASH",
    collectionReference: "test-reference",
  };
}

beforeAll(async () => {
  database = new PGlite();
  const migrationDirectories = (await readdir(migrationsPath, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  for (const directory of migrationDirectories) {
    const migration = await readFile(resolve(migrationsPath, directory, "migration.sql"), "utf8");
    await database.exec(migration);
  }

  socketServer = new PGLiteSocketServer({
    db: database,
    host: "127.0.0.1",
    port: 0,
    maxConnections: 8,
  });
  await socketServer.start();
  process.env.DATABASE_URL = `postgresql://postgres:postgres@${socketServer.getServerConn()}/postgres?schema=public`;
  process.env.DATABASE_POOL_MAX = "4";

  prisma = getPrisma();
  await prisma.$connect();
}, 30_000);

afterAll(async () => {
  await closeDatabaseConnections();
  await socketServer?.stop();
  await database?.close();
});

describe("PostgreSQL migration and order creation", () => {
  it("applies the initial migration and installs database-level invariants", async () => {
    const tableRows = await database!.query<{ tablename: string }>(
      "SELECT tablename FROM pg_tables WHERE schemaname = 'public'",
    );
    const checkRows = await database!.query<{ conname: string }>(
      "SELECT conname FROM pg_constraint WHERE contype = 'c'",
    );
    const associationIndexes = await database!.query<{ indexname: string }>(
      "SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND indexname LIKE 'OrderPaymentAssociation_active_%'",
    );
    const discountColumns = await database!.query<{ column_name: string }>(
      "SELECT table_name, column_name FROM information_schema.columns WHERE table_schema = 'public' AND ((table_name = 'OrderLine' AND column_name IN ('lineDiscountKind', 'lineDiscountInput')) OR (table_name = 'Order' AND column_name = 'courierOtherDeductions')) ORDER BY table_name, column_name",
    );
    const constraintNames = new Set(checkRows.rows.map((row) => row.conname));

    expect(tableRows.rows).toHaveLength(86);
    expect(checkRows.rows).toHaveLength(34);
    expect(constraintNames).toContain("InventoryBalance_quantity_nonnegative_check");
    expect(constraintNames).toContain("InventoryMovement_bucket_pair_check");
    expect(constraintNames).toContain("Order_total_consistency_check");
    expect(associationIndexes.rows.map((row) => row.indexname).sort()).toEqual([
      "OrderPaymentAssociation_active_consignment_key",
      "OrderPaymentAssociation_active_order_key",
    ]);
    expect(discountColumns.rows.map((row) => row.column_name)).toEqual([
      "courierOtherDeductions",
      "lineDiscountInput",
      "lineDiscountKind",
    ]);
  });

  it("creates an order transactionally and replays an identical idempotent request", async () => {
    const { actor, storeId, stockItemId } = await seedStoreAndStock(8);
    const input = deliveryOrder(storeId, stockItemId, "create-order-001");

    const [created, replay] = await Promise.all([
      createOrderCommand(actor, input),
      createOrderCommand(actor, input),
    ]);

    expect(replay).toEqual(created);
    expect(created.code).toBe("T1-000001");
    expect(created.status).toBe("PENDING");
    expect(created.customerCollectable).toBe("295.00");
    expect(created.advanceAmount).toBe("25.00");
    expect(created.lines).toHaveLength(1);
    expect(created.lines[0]).toMatchObject({ quantity: 2, status: "PENDING", lineTotal: "240.00" });

    const [orderCount, lineCount, movementCount, paymentCount, historyCount] = await Promise.all([
      prisma.order.count({ where: { storeId, idempotencyKey: input.idempotencyKey } }),
      prisma.orderLine.count({
        where: { order: { storeId, idempotencyKey: input.idempotencyKey } },
      }),
      prisma.inventoryMovement.count({ where: { operationId: `order:${created.id}` } }),
      prisma.orderAdvancePayment.count({ where: { orderId: created.id } }),
      prisma.orderStatusHistory.count({ where: { orderId: created.id } }),
    ]);
    const [available, booked, movement, payment] = await Promise.all([
      prisma.inventoryBalance.findUniqueOrThrow({
        where: { stockItemId_storeId_bucket: { stockItemId, storeId, bucket: "AVAILABLE" } },
      }),
      prisma.inventoryBalance.findUniqueOrThrow({
        where: { stockItemId_storeId_bucket: { stockItemId, storeId, bucket: "BOOKED" } },
      }),
      prisma.inventoryMovement.findFirstOrThrow({ where: { operationId: `order:${created.id}` } }),
      prisma.orderAdvancePayment.findFirstOrThrow({ where: { orderId: created.id } }),
    ]);

    expect([orderCount, lineCount, movementCount, paymentCount, historyCount]).toEqual([
      1, 1, 1, 1, 1,
    ]);
    expect(available.quantity).toBe(6);
    expect(booked.quantity).toBe(2);
    expect(movement).toMatchObject({
      sourceBalanceAfter: 6,
      destinationBalanceAfter: 2,
      idempotencyKey: `order-line:${created.lines[0]!.id}:create`,
    });
    expect(payment.amount.toFixed(2)).toBe("25.00");
  });

  it("persists percentage line discounts separately from order discounts", async () => {
    const { actor, storeId, stockItemId } = await seedStoreAndStock(8);
    const input = deliveryOrder(storeId, stockItemId, "percent-discount-001");
    input.lines[0] = {
      ...input.lines[0]!,
      lineDiscount: { kind: "PERCENT", amount: "10.00" },
    };
    input.orderDiscount = { kind: "PERCENT", amount: "10.00" };

    const created = await createOrderCommand(actor, input);
    const persisted = await prisma.orderLine.findUniqueOrThrow({
      where: { id: created.lines[0]!.id },
    });

    expect(created.lineDiscountTotal).toBe("25.00");
    expect(created.orderDiscount).toBe("22.50");
    expect(created.customerCollectable).toBe("262.50");
    expect(created.lines[0]).toMatchObject({
      lineDiscountKind: "PERCENT",
      lineDiscountInput: "10.00",
      lineDiscount: "25.00",
      lineTotal: "225.00",
    });
    expect(persisted.lineDiscountKind).toBe("PERCENT");
    expect(persisted.lineDiscountInput.toFixed(2)).toBe("10.00");
    expect(persisted.lineDiscount.toFixed(2)).toBe("25.00");
  });

  it("makes every online line Pre-order and reserves nothing when any SKU is short", async () => {
    const { actor, storeId, stockItemIds } = await seedStoreAndStockItems([5, 1]);
    const input: CreateOrderInput = {
      storeId,
      idempotencyKey: "mixed-basket-001",
      customerName: "Mixed basket customer",
      address: "123 Test Road",
      district: "Bogura",
      channel: "FACEBOOK",
      lines: stockItemIds.map((stockItemId) => ({
        stockItemId,
        quantity: 2,
        lineDiscount: "0",
      })),
      orderDiscount: { kind: "FIXED", amount: "0" },
      deliveryCharge: "0",
      advanceAmount: "0",
      collectionMethod: "CASH",
    };

    const created = await createOrderCommand(actor, input);
    const balances = await prisma.inventoryBalance.findMany({
      where: { storeId, stockItemId: { in: stockItemIds } },
      orderBy: [{ stockItemId: "asc" }, { bucket: "asc" }],
      select: { stockItemId: true, bucket: true, quantity: true },
    });

    expect(created.status).toBe("PRE_ORDER");
    expect(created.lines.map((line) => line.status)).toEqual(["PRE_ORDER", "PRE_ORDER"]);
    expect(balances).toEqual([
      { stockItemId: stockItemIds[0], bucket: "AVAILABLE", quantity: 5 },
      { stockItemId: stockItemIds[1], bucket: "AVAILABLE", quantity: 1 },
    ]);
    expect(
      await prisma.inventoryMovement.count({ where: { operationId: `order:${created.id}` } }),
    ).toBe(0);
  });

  it("reserves every requested line when all SKUs are fully available", async () => {
    const { actor, storeId, stockItemIds } = await seedStoreAndStockItems([5, 4]);
    const input: CreateOrderInput = {
      storeId,
      idempotencyKey: "full-basket-001",
      customerName: "Available basket customer",
      address: "123 Test Road",
      district: "Bogura",
      channel: "FACEBOOK",
      lines: stockItemIds.map((stockItemId, index) => ({
        stockItemId,
        quantity: index === 0 ? 2 : 3,
        lineDiscount: "0",
      })),
      orderDiscount: { kind: "FIXED", amount: "0" },
      deliveryCharge: "0",
      advanceAmount: "0",
      collectionMethod: "CASH",
    };

    const created = await createOrderCommand(actor, input);
    const balances = await prisma.inventoryBalance.findMany({
      where: { storeId, stockItemId: { in: stockItemIds } },
      orderBy: [{ stockItemId: "asc" }, { bucket: "asc" }],
      select: { stockItemId: true, bucket: true, quantity: true },
    });

    expect(created.status).toBe("PENDING");
    expect(created.lines.map((line) => line.status)).toEqual(["PENDING", "PENDING"]);
    expect(balances).toEqual([
      { stockItemId: stockItemIds[0], bucket: "AVAILABLE", quantity: 3 },
      { stockItemId: stockItemIds[0], bucket: "BOOKED", quantity: 2 },
      { stockItemId: stockItemIds[1], bucket: "AVAILABLE", quantity: 1 },
      { stockItemId: stockItemIds[1], bucket: "BOOKED", quantity: 3 },
    ]);
    expect(
      await prisma.inventoryMovement.count({ where: { operationId: `order:${created.id}` } }),
    ).toBe(2);
  });

  it("rejects reuse of an order idempotency key with a different request", async () => {
    const { actor, storeId, stockItemId } = await seedStoreAndStock(8);
    const input = deliveryOrder(storeId, stockItemId, "create-order-002");
    await createOrderCommand(actor, input);

    await expect(
      createOrderCommand(actor, { ...input, customerName: "Different Customer" }),
    ).rejects.toMatchObject({ code: "CONFLICT", status: 409 });
    expect(await prisma.order.count({ where: { storeId } })).toBe(1);
  });

  it("imports payout rows by exact consignment key and blocks active double settlement", async () => {
    const { actor, storeId, stockItemId } = await seedStoreAndStock(4);
    const order = await createOrderCommand(
      actor,
      deliveryOrder(storeId, stockItemId, "payout-workflow-order-001"),
    );
    const account = await prisma.courierAccount.create({
      data: {
        name: "Payout Workflow Courier",
        provider: "STEADFAST",
        active: true,
        capabilities: {},
      },
    });
    await prisma.courierConsignment.create({
      data: {
        orderId: order.id,
        courierAccountId: account.id,
        providerConsignmentId: "SFD-WORKFLOW-001",
        stableReference: "payout-workflow-consignment-001",
        status: "DELIVERED",
      },
    });
    const input = {
      courierAccountId: account.id,
      providerPaymentId: "payout-workflow-001",
      paymentDate: "2026-12-19T12:00:00.000Z",
      providerStatus: "paid",
      rows: [
        {
          consignmentId: "SFD-WORKFLOW-001",
          collectedAmount: "900.00",
          codCharge: "10.00",
          deliveryCharge: "50.00",
          otherDeductions: "5.00",
        },
        {
          consignmentId: "SFD-UNKNOWN-001",
          collectedAmount: "100.00",
          codCharge: "0.00",
          deliveryCharge: "0.00",
          otherDeductions: "0.00",
        },
      ],
    };

    const imported = await importCourierPaymentCommand(actor, input);
    const replay = await importCourierPaymentCommand(actor, input);
    const persistedOrder = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });

    expect(replay).toEqual(imported);
    expect(imported).toMatchObject({
      provider: "STEADFAST",
      batchCollectedAmount: "1000.00",
      batchCharges: "65.00",
      reportedPayoutAmount: "935.00",
      matchedCount: 1,
      unmatchedCount: 1,
    });
    expect(imported.associations[0]).toMatchObject({
      orderId: order.id,
      collectedAmount: "900.00",
      receivedAmount: "835.00",
    });
    expect(persistedOrder).toMatchObject({
      settlementStatus: "IN_PAYMENT",
      courierFinancialComplete: true,
    });
    expect(persistedOrder.courierCollected?.toFixed(2)).toBe("900.00");
    expect(persistedOrder.codCharge?.toFixed(2)).toBe("10.00");
    expect(persistedOrder.courierDeliveryCharge?.toFixed(2)).toBe("50.00");
    expect(persistedOrder.courierOtherDeductions?.toFixed(2)).toBe("5.00");

    await expect(
      verifyCourierPaymentCommand(actor, imported.id, { receivedAmount: "930.00" }),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR", status: 400 });
    const verified = await verifyCourierPaymentCommand(actor, imported.id, {
      receivedAmount: "930.00",
      correctionReason: "A documented bank adjustment changed the payout.",
    });
    expect(verified).toMatchObject({
      verified: true,
      reportedPayoutAmount: "935.00",
      correctedReceivedAmount: "930.00",
    });
    await expect(
      verifyCourierPaymentCommand(actor, imported.id, { receivedAmount: "930.00" }),
    ).resolves.toMatchObject({ verified: true, correctedReceivedAmount: "930.00" });
    expect(
      await prisma.order.findUniqueOrThrow({
        where: { id: order.id },
        select: { settlementStatus: true },
      }),
    ).toEqual({ settlementStatus: "SETTLED" });
    expect(await prisma.activityLog.count({ where: { entityId: imported.id } })).toBe(2);
    await expect(
      verifyCourierPaymentCommand(actor, imported.id, { receivedAmount: "935.00" }),
    ).rejects.toMatchObject({ code: "CONFLICT", status: 409 });

    await expect(
      importCourierPaymentCommand(actor, {
        ...input,
        providerPaymentId: "payout-workflow-duplicate-001",
        rows: [input.rows[0]],
      }),
    ).rejects.toMatchObject({ code: "CONFLICT", status: 409 });
  });

  it("enforces store scope before recording a matching payout", async () => {
    const { actor, storeId, stockItemId } = await seedStoreAndStock(4);
    const order = await createOrderCommand(
      actor,
      deliveryOrder(storeId, stockItemId, "payout-scope-order-001"),
    );
    const account = await prisma.courierAccount.create({
      data: {
        name: "Scoped Payout Courier",
        provider: "STEADFAST",
        active: true,
        capabilities: {},
      },
    });
    await prisma.courierConsignment.create({
      data: {
        orderId: order.id,
        courierAccountId: account.id,
        providerConsignmentId: "SFD-SCOPE-001",
        stableReference: "payout-scope-consignment-001",
      },
    });
    const restrictedActor = {
      ...actor,
      isAdministrator: false,
      permissions: new Set(["payments.sync", "payments.match"] as const),
      accessibleStoreIds: new Set<string>(),
    };

    await expect(
      importCourierPaymentCommand(restrictedActor, {
        courierAccountId: account.id,
        providerPaymentId: "payout-scope-001",
        rows: [
          {
            consignmentId: "SFD-SCOPE-001",
            collectedAmount: "250.00",
            codCharge: "0.00",
            deliveryCharge: "0.00",
            otherDeductions: "0.00",
          },
        ],
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });
    expect(await prisma.courierPayment.count({ where: { courierAccountId: account.id } })).toBe(0);
  });

  it("serializes concurrent payout imports for one active consignment", async () => {
    const { actor, storeId, stockItemId } = await seedStoreAndStock(4);
    const order = await createOrderCommand(
      actor,
      deliveryOrder(storeId, stockItemId, "payout-concurrency-order-001"),
    );
    const account = await prisma.courierAccount.create({
      data: {
        name: "Concurrent Payout Courier",
        provider: "STEADFAST",
        active: true,
        capabilities: {},
      },
    });
    await prisma.courierConsignment.create({
      data: {
        orderId: order.id,
        courierAccountId: account.id,
        providerConsignmentId: "SFD-CONCURRENT-001",
        stableReference: "payout-concurrency-consignment-001",
      },
    });
    const makeInput = (providerPaymentId: string) => ({
      courierAccountId: account.id,
      providerPaymentId,
      rows: [
        {
          consignmentId: "SFD-CONCURRENT-001",
          collectedAmount: "250.00",
          codCharge: "0.00",
          deliveryCharge: "0.00",
          otherDeductions: "0.00",
        },
      ],
    });
    const results = await Promise.allSettled([
      importCourierPaymentCommand(actor, makeInput("concurrent-payout-001")),
      importCourierPaymentCommand(actor, makeInput("concurrent-payout-002")),
    ]);

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    const rejected = results.find((result) => result.status === "rejected");
    expect(rejected).toBeDefined();
    if (rejected?.status === "rejected") {
      expect(rejected.reason).toMatchObject({ code: "CONFLICT", status: 409 });
    }
    expect(
      await prisma.orderPaymentAssociation.count({
        where: { orderId: order.id, active: true },
      }),
    ).toBe(1);
    expect(await prisma.courierPayment.count({ where: { courierAccountId: account.id } })).toBe(1);
  });

  it("prevents active consignment and order settlements from being duplicated", async () => {
    const { actor, storeId, stockItemId } = await seedStoreAndStock(4);
    const order = await createOrderCommand(
      actor,
      deliveryOrder(storeId, stockItemId, "payout-order-001"),
    );
    const account = await prisma.courierAccount.create({
      data: {
        name: "Integration Courier",
        provider: "STEADFAST",
        active: true,
        capabilities: {},
      },
    });
    const [firstPayment, secondPayment] = await Promise.all([
      prisma.courierPayment.create({
        data: { courierAccountId: account.id, providerPaymentId: "payout-one" },
      }),
      prisma.courierPayment.create({
        data: { courierAccountId: account.id, providerPaymentId: "payout-two" },
      }),
    ]);
    const [firstConsignment, secondConsignment] = await Promise.all([
      prisma.courierConsignment.create({
        data: {
          orderId: order.id,
          courierAccountId: account.id,
          providerConsignmentId: "SFD-SETTLEMENT-1",
          stableReference: "integration-settlement-1",
        },
      }),
      prisma.courierConsignment.create({
        data: {
          orderId: order.id,
          courierAccountId: account.id,
          providerConsignmentId: "SFD-SETTLEMENT-2",
          stableReference: "integration-settlement-2",
        },
      }),
    ]);

    const activeAssociation = await prisma.orderPaymentAssociation.create({
      data: {
        paymentId: firstPayment.id,
        consignmentId: firstConsignment.id,
        orderId: order.id,
      },
    });
    expect(activeAssociation.active).toBe(true);
    await expect(
      database!.query(
        'INSERT INTO "OrderPaymentAssociation" ("id", "paymentId", "consignmentId", "orderId") VALUES ($1, $2, $3, $4)',
        ["duplicate-active-consignment", secondPayment.id, firstConsignment.id, order.id],
      ),
    ).rejects.toMatchObject({ code: "23505" });
    await expect(
      database!.query(
        'INSERT INTO "OrderPaymentAssociation" ("id", "paymentId", "consignmentId", "orderId") VALUES ($1, $2, $3, $4)',
        ["duplicate-active-order", secondPayment.id, secondConsignment.id, order.id],
      ),
    ).rejects.toMatchObject({ code: "23505" });

    await prisma.orderPaymentAssociation.update({
      where: { id: activeAssociation.id },
      data: { active: false },
    });
    await expect(
      prisma.orderPaymentAssociation.create({
        data: {
          paymentId: secondPayment.id,
          consignmentId: firstConsignment.id,
          orderId: order.id,
        },
      }),
    ).resolves.toMatchObject({ active: true });
  });

  it("records a counter sale as collected and refuses stock oversell", async () => {
    const { actor, storeId, stockItemId } = await seedStoreAndStock(3);
    const counterInput: CreateOrderInput = {
      storeId,
      idempotencyKey: "counter-sale-001",
      customerName: "Walk-in Customer",
      channel: "IN_STORE",
      lines: [{ stockItemId, quantity: 2, lineDiscount: "0" }],
      orderDiscount: { kind: "FIXED", amount: "0" },
      deliveryCharge: "0",
      advanceAmount: "0",
      collectionMethod: "CASH",
    };

    const sold = await createOrderCommand(actor, counterInput);
    const completed = await prisma.inventoryBalance.findUniqueOrThrow({
      where: { stockItemId_storeId_bucket: { stockItemId, storeId, bucket: "COMPLETE" } },
    });
    const payment = await prisma.inStorePayment.findFirstOrThrow({ where: { orderId: sold.id } });

    expect(sold.status).toBe("DELIVERED");
    expect(sold.customerCollectable).toBe("250.00");
    expect(completed.quantity).toBe(2);
    expect(payment.amount.toFixed(2)).toBe("250.00");

    await expect(
      createOrderCommand(actor, {
        ...counterInput,
        idempotencyKey: "counter-sale-oversell",
        lines: [{ stockItemId, quantity: 2, lineDiscount: "0" }],
      }),
    ).rejects.toMatchObject({ code: "PRECONDITION_FAILED", status: 422 });
    expect(await prisma.order.count({ where: { storeId } })).toBe(1);
  });

  it("rejects negative inventory balances at the database boundary", async () => {
    const { storeId, stockItemId } = await seedStoreAndStock(0);

    await expect(
      database!.query(
        `INSERT INTO "InventoryBalance" ("id", "stockItemId", "storeId", "bucket", "quantity", "updatedAt")
         VALUES ('negative-test', $1, $2, 'BOOKED', -1, NOW())`,
        [stockItemId, storeId],
      ),
    ).rejects.toMatchObject({ code: "23514" });
  });
});
