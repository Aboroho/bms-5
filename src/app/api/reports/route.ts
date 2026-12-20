import { z } from "zod";
import { ApplicationError, toApiErrorResponse } from "@/shared/application/application-error";
import { assertAuthorized } from "@/modules/identity-access/domain/policies/authorization.policy";
import { getRequestActor, getActorStoreScope } from "@/modules/identity-access/infrastructure/request-actor";
import { getPrisma } from "@/shared/infrastructure/database";
import { money } from "@/shared/domain/money";
import { businessDate, businessDayRange } from "@/shared/utilities/business-date";
import type { PermissionKey } from "@/modules/identity-access/domain/policies/permission-catalog.policy";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const reportSchema = z.enum(["sales-date", "sales-channel", "order-book", "stock-levels", "stock-movements", "purchases", "courier-charges", "profit"]);
type ReportKind = z.infer<typeof reportSchema>;
const reportPermissions: Record<ReportKind, readonly PermissionKey[]> = {
  "sales-date": ["orders.view"],
  "sales-channel": ["orders.view"],
  "order-book": ["orders.view"],
  "stock-levels": ["inventory.view"],
  "stock-movements": ["inventory.movements.view"],
  purchases: ["purchases.view"],
  "courier-charges": ["payments.view"],
  profit: ["reports.profit", "payments.view"],
};

function csvCell(value: unknown) {
  let text = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

function toCsv(rows: Record<string, unknown>[]) {
  if (!rows.length) return "";
  const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))];
  return [columns.map(csvCell).join(","), ...rows.map((row) => columns.map((key) => csvCell(row[key])).join(","))].join("\r\n");
}

function todayInDhaka() {
  return businessDate(new Date());
}

function dateRange(from: string, through: string) {
  try {
    return businessDayRange(from, through);
  } catch (error) {
    throw new ApplicationError(
      "VALIDATION_ERROR",
      error instanceof Error ? error.message : "Enter a valid Bangladesh business date range.",
    );
  }
}

export async function GET(request: Request) {
  try {
    const actor = await getRequestActor();
    const url = new URL(request.url);
    const report = reportSchema.parse(url.searchParams.get("report"));
    const requestedStoreId = url.searchParams.get("storeId");
    const accessible = getActorStoreScope(actor);
    const storeId = requestedStoreId ?? (actor.primaryStoreId && accessible.includes(actor.primaryStoreId) ? actor.primaryStoreId : accessible[0]);
    if (!storeId) throw new ApplicationError("NOT_FOUND", "No active store is available to report on.");
    const fromText = url.searchParams.get("from") ?? todayInDhaka();
    const throughText = url.searchParams.get("through") ?? todayInDhaka();
    const { startUtc: fromDate, endUtcExclusive: throughDateExclusive } = dateRange(fromText, throughText);
    const exporting = url.searchParams.get("export") === "csv";
    const requiredPermissions: PermissionKey[] = ["reports.view", ...reportPermissions[report]];
    if (exporting) requiredPermissions.push("reports.export");
    try { assertAuthorized(actor, requiredPermissions, [storeId]); }
    catch { throw new ApplicationError("FORBIDDEN", "You do not have permission to view or export this report for the selected store."); }
    if ((report === "purchases" || report === "profit") && !actor.isAdministrator && !actor.permissions.has("costs.view") && !actor.permissions.has("inventory.cost.view")) {
      throw new ApplicationError("FORBIDDEN", "This report requires permission to view purchase or inventory costs.");
    }

    const prisma = getPrisma();
    let rows: Record<string, unknown>[] = [];
    let summary: Record<string, string | number> = {};
    if (["sales-date", "sales-channel", "order-book", "courier-charges", "profit"].includes(report)) {
      const orders = await prisma.order.findMany({
        where: { storeId, createdAt: { gte: fromDate, lt: throughDateExclusive } },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        take: 5000,
        select: {
          code: true, channel: true, status: true, customerName: true, customerPhone: true,
          customerCollectable: true, createdAt: true, courierCollected: true, codCharge: true,
          courierDeliveryCharge: true, courierOtherDeductions: true, courierFinancialComplete: true,
          settlementStatus: true, courierStatus: true, advanceAmount: true, inStoreCollected: true,
          lines: { select: { titleSnapshot: true, skuSnapshot: true, quantity: true, unitPrice: true, lineDiscount: true, lineTotal: true, historicalUnitCost: true, status: true } },
        },
      });
      const totalValue = orders.reduce((sum, order) => sum + Number(order.customerCollectable.toFixed(2)), 0);
      summary = { orderCount: orders.length, customerCollectable: money(totalValue) };
      if (report === "sales-channel") {
        const grouped = new Map<string, { count: number; value: number }>();
        for (const order of orders) {
          const item = grouped.get(order.channel) ?? { count: 0, value: 0 };
          item.count += 1;
          item.value += Number(order.customerCollectable.toFixed(2));
          grouped.set(order.channel, item);
        }
        rows = [...grouped.entries()].map(([channel, value]) => ({ channel, orders: value.count, customerCollectable: money(value.value) }));
      } else if (report === "sales-date") {
        const grouped = new Map<string, { count: number; value: number }>();
        for (const order of orders) {
          const date = businessDate(order.createdAt);
          const item = grouped.get(date) ?? { count: 0, value: 0 };
          item.count += 1;
          item.value += Number(order.customerCollectable.toFixed(2));
          grouped.set(date, item);
        }
        rows = [...grouped.entries()].map(([date, value]) => ({ date, orders: value.count, customerCollectable: money(value.value) }));
      } else if (report === "courier-charges") {
        rows = orders.filter((order) => order.courierCollected !== null).map((order) => ({
          order: order.code, date: order.createdAt.toISOString(), courierCollected: order.courierCollected?.toFixed(2),
          codCharge: order.codCharge?.toFixed(2), deliveryCharge: order.courierDeliveryCharge?.toFixed(2),
          otherDeductions: order.courierOtherDeductions?.toFixed(2), financialComplete: order.courierFinancialComplete,
          settlementStatus: order.settlementStatus,
        }));
      } else if (report === "profit") {
        rows = orders.map((order) => {
          const revenue = order.lines.reduce((sum, line) => sum + Number(line.lineTotal.toFixed(2)), 0);
          const cost = order.lines.reduce((sum, line) => sum + Number(line.historicalUnitCost?.toFixed(2) ?? 0) * line.quantity, 0);
          const charges = Number(order.codCharge?.toFixed(2) ?? 0) + Number(order.courierDeliveryCharge?.toFixed(2) ?? 0) + Number(order.courierOtherDeductions?.toFixed(2) ?? 0);
          return { order: order.code, date: order.createdAt.toISOString(), revenue: money(revenue), cost: money(cost), courierCharges: money(charges), estimatedGrossProfit: money(revenue - cost - charges), courierCostsComplete: order.courierFinancialComplete };
        });
      } else {
        rows = orders.map((order) => ({ order: order.code, date: order.createdAt.toISOString(), customer: order.customerName, phone: order.customerPhone ?? "", channel: order.channel, status: order.status, lineItems: order.lines.map((line) => `${line.skuSnapshot} × ${line.quantity}`).join("; "), customerCollectable: order.customerCollectable.toFixed(2) }));
      }
    } else if (report === "stock-levels") {
      const items = await prisma.stockItem.findMany({ where: { active: true, product: { active: true, archivedAt: null } }, orderBy: { sku: "asc" }, select: { sku: true, variantLabel: true, price: true, balances: { where: { storeId }, select: { bucket: true, quantity: true } } } });
      rows = items.map((item) => ({ sku: item.sku, variant: item.variantLabel ?? "Standard", available: item.balances.find((balance) => balance.bucket === "AVAILABLE")?.quantity ?? 0, booked: item.balances.find((balance) => balance.bucket === "BOOKED")?.quantity ?? 0, inAir: item.balances.find((balance) => balance.bucket === "IN_AIR")?.quantity ?? 0, outgoingTransit: item.balances.find((balance) => balance.bucket === "OUTGOING_TRANSIT")?.quantity ?? 0 }));
      summary = { sellableItems: rows.length, available: rows.reduce((sum, row) => sum + Number(row.available), 0) };
    } else if (report === "stock-movements") {
      const movements = await prisma.inventoryMovement.findMany({ where: { createdAt: { gte: fromDate, lt: throughDateExclusive }, OR: [{ sourceStoreId: storeId }, { destinationStoreId: storeId }] }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: 10000, select: { id: true, type: true, origin: true, referenceId: true, quantity: true, sourceBucket: true, destinationBucket: true, reason: true, createdAt: true, stockItem: { select: { sku: true } } } });
      rows = movements.map((movement) => ({ movementId: movement.id, date: movement.createdAt.toISOString(), sku: movement.stockItem.sku, type: movement.type, origin: movement.origin, reference: movement.referenceId, quantity: movement.quantity, from: movement.sourceBucket ?? "BALANCING", to: movement.destinationBucket ?? "BALANCING", reason: movement.reason ?? "" }));
      summary = { movementCount: rows.length, unitsMoved: movements.reduce((sum, movement) => sum + movement.quantity, 0) };
    } else if (report === "purchases") {
      const purchases = await prisma.purchase.findMany({ where: { storeId, createdAt: { gte: fromDate, lt: throughDateExclusive } }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], take: 5000, select: { code: true, supplierName: true, status: true, createdAt: true, extraCharge: true, lines: { select: { skuSnapshot: true, orderedQty: true, receivedQty: true, lostQty: true, unitCost: true } } } });
      rows = purchases.map((purchase) => ({ purchase: purchase.code, supplier: purchase.supplierName, status: purchase.status, date: purchase.createdAt.toISOString(), ordered: purchase.lines.reduce((sum, line) => sum + line.orderedQty, 0), received: purchase.lines.reduce((sum, line) => sum + line.receivedQty, 0), pending: purchase.lines.reduce((sum, line) => sum + line.orderedQty - line.receivedQty - line.lostQty, 0), value: money(purchase.lines.reduce((sum, line) => sum + Number(line.unitCost.toFixed(2)) * line.orderedQty, Number(purchase.extraCharge.toFixed(2)))) }));
      summary = { purchaseCount: rows.length, openPurchases: rows.filter((row) => Number(row.pending) > 0).length };
    }

    if (exporting) {
      return new Response(toCsv(rows), { status: 200, headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="boroho-${report}-${url.searchParams.get("from") ?? ""}-${url.searchParams.get("through") ?? ""}.csv"`, "Cache-Control": "no-store" } });
    }
    return Response.json({ data: { report, storeId, from: fromText, through: throughText, summary, rows } }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
