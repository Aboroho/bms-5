// @vitest-environment node
import "dotenv/config";
import { readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client as PgClient } from "pg";
import type { PrismaClient } from "@prisma/client";
import {
  createOrderCommand,
  type CreateOrderInput,
} from "@/modules/orders/application/create-order";
import { executeWorkspaceAction } from "@/modules/workspace/application/business-workflows";
import { getWorkspaceData } from "@/modules/workspace/application/workspace.service";
import { importCourierPaymentCommand } from "@/modules/courier-payments/application/import-courier-payment";
import { verifyCourierPaymentCommand } from "@/modules/courier-payments/application/verify-courier-payment";
import {
  createManagedUser,
  listManagedUsers,
  updateManagedUser,
} from "@/modules/identity-access/application/manage-users";
import {
  createRole,
  deleteRole,
  listRoles,
  updateRole,
} from "@/modules/identity-access/application/manage-roles";
import { getAuth } from "@/modules/identity-access/infrastructure/auth";
import type { RequestActor } from "@/modules/identity-access/infrastructure/request-actor";
import { closeDatabaseConnections, getPrisma } from "@/shared/infrastructure/database";

const migrationsPath = resolve(process.cwd(), "prisma/migrations");
const testDatabaseUrl = process.env.TEST_DATABASE_URL?.trim();
let database: PgClient | undefined;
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
    roleName: "Administrator",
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

async function seedAccessActor() {
  fixtureNumber += 1;
  const adminId = `identity-admin-user-${fixtureNumber}`;
  const adminRoleId = `identity-admin-role-${fixtureNumber}`;
  const staffRoleId = `identity-staff-role-${fixtureNumber}`;
  const storeId = `identity-store-${fixtureNumber}`;
  const secondStoreId = `identity-second-store-${fixtureNumber}`;
  const email = `identity-admin-${fixtureNumber}@example.test`;

  await prisma.role.createMany({
    data: [
      {
        id: adminRoleId,
        name: `Identity Administrator ${fixtureNumber}`,
        isAdmin: true,
        protected: true,
      },
      { id: staffRoleId, name: `Identity Staff ${fixtureNumber}` },
    ],
  });
  await prisma.store.createMany({
    data: [
      { id: storeId, code: `IA${fixtureNumber}`, name: "Identity Test Store" },
      { id: secondStoreId, code: `IB${fixtureNumber}`, name: "Other Test Store" },
    ],
  });
  await prisma.user.create({
    data: { id: adminId, name: "Identity Admin", email, roleId: adminRoleId },
  });
  await prisma.permission.upsert({
    where: { key: "orders.view" },
    update: {},
    create: { key: "orders.view", description: "View orders", category: "orders" },
  });

  const actor: RequestActor = {
    userId: adminId,
    name: "Identity Admin",
    email,
    primaryStoreId: null,
    roleName: `Identity Administrator ${fixtureNumber}`,
    isAdministrator: true,
    permissions: new Set(),
    accessibleStoreIds: new Set([storeId, secondStoreId]),
    activeStoreIds: new Set([storeId, secondStoreId]),
  };
  return { actor, adminId, adminRoleId, staffRoleId, storeId, secondStoreId, email };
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
  if (!testDatabaseUrl) {
    throw new Error("Set TEST_DATABASE_URL to a disposable PostgreSQL database before integration tests.");
  }
  const databaseName = decodeURIComponent(new URL(testDatabaseUrl).pathname.slice(1));
  if (!databaseName.toLowerCase().endsWith("_test")) {
    throw new Error("Integration tests only run against a database whose name ends in _test.");
  }

  database = new PgClient({ connectionString: testDatabaseUrl });
  await database.connect();
  await database.query("DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public");
  const migrationDirectories = (await readdir(migrationsPath, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  for (const directory of migrationDirectories) {
    const migration = await readFile(resolve(migrationsPath, directory, "migration.sql"), "utf8");
    await database.query(migration);
  }

  process.env.DATABASE_URL = testDatabaseUrl;
  process.env.DATABASE_POOL_MAX = "4";
  process.env.APP_URL = "http://localhost:3000";
  process.env.BETTER_AUTH_SECRET = "identity-access-integration-secret-32-chars";

  prisma = getPrisma();
  await prisma.$connect();
}, 30_000);

afterAll(async () => {
  await closeDatabaseConnections();
  await database?.end();
});

describe("PostgreSQL migration and order creation", () => {
  it("applies the full migration chain and installs database-level invariants", async () => {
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
    const storeScopeIndexes = await database!.query<{ indexname: string }>(
      "SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND tablename = 'CustomerStore'",
    );
    const newForeignKeys = await database!.query<{ conname: string }>(
      "SELECT conname FROM pg_constraint WHERE contype = 'f' AND conname IN ('CustomerStore_customerId_fkey', 'CustomerStore_storeId_fkey', 'ReadyParcelBatchOrder_orderId_fkey')",
    );
    const constraintNames = new Set(checkRows.rows.map((row) => row.conname));

    expect(tableRows.rows).toHaveLength(87);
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
    expect(storeScopeIndexes.rows.map((row) => row.indexname)).toContain("CustomerStore_storeId_createdAt_idx");
    expect(newForeignKeys.rows.map((row) => row.conname).sort()).toEqual([
      "CustomerStore_customerId_fkey",
      "CustomerStore_storeId_fkey",
      "ReadyParcelBatchOrder_orderId_fkey",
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

describe("store-scoped PostgreSQL business workflows", () => {
  it("persists catalogue, customer, purchasing, finance, manual courier and Ready Parcel activity", async () => {
    const { actor, storeId, stockItemId } = await seedStoreAndStock(10);
    const createdProduct = await executeWorkspaceAction(actor, {
      action: "create-product",
      storeId,
      title: `Workflow Product ${fixtureNumber}`,
      sku: `WF-${fixtureNumber}-NEW`,
      variant: "Blue · 38",
      category: "Workflow tests",
      price: "240.00",
      cost: "75.00",
      openingStock: 4,
    }) as { id: string; productId: string };
    const openingBalance = await prisma.inventoryBalance.findUniqueOrThrow({
      where: { stockItemId_storeId_bucket: { stockItemId: createdProduct.id, storeId, bucket: "AVAILABLE" } },
    });
    expect(openingBalance.quantity).toBe(4);

    const customer = await executeWorkspaceAction(actor, {
      action: "create-customer",
      storeId,
      name: "Workflow Customer",
      phone: "01712345678",
      address: "12 Test Road, Bogura",
    }) as { id: string; name: string };
    expect(await prisma.customerStore.findUnique({ where: { customerId_storeId: { customerId: customer.id, storeId } } })).not.toBeNull();

    const purchase = await executeWorkspaceAction(actor, {
      action: "create-purchase",
      storeId,
      supplier: `Workflow Supplier ${fixtureNumber}`,
      stockItemId,
      quantity: 5,
      unitCost: "51.00",
      extraCharge: "10.00",
      note: "Integration purchase",
    }) as { id: string; code: string };
    expect(await prisma.inventoryBalance.findUniqueOrThrow({
      where: { stockItemId_storeId_bucket: { stockItemId, storeId, bucket: "IN_AIR" } },
    })).toMatchObject({ quantity: 5 });

    const receiptInput = {
      action: "receive-purchase",
      storeId,
      purchaseId: purchase.id,
      stockItemId,
      quantity: 3,
      idempotencyKey: `workflow-receipt-${fixtureNumber}`,
    } as const;
    const receipt = await executeWorkspaceAction(actor, receiptInput) as { id: string; replayed: boolean };
    const receiptReplay = await executeWorkspaceAction(actor, receiptInput) as { id: string; replayed: boolean };
    expect(receipt.replayed).toBe(false);
    expect(receiptReplay).toMatchObject({ id: receipt.id, replayed: true });
    expect(await prisma.purchase.findUniqueOrThrow({ where: { id: purchase.id } })).toMatchObject({ status: "PARTIALLY_RECEIVED" });

    await executeWorkspaceAction(actor, { action: "complete-purchase", storeId, purchaseId: purchase.id });
    const completedPurchase = await prisma.purchase.findUniqueOrThrow({
      where: { id: purchase.id },
      include: { lines: true },
    });
    expect(completedPurchase.status).toBe("COMPLETE");
    expect(completedPurchase.lines[0]).toMatchObject({ receivedQty: 3, lostQty: 2 });
    expect(await prisma.inventoryBalance.findUniqueOrThrow({
      where: { stockItemId_storeId_bucket: { stockItemId, storeId, bucket: "LOST_IN_AIR" } },
    })).toMatchObject({ quantity: 2 });

    const expense = await executeWorkspaceAction(actor, {
      action: "create-expense",
      storeId,
      type: "PACKAGING_MATERIALS",
      amount: "1250.50",
      expenseDate: "2026-12-19",
      note: "Tape and shipping bags",
    }) as { id: string; amount: string };
    expect(expense.amount).toBe("1250.50");
    expect(await prisma.expense.findUniqueOrThrow({ where: { id: expense.id } })).toMatchObject({ storeId, note: "Tape and shipping bags" });

    const rack = await executeWorkspaceAction(actor, {
      action: "create-rack",
      storeId,
      number: `R-${fixtureNumber}`,
      label: "Pick face",
    }) as { id: string; number: string };
    await executeWorkspaceAction(actor, { action: "set-rack-stock", storeId, rackId: rack.id, stockItemId, quantity: 2 });

    const orderInput: CreateOrderInput = {
      ...deliveryOrder(storeId, stockItemId, `workflow-order-${fixtureNumber}`),
      customerName: "Workflow Customer",
      phone: "01712345678",
      address: "12 Test Road, Bogura",
    };
    const order = await createOrderCommand(actor, orderInput);
    expect(order.customerCollectable).toBe("295.00");
    expect(await prisma.order.findUniqueOrThrow({ where: { id: order.id }, select: { customerId: true } })).toMatchObject({ customerId: customer.id });

    await executeWorkspaceAction(actor, { action: "order-action", orderId: order.id, command: "confirm" });
    await executeWorkspaceAction(actor, {
      action: "order-action",
      orderId: order.id,
      command: "book",
      courierName: "Steadfast",
      consignmentId: `SFD-REAL-${fixtureNumber}`,
    });
    const consignment = await prisma.courierConsignment.findFirstOrThrow({ where: { orderId: order.id }, include: { courierAccount: true } });
    expect(consignment.courierAccount.provider).toBe("MANUAL");
    expect(consignment.providerConsignmentId).toBe(`SFD-REAL-${fixtureNumber}`);
    expect(consignment.metadata).toMatchObject({ entryMode: "MANUAL" });

    const batch = await executeWorkspaceAction(actor, { action: "ready-start", storeId }) as { id: string; orderCount: number };
    expect(batch.orderCount).toBe(1);
    await executeWorkspaceAction(actor, { action: "ready-decision", storeId, batchId: batch.id, orderId: order.id, decision: "Packaged" });
    const committed = await executeWorkspaceAction(actor, { action: "ready-confirm", storeId, batchId: batch.id }) as { packagedCount: number };
    expect(committed.packagedCount).toBe(1);
    expect(await prisma.readyParcelBatchOrder.findFirstOrThrow({ where: { batchId: batch.id, orderId: order.id } })).toMatchObject({ decision: "PACKAGED" });
    expect(await prisma.readyParcelBatch.findUniqueOrThrow({ where: { id: batch.id } })).toMatchObject({ status: "COMPLETED" });
    expect(await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).toMatchObject({ status: "PACKAGED" });
    expect(await prisma.inventoryBalance.findUniqueOrThrow({
      where: { stockItemId_storeId_bucket: { stockItemId, storeId, bucket: "OUTGOING_TRANSIT" } },
    })).toMatchObject({ quantity: 2 });
    expect(await prisma.rackStock.findUniqueOrThrow({ where: { rackId_stockItemId: { rackId: rack.id, stockItemId } } })).toMatchObject({ quantity: 0, version: 1 });

    const workspace = await getWorkspaceData(actor, storeId);
    expect(workspace.activeStoreId).toBe(storeId);
    expect(workspace.products.some((item) => item.id === createdProduct.id)).toBe(true);
    expect(workspace.customers.some((item) => item.id === customer.id)).toBe(true);
    expect(workspace.purchases.some((item) => item.recordId === purchase.id && item.status === "Complete")).toBe(true);
    expect(workspace.expenses.some((item) => item.id === expense.id && item.storeId === storeId)).toBe(true);
    expect(workspace.orders.some((item) => item.recordId === order.id && item.courier === "Steadfast")).toBe(true);
  });

  it("prevents Ready Parcel picks from overallocating rack stock across orders", async () => {
    const { actor, storeId, stockItemId } = await seedStoreAndStock(10);
    const rack = await executeWorkspaceAction(actor, {
      action: "create-rack",
      storeId,
      number: `PICK-${fixtureNumber}`,
    }) as { id: string };
    await executeWorkspaceAction(actor, {
      action: "set-rack-stock",
      storeId,
      rackId: rack.id,
      stockItemId,
      quantity: 5,
    });
    const orders = [];
    for (const suffix of ["first", "second"]) {
      orders.push(await createOrderCommand(actor, {
        ...deliveryOrder(storeId, stockItemId, `rack-pick-${suffix}-${fixtureNumber}`),
        lines: [{ stockItemId, quantity: 4, lineDiscount: "0.00" }],
        orderDiscount: { kind: "FIXED", amount: "0.00" },
      }));
    }
    for (const [index, order] of orders.entries()) {
      await executeWorkspaceAction(actor, { action: "order-action", orderId: order.id, command: "confirm" });
      await executeWorkspaceAction(actor, {
        action: "order-action",
        orderId: order.id,
        command: "book",
        courierName: "Rack Pick Courier",
        consignmentId: `RACK-PICK-${fixtureNumber}-${index}`,
      });
    }
    const batch = await executeWorkspaceAction(actor, { action: "ready-start", storeId }) as { id: string; orderCount: number };
    expect(batch.orderCount).toBe(2);
    const entries = await prisma.readyParcelBatchOrder.findMany({
      where: { batchId: batch.id },
      orderBy: { sequence: "asc" },
      select: { orderId: true },
    });
    await executeWorkspaceAction(actor, {
      action: "ready-decision",
      storeId,
      batchId: batch.id,
      orderId: entries[0]!.orderId,
      decision: "Packaged",
    });
    await expect(executeWorkspaceAction(actor, {
      action: "ready-decision",
      storeId,
      batchId: batch.id,
      orderId: entries[1]!.orderId,
      decision: "Packaged",
    })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(await prisma.readyParcelBatchOrder.findUniqueOrThrow({
      where: { batchId_orderId: { batchId: batch.id, orderId: entries[1]!.orderId } },
    })).toMatchObject({ decision: "UNPROCESSED", frozenAt: null });
    expect(await prisma.rackStock.findUniqueOrThrow({ where: { rackId_stockItemId: { rackId: rack.id, stockItemId } } }))
      .toMatchObject({ quantity: 5, version: 0 });
  });

  it("submits non-administrator opening stock for independent approval", async () => {
    const { actor, storeId } = await seedStoreAndStock(0);
    const staff: RequestActor = {
      ...actor,
      isAdministrator: false,
      permissions: new Set(["products.create", "inventory.adjust"]),
    };
    const created = await executeWorkspaceAction(staff, {
      action: "create-product",
      storeId,
      title: `Approval Product ${fixtureNumber}`,
      sku: `AP-${fixtureNumber}`,
      variant: "Standard",
      category: "Integration",
      price: "20.00",
      cost: "8.00",
      openingStock: 4,
    }) as { id: string; openingStockStatus: string };
    expect(created.openingStockStatus).toBe("DRAFT");
    expect(await prisma.inventoryBalance.findUnique({
      where: { stockItemId_storeId_bucket: { stockItemId: created.id, storeId, bucket: "AVAILABLE" } },
    })).toBeNull();

    const adjustment = await prisma.inventoryAdjustment.findFirstOrThrow({
      where: { storeId, createdById: actor.userId, status: "DRAFT" },
      orderBy: { createdAt: "desc" },
    });
    const reviewerId = `opening-stock-reviewer-${fixtureNumber}`;
    await prisma.user.create({ data: { id: reviewerId, name: "Stock Reviewer", email: `${reviewerId}@example.test` } });
    const reviewer: RequestActor = {
      ...staff,
      userId: reviewerId,
      name: "Stock Reviewer",
      email: `${reviewerId}@example.test`,
      permissions: new Set(["inventory.adjust.approve"]),
    };
    await executeWorkspaceAction(reviewer, { action: "approve-adjustment", storeId, adjustmentId: adjustment.id });
    expect(await prisma.inventoryBalance.findUniqueOrThrow({
      where: { stockItemId_storeId_bucket: { stockItemId: created.id, storeId, bucket: "AVAILABLE" } },
    })).toMatchObject({ quantity: 4 });
  });

  it("enforces store access and masks payment and cost data for limited staff", async () => {
    const { actor, storeId, stockItemId } = await seedStoreAndStock(5);
    const otherStoreId = `workflow-other-store-${fixtureNumber}`;
    await prisma.store.create({ data: { id: otherStoreId, code: `WO${fixtureNumber}`, name: "Other Workflow Store" } });
    const scopedActor: RequestActor = {
      ...actor,
      isAdministrator: false,
      permissions: new Set(["orders.view", "inventory.view", "expenses.view", "expenses.create", "purchases.view"]),
      accessibleStoreIds: new Set([storeId]),
      activeStoreIds: new Set([storeId, otherStoreId]),
    };

    await expect(getWorkspaceData(scopedActor, otherStoreId)).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });
    await expect(executeWorkspaceAction(scopedActor, {
      action: "create-expense",
      storeId: otherStoreId,
      type: "OTHER",
      amount: "25.00",
      expenseDate: "2026-12-19",
    })).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });
    await expect(executeWorkspaceAction(scopedActor, {
      action: "create-product",
      storeId,
      title: "Unauthorized product",
      sku: `NO-${fixtureNumber}`,
      variant: "Standard",
      category: "Integration",
      price: "10.00",
      cost: "2.00",
      openingStock: 0,
    })).rejects.toMatchObject({ code: "FORBIDDEN", status: 403 });

    const purchase = await executeWorkspaceAction(actor, {
      action: "create-purchase",
      storeId,
      supplier: `Restricted Cost Supplier ${fixtureNumber}`,
      stockItemId,
      quantity: 1,
      unitCost: "99.00",
    }) as { id: string };
    const order = await createOrderCommand(actor, deliveryOrder(storeId, stockItemId, `limited-view-order-${fixtureNumber}`));
    const workspace = await getWorkspaceData(scopedActor, storeId);
    const visibleOrder = workspace.orders.find((item) => item.recordId === order.id);
    expect(visibleOrder?.collected).toBeNull();
    expect(visibleOrder?.settlementStatus).toBeNull();
    expect(workspace.canViewPayments).toBe(false);
    expect(workspace.products.find((item) => item.id === stockItemId)?.cost).toBeNull();
    expect(workspace.purchases.find((item) => item.recordId === purchase.id)?.total).toBeNull();
    expect(workspace.stores.map((store) => store.id)).toEqual([storeId]);
  });
});

describe("identity and access management", () => {
  it("creates roles from the permission catalog and blocks privileged assignments", async () => {
    const { actor } = await seedAccessActor();
    const role = await createRole(actor, {
      name: `Order Viewer ${fixtureNumber}`,
      description: "Can view orders.",
      permissions: ["orders.view"],
    });
    expect(role.permissions).toEqual(["orders.view"]);

    await expect(
      createRole(actor, { name: `Escalation ${fixtureNumber}`, permissions: ["users.manage"] }),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(
      updateRole(actor, role.id, { permissions: ["roles.manage"] }),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });

    const listed = await listRoles(actor);
    expect(listed.data.find((candidate) => candidate.id === role.id)?.permissions).toEqual([
      "orders.view",
    ]);
    expect(listed.catalog.find((permission) => permission.key === "roles.manage")?.adminOnly).toBe(
      true,
    );

    await updateRole(actor, role.id, { name: `Order Read Only ${fixtureNumber}`, permissions: [] });
    await deleteRole(actor, role.id);
    expect(await prisma.role.findUnique({ where: { id: role.id } })).toBeNull();
    const deletionAudit = await prisma.activityLog.findFirstOrThrow({
      where: { action: "ROLE_DELETED", entityId: role.id },
      select: { before: true },
    });
    expect(deletionAudit.before).toMatchObject({
      name: `Order Read Only ${fixtureNumber}`,
      description: "Can view orders.",
      permissions: [],
    });
  });

  it("provisions hashed credentials, disables public registration and rejects inactive sign-ins", async () => {
    const { actor, staffRoleId, storeId } = await seedAccessActor();
    const email = `staff-${fixtureNumber}@example.test`;
    const password = "correct-horse-battery-stand";
    const user = await createManagedUser(actor, {
      name: "Store Staff",
      email,
      password,
      roleId: staffRoleId,
      storeIds: [storeId],
      primaryStoreId: storeId,
    });
    expect(user.email).toBe(email);
    expect(user.role.isAdministrator).toBe(false);
    const creationAudit = await prisma.activityLog.findFirstOrThrow({
      where: { action: "USER_CREATED", entityId: user.id },
      select: { after: true },
    });
    expect(creationAudit.after).toMatchObject({ roleId: staffRoleId, storeIds: [storeId] });
    expect(creationAudit.after).not.toHaveProperty("password");

    const account = await prisma.account.findFirstOrThrow({
      where: { userId: user.id, providerId: "credential" },
    });
    expect(account.accountId).toBe(user.id);
    expect(account.password).not.toBe(password);
    expect(account.password).toBeTruthy();

    const auth = getAuth();
    const headers = new Headers({ origin: process.env.APP_URL! });
    const session = await auth.api.signInEmail({ body: { email, password }, headers });
    expect(session.user.email).toBe(email);
    expect(await prisma.session.count({ where: { userId: user.id } })).toBeGreaterThan(0);

    await expect(
      auth.api.signUpEmail({
        body: { name: "Public Signup", email: `public-${fixtureNumber}@example.test`, password },
        headers,
      }),
    ).rejects.toBeTruthy();

    await updateManagedUser(actor, user.id, { active: false });
    await expect(auth.api.signInEmail({ body: { email, password }, headers })).rejects.toBeTruthy();
    expect(await prisma.session.count({ where: { userId: user.id } })).toBe(0);
    expect(await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).toMatchObject({
      active: false,
    });
  });

  it("allows profile updates on an already inactive administrator", async () => {
    const { actor, adminRoleId } = await seedAccessActor();
    const formerAdministrator = await createManagedUser(actor, {
      name: "Former Administrator",
      email: `former-admin-${fixtureNumber}@example.test`,
      password: "correct-horse-battery-stand",
      roleId: adminRoleId,
      storeIds: [],
    });

    await updateManagedUser(actor, formerAdministrator.id, { active: false });
    const updated = await updateManagedUser(actor, formerAdministrator.id, {
      name: "Inactive Administrator",
    });

    expect(updated).toMatchObject({ name: "Inactive Administrator", active: false });
  });

  it("enforces user permission, store scope and the last-active-administrator rule", async () => {
    const { actor, adminId, adminRoleId, staffRoleId, storeId, secondStoreId } =
      await seedAccessActor();
    const staff = await createManagedUser(actor, {
      name: "Scoped Staff",
      email: `scoped-${fixtureNumber}@example.test`,
      password: "correct-horse-battery-stand",
      roleId: staffRoleId,
      storeIds: [storeId],
      primaryStoreId: storeId,
    });
    await expect(
      createManagedUser(actor, {
        name: "Unscoped Staff",
        email: `unscoped-${fixtureNumber}@example.test`,
        password: "correct-horse-battery-stand",
        roleId: staffRoleId,
      }),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    const scopedManager: RequestActor = {
      ...actor,
      name: "Scoped Manager",
      userId: staff.id,
      email: staff.email,
      roleName: "Scoped Manager",
      isAdministrator: false,
      permissions: new Set(["users.manage"]),
      accessibleStoreIds: new Set([storeId]),
      activeStoreIds: new Set([storeId, secondStoreId]),
    };

    await expect(
      createManagedUser(scopedManager, {
        name: "Out of Scope",
        email: `outside-${fixtureNumber}@example.test`,
        password: "correct-horse-battery-stand",
        roleId: staffRoleId,
        storeIds: [secondStoreId],
        primaryStoreId: secondStoreId,
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      createManagedUser(scopedManager, {
        name: "Escalated User",
        email: `escalated-${fixtureNumber}@example.test`,
        password: "correct-horse-battery-stand",
        roleId: adminRoleId,
        storeIds: [storeId],
        primaryStoreId: storeId,
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    const scopedUsers = await listManagedUsers(scopedManager);
    expect(
      scopedUsers.data.every((candidate) => candidate.stores.some((store) => store.id === storeId)),
    ).toBe(true);
    expect(scopedUsers.data.some((candidate) => candidate.id === adminId)).toBe(false);
    await prisma.user.updateMany({
      where: { id: { not: adminId }, role: { isAdmin: true } },
      data: { active: false },
    });
    await expect(updateManagedUser(actor, adminId, { active: false })).rejects.toMatchObject({
      code: "CONFLICT",
      message: expect.stringMatching(/last active administrator/i),
    });
  });
});
