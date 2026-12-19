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
      "SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'OrderLine' AND column_name IN ('lineDiscountKind', 'lineDiscountInput') ORDER BY column_name",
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
      prisma.orderPaymentAssociation.create({
        data: {
          paymentId: secondPayment.id,
          consignmentId: firstConsignment.id,
          orderId: order.id,
        },
      }),
    ).rejects.toMatchObject({ code: "P2002" });
    await expect(
      prisma.orderPaymentAssociation.create({
        data: {
          paymentId: secondPayment.id,
          consignmentId: secondConsignment.id,
          orderId: order.id,
        },
      }),
    ).rejects.toMatchObject({ code: "P2002" });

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
