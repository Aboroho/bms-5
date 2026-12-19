import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const require = createRequire(import.meta.url);
const { getDMMF } = require("@prisma/internals");
const schema = await readFile(resolve(process.cwd(), "prisma/schema.prisma"), "utf8");
const dmmf = await getDMMF({ datamodel: schema });
const models = new Map(dmmf.datamodel.models.map((model) => [model.name, model]));
const requiredModels = [
  "User",
  "Store",
  "Role",
  "Permission",
  "Product",
  "StockItem",
  "InventoryBalance",
  "InventoryMovement",
  "Purchase",
  "PurchaseLine",
  "PurchaseReceipt",
  "Order",
  "OrderLine",
  "ReturnEntry",
  "Refund",
  "CourierConsignment",
  "CourierPayment",
  "Expense",
  "AccountingBatch",
  "ReadyParcelBatch",
  "EcommerceSite",
  "EcommerceOrder",
];

for (const name of requiredModels) {
  assert(models.has(name), `Required Prisma model missing: ${name}`);
}

const balance = models.get("InventoryBalance");
assert(balance.fields.find((field) => field.name === "storeId")?.isRequired, "Inventory balances must belong to a real store");
assert(balance.fields.find((field) => field.name === "quantity")?.type === "Int", "Inventory balance quantities must be integers");

const movement = models.get("InventoryMovement");
for (const name of ["operationId", "stockItemId", "quantity", "type", "origin", "referenceId"]) {
  assert(movement.fields.some((field) => field.name === name), `InventoryMovement.${name} is required for the append-only ledger`);
}
assert(movement.uniqueIndexes.some((index) => index.fields.includes("idempotencyKey")), "Inventory movements need a scoped idempotency constraint");

const purchaseLine = models.get("PurchaseLine");
for (const name of ["orderedQty", "receivedQty", "lostQty", "unitCost"]) {
  assert(purchaseLine.fields.some((field) => field.name === name), `PurchaseLine.${name} is required for purchase quantity/cost snapshots`);
}

console.log(`Prisma schema valid: ${models.size} models, ${dmmf.datamodel.enums.length} enums.`);
