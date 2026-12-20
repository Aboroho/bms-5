import type { OrderChannel, OrderLineStatus, OrderStatus, PurchaseStatus } from "@prisma/client";
import type { RequestActor } from "@/modules/identity-access/infrastructure/request-actor";
import type { PermissionKey } from "@/modules/identity-access/domain/policies/permission-catalog.policy";
import type {
  ReadyParcelWorkspace,
  WorkspaceAdjustment,
  WorkspaceChannel,
  WorkspaceCustomer,
  WorkspaceData,
  WorkspaceExpense,
  WorkspaceOrder,
  WorkspaceOrderStatus,
  WorkspaceProduct,
  WorkspacePurchase,
  WorkspaceRack,
  WorkspaceStock,
  WorkspaceStore,
} from "@/shared/types/workspace";
import { getPrisma } from "@/shared/infrastructure/database";
import { assertAuthorized } from "@/modules/identity-access/domain/policies/authorization.policy";
import { ApplicationError } from "@/shared/application/application-error";
import { getActorStoreScope } from "@/modules/identity-access/infrastructure/request-actor";
import { pickFromRacks, type RackCandidate } from "@/modules/inventory/domain/policies/rack-picking.policy";

const orderStatusLabels: Record<OrderStatus, WorkspaceOrderStatus> = {
  PENDING: "Pending",
  CONFIRMED: "Confirmed",
  PRE_ORDER: "Pre-order",
  ON_HOLD: "On hold",
  READY_TO_DISPATCH: "Ready to dispatch",
  PACKAGED: "Packaged",
  DISPATCHED: "Dispatched",
  DELIVERED: "Delivered",
  RETURN_PROCESSING: "Return processing",
  EXCHANGE_PROCESSING: "Exchange processing",
  RETURNED: "Returned",
  EXCHANGED: "Exchanged",
  DAMAGED: "Damaged",
  LOST: "Lost",
  CANCELLED: "Cancelled",
  PD_PROCESSING: "PD processing",
  PX_PROCESSING: "PX processing",
  PARTIALLY_DELIVERED: "Partially delivered",
  PARTIALLY_EXCHANGED: "Partially exchanged",
  MIXED: "Mixed",
};

const orderChannelLabels: Record<OrderChannel, WorkspaceChannel> = {
  FACEBOOK: "Facebook",
  INSTAGRAM: "Instagram",
  IN_STORE: "In-store",
  WEBSITE: "Website",
  OTHER: "Other",
};

const purchaseStatusLabels: Record<PurchaseStatus, WorkspacePurchase["status"]> = {
  PENDING: "Pending",
  PARTIALLY_RECEIVED: "Partially received",
  COMPLETE: "Complete",
  CANCELLED: "Cancelled",
};

function can(actor: RequestActor, permission: PermissionKey): boolean {
  return actor.isAdministrator || actor.permissions.has(permission);
}

function formatDate(date: Date | null | undefined): string {
  if (!date) return "—";
  return new Intl.DateTimeFormat("en-BD", {
    timeZone: "Asia/Dhaka",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

function orderDate(date: Date): string {
  return new Intl.DateTimeFormat("en-BD", {
    timeZone: "Asia/Dhaka",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function expenseTypeLabel(value: string): string {
  return value.toLowerCase().replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function emptyStock(productId: string): WorkspaceStock {
  return {
    productId,
    available: 0,
    booked: 0,
    inAir: 0,
    lostInAir: 0,
    incoming: 0,
    outgoing: 0,
    damaged: 0,
    complete: 0,
    lost: 0,
  };
}

function toWorkspaceOrder(order: {
  id: string;
  code: string;
  storeId: string;
  customerId: string | null;
  channel: OrderChannel;
  status: OrderStatus;
  settlementStatus?: "NOT_APPLICABLE" | "UNSETTLED" | "IN_PAYMENT" | "SETTLED";
  customerName: string;
  customerPhone: string | null;
  deliveryAddress: string | null;
  orderDiscount: { toFixed: (digits: number) => string };
  deliveryCharge: { toFixed: (digits: number) => string };
  customerCollectable: { toFixed: (digits: number) => string };
  advanceAmount?: { toFixed: (digits: number) => string };
  inStoreCollected?: { toFixed: (digits: number) => string };
  courierCollected?: { toFixed: (digits: number) => string } | null;
  holdUntil: Date | null;
  createdAt: Date;
  labels: { text: string; type: "DANGER" | "ATTENTION" | "POSITIVE" | "GENERAL"; source: "SYSTEM" | "MANUAL" }[];
  consignments: {
    providerConsignmentId: string | null;
    stableReference: string;
    status: string;
    bookedAt: Date | null;
    courierAccount: { name: string; provider: string };
  }[];
  lines: {
    id: string;
    stockItemId: string;
    titleSnapshot: string;
    skuSnapshot: string;
    variantSnapshot: string | null;
    quantity: number;
    status: OrderLineStatus;
    unitPrice: { toFixed: (digits: number) => string };
    lineDiscount: { toFixed: (digits: number) => string };
    lineTotal: { toFixed: (digits: number) => string };
  }[];
}, canViewPayments: boolean, canViewInStorePayments: boolean): WorkspaceOrder {
  const firstLine = order.lines[0];
  const activeConsignment = order.consignments.find(
    (consignment) => consignment.bookedAt !== null && consignment.status !== "CANCELLED",
  );
  const collected = canViewPayments
    ? (
        Number(order.advanceAmount?.toFixed(2) ?? 0) +
        Number(order.inStoreCollected?.toFixed(2) ?? 0) +
        Number(order.courierCollected?.toFixed(2) ?? 0)
      ).toFixed(2)
    : canViewInStorePayments && order.channel === "IN_STORE"
      ? order.inStoreCollected?.toFixed(2) ?? "0.00"
      : null;
  return {
    id: order.code,
    recordId: order.id,
    storeId: order.storeId,
    customerId: order.customerId,
    customer: order.customerName,
    phone: order.customerPhone ?? "",
    address: order.deliveryAddress ?? "",
    channel: orderChannelLabels[order.channel],
    status: orderStatusLabels[order.status],
    product: firstLine?.titleSnapshot ?? "No line items",
    sku: firstLine?.skuSnapshot ?? "—",
    variant: firstLine?.variantSnapshot ?? "—",
    quantity: order.lines.reduce((quantity, line) => quantity + line.quantity, 0),
    lines: order.lines.map((line) => ({
      id: line.id,
      stockItemId: line.stockItemId,
      product: line.titleSnapshot,
      sku: line.skuSnapshot,
      variant: line.variantSnapshot ?? "—",
      quantity: line.quantity,
      status: orderStatusLabels[line.status as unknown as OrderStatus],
      unitPrice: line.unitPrice.toFixed(2),
      lineDiscount: line.lineDiscount.toFixed(2),
      lineTotal: line.lineTotal.toFixed(2),
    })),
    unitPrice: firstLine?.unitPrice.toFixed(2) ?? "0.00",
    lineDiscount: order.lines.reduce((sum, line) => sum + Number(line.lineDiscount.toFixed(2)), 0).toFixed(2),
    orderDiscount: order.orderDiscount.toFixed(2),
    deliveryCharge: order.deliveryCharge.toFixed(2),
    collectable: order.customerCollectable.toFixed(2),
    collected,
    courier: activeConsignment?.courierAccount.name ?? null,
    consignment: activeConsignment?.providerConsignmentId ?? null,
    courierBooked: Boolean(activeConsignment),
    settlementStatus: canViewPayments && order.settlementStatus
      ? ({
          NOT_APPLICABLE: "Not applicable",
          UNSETTLED: "Unsettled",
          IN_PAYMENT: "In payment",
          SETTLED: "Settled",
        } as const)[order.settlementStatus]
      : null,
    date: orderDate(order.createdAt),
    createdAt: order.createdAt.toISOString(),
    holdUntil: order.holdUntil?.toISOString().slice(0, 10) ?? null,
    labels: order.labels,
  };
}

export async function getWorkspaceData(actor: RequestActor, requestedStoreId: string | null): Promise<WorkspaceData> {
  const prisma = getPrisma();
  const accessibleStoreIds = getActorStoreScope(actor);
  const stores = accessibleStoreIds.length
    ? await prisma.store.findMany({
        where: { id: { in: accessibleStoreIds }, active: true },
        orderBy: [{ type: "asc" }, { name: "asc" }],
        select: { id: true, code: true, name: true, type: true },
      })
    : [];
  const workspaceStores: WorkspaceStore[] = stores.map((store) => ({ ...store }));
  const selectedStoreId = requestedStoreId
    ? requestedStoreId
    : actor.primaryStoreId && accessibleStoreIds.includes(actor.primaryStoreId)
      ? actor.primaryStoreId
      : stores[0]?.id ?? null;

  if (requestedStoreId) {
    try {
      assertAuthorized(actor, [], [requestedStoreId]);
    } catch {
      throw new ApplicationError("FORBIDDEN", "You do not have access to the requested store.");
    }
  }
  if (selectedStoreId && !workspaceStores.some((store) => store.id === selectedStoreId)) {
    throw new ApplicationError("FORBIDDEN", "You do not have access to the requested store.");
  }

  const canViewProducts = can(actor, "products.view");
  const canViewInventory = can(actor, "inventory.view");
  const canCreateOrders = can(actor, "orders.create");
  const canViewCosts = can(actor, "costs.view") || can(actor, "inventory.cost.view");
  const canViewOrders = can(actor, "orders.view");
  const canViewCustomers = can(actor, "customers.view");
  const canViewPurchases = can(actor, "purchases.view");
  const canViewExpenses = can(actor, "expenses.view");
  const canViewPayments = can(actor, "payments.view");
  const canViewInStorePayments = can(actor, "payments.in_store.view");

  if (!selectedStoreId) {
    return {
      activeStoreId: null,
      stores: workspaceStores,
      canViewCosts,
      canViewPayments,
      canViewInStorePayments,
      customers: [],
      orders: [],
      products: [],
      stock: [],
      purchases: [],
      expenses: [],
      racks: [],
      adjustments: [],
      readyParcel: { id: null, active: false, paused: false, orders: [], currentIndex: 0 },
    };
  }

  const [stockItems, orderRows, customerRows, purchaseRows, expenseRows, rackRows, adjustmentRows, activeBatch] = await Promise.all([
    canViewProducts || canViewInventory || canCreateOrders
      ? prisma.stockItem.findMany({
          where: { product: { active: true, archivedAt: null } },
          orderBy: [{ product: { title: "asc" } }, { sku: "asc" }],
          select: {
            id: true,
            productId: true,
            sku: true,
            variantLabel: true,
            price: true,
            currentCost: canViewCosts,
            active: true,
            product: { select: { title: true, category: { select: { name: true } } } },
            balances: {
              where: { storeId: selectedStoreId },
              select: { bucket: true, quantity: true },
            },
          },
        })
      : Promise.resolve([]),
    canViewOrders
      ? prisma.order.findMany({
          where: { storeId: selectedStoreId },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: 500,
          select: {
            id: true,
            code: true,
            storeId: true,
            customerId: true,
            channel: true,
            status: true,
            settlementStatus: canViewPayments,
            advanceAmount: canViewPayments,
            inStoreCollected: canViewPayments || canViewInStorePayments,
            courierCollected: canViewPayments,
            customerName: true,
            customerPhone: true,
            deliveryAddress: true,
            orderDiscount: true,
            deliveryCharge: true,
            customerCollectable: true,
            holdUntil: true,
            createdAt: true,
            labels: { orderBy: { createdAt: "asc" }, select: { text: true, type: true, source: true } },
            consignments: {
              where: { status: { not: "CANCELLED" } },
              orderBy: [{ bookedAt: "desc" }, { id: "desc" }],
              take: 1,
              select: {
                providerConsignmentId: true,
                stableReference: true,
                status: true,
                bookedAt: true,
                courierAccount: { select: { name: true, provider: true } },
              },
            },
            lines: {
              orderBy: { id: "asc" },
              select: {
                id: true,
                stockItemId: true,
                titleSnapshot: true,
                skuSnapshot: true,
                variantSnapshot: true,
                quantity: true,
                status: true,
                unitPrice: true,
                lineDiscount: true,
                lineTotal: true,
              },
            },
          },
        })
      : Promise.resolve([]),
    canViewCustomers
      ? prisma.customer.findMany({
          where: {
            active: true,
            archivedAt: null,
            storeLinks: { some: { storeId: selectedStoreId } },
          },
          orderBy: [{ name: "asc" }, { createdAt: "desc" }],
          select: {
            id: true,
            name: true,
            phone: true,
            alternatePhone: true,
            addresses: {
              orderBy: [{ isDefault: "desc" }, { id: "asc" }],
              take: 1,
              select: { address: true, district: true, upazila: true },
            },
          },
        })
      : Promise.resolve([]),
    canViewPurchases
      ? prisma.purchase.findMany({
          where: { storeId: selectedStoreId },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: 500,
          select: {
            id: true,
            code: true,
            supplierName: true,
            status: true,
            extraCharge: canViewCosts,
            createdAt: true,
            store: { select: { id: true, name: true } },
            lines: {
              select: {
                stockItemId: true,
                titleSnapshot: true,
                skuSnapshot: true,
                orderedQty: true,
                receivedQty: true,
                lostQty: true,
                unitCost: canViewCosts,
              },
            },
          },
        })
      : Promise.resolve([]),
    canViewExpenses
      ? prisma.expense.findMany({
          where: { OR: [{ storeId: selectedStoreId }, { storeId: null }] },
          orderBy: [{ expenseDate: "desc" }, { createdAt: "desc" }],
          take: 500,
          select: {
            id: true,
            type: true,
            amount: true,
            expenseDate: true,
            note: true,
            storeId: true,
            store: { select: { name: true } },
          },
        })
      : Promise.resolve([]),
    can(actor, "inventory.racks.view")
      ? prisma.inventoryRack.findMany({
          where: { storeId: selectedStoreId, active: true },
          orderBy: { number: "asc" },
          select: {
            id: true,
            number: true,
            label: true,
            stock: {
              where: { quantity: { gt: 0 } },
              orderBy: { stockItem: { sku: "asc" } },
              select: {
                stockItemId: true,
                quantity: true,
                version: true,
                stockItem: { select: { sku: true, product: { select: { title: true } } } },
              },
            },
          },
        })
      : Promise.resolve([]),
    can(actor, "inventory.adjust.approve")
      ? prisma.inventoryAdjustment.findMany({
          where: { storeId: selectedStoreId, status: "DRAFT" },
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            code: true,
            note: true,
            reason: true,
            createdById: true,
            lines: {
              select: {
                stockItemId: true,
                quantity: true,
                stockItem: { select: { sku: true } },
              },
            },
          },
        })
      : Promise.resolve([]),
    can(actor, "inventory.ready_parcel.view")
      ? prisma.readyParcelBatch.findFirst({
          where: { storeId: selectedStoreId, status: { in: ["ACTIVE", "PAUSED"] } },
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            status: true,
            currentPosition: true,
            entries: {
              orderBy: { sequence: "asc" },
              select: {
                orderId: true,
                decision: true,
                frozenAllocations: true,
                frozenAt: true,
                order: {
                  select: {
                    id: true,
                    lines: { orderBy: { id: "asc" }, select: { id: true, stockItemId: true, quantity: true, skuSnapshot: true } },
                  },
                },
              },
            },
          },
        })
      : Promise.resolve(null),
  ]);

  const products: WorkspaceProduct[] = stockItems.map((item) => ({
    id: item.id,
    productRecordId: item.productId,
    title: item.product.title,
    sku: item.sku,
    variant: item.variantLabel ?? "Standard",
    category: item.product.category?.name ?? "Uncategorised",
    price: item.price.toFixed(2),
    cost: canViewCosts ? item.currentCost?.toFixed(2) ?? "0.00" : null,
    available: canViewInventory ? item.balances.find((balance) => balance.bucket === "AVAILABLE")?.quantity ?? 0 : 0,
    imageTone: "mint",
    archived: !item.active,
  }));
  const stock: WorkspaceStock[] = canViewInventory ? stockItems.map((item) => {
    const totals = emptyStock(item.id);
    for (const balance of item.balances) {
      if (balance.bucket === "IN_AIR") totals.inAir = balance.quantity;
      if (balance.bucket === "LOST_IN_AIR") totals.lostInAir = balance.quantity;
      if (balance.bucket === "AVAILABLE") totals.available = balance.quantity;
      if (balance.bucket === "BOOKED") totals.booked = balance.quantity;
      if (balance.bucket === "INCOMING_TRANSIT") totals.incoming = balance.quantity;
      if (balance.bucket === "OUTGOING_TRANSIT") totals.outgoing = balance.quantity;
      if (balance.bucket === "DAMAGED") totals.damaged = balance.quantity;
      if (balance.bucket === "COMPLETE") totals.complete = balance.quantity;
      if (balance.bucket === "LOST") totals.lost = balance.quantity;
    }
    return totals;
  }) : [];
  const orders = orderRows.map((order) => toWorkspaceOrder(order, canViewPayments, canViewInStorePayments));
  const customers: WorkspaceCustomer[] = customerRows.map((customer) => {
    const address = customer.addresses[0];
    return {
      id: customer.id,
      name: customer.name,
      phone: customer.phone ?? "",
      alternatePhone: customer.alternatePhone ?? "",
      address: address ? [address.address, address.upazila, address.district].filter(Boolean).join(", ") : "",
      active: true,
    };
  });
  const purchases: WorkspacePurchase[] = purchaseRows.map((purchase) => {
    const ordered = purchase.lines.reduce((sum, line) => sum + line.orderedQty, 0);
    const received = purchase.lines.reduce((sum, line) => sum + line.receivedQty, 0);
    const pending = purchase.lines.reduce((sum, line) => sum + line.orderedQty - line.receivedQty - line.lostQty, 0);
    const total = canViewCosts
      ? purchase.lines.reduce(
          (sum, line) => sum + Number(line.unitCost?.toFixed(2) ?? 0) * line.orderedQty,
          Number(purchase.extraCharge?.toFixed(2) ?? 0),
        )
      : null;
    return {
      id: purchase.code,
      recordId: purchase.id,
      supplier: purchase.supplierName,
      store: purchase.store.name,
      storeId: purchase.store.id,
      status: purchaseStatusLabels[purchase.status],
      ordered,
      received,
      pending,
      total: total?.toFixed(2) ?? null,
      date: formatDate(purchase.createdAt),
      lines: purchase.lines.map((line) => ({
        stockItemId: line.stockItemId,
        product: line.titleSnapshot,
        sku: line.skuSnapshot,
        quantityPending: line.orderedQty - line.receivedQty - line.lostQty,
      })),
    };
  });
  const expenses: WorkspaceExpense[] = expenseRows.map((expense) => ({
    id: expense.id,
    type: expenseTypeLabel(expense.type),
    store: expense.store?.name ?? "All stores",
    storeId: expense.storeId,
    amount: expense.amount.toFixed(2),
    date: formatDate(expense.expenseDate),
    note: expense.note ?? expenseTypeLabel(expense.type),
  }));
  const racks: WorkspaceRack[] = rackRows.map((rack) => ({
    id: rack.id,
    number: rack.number,
    label: rack.label ?? "",
    stock: rack.stock.map((item) => ({
      stockItemId: item.stockItemId,
      sku: item.stockItem.sku,
      product: item.stockItem.product.title,
      quantity: item.quantity,
      version: item.version,
    })),
  }));
  const adjustments: WorkspaceAdjustment[] = adjustmentRows.map((adjustment) => ({
    id: adjustment.id,
    code: adjustment.code,
    note: adjustment.note,
    reason: adjustment.reason,
    createdById: adjustment.createdById,
    lines: adjustment.lines.map((line) => ({
      stockItemId: line.stockItemId,
      sku: line.stockItem.sku,
      quantity: line.quantity,
    })),
  }));

  let readyParcel: ReadyParcelWorkspace = {
    id: activeBatch?.id ?? null,
    active: Boolean(activeBatch),
    paused: activeBatch?.status === "PAUSED",
    currentIndex: activeBatch?.currentPosition ?? 0,
    orders: [],
  };
  if (activeBatch) {
    const candidateRows = await prisma.rackStock.findMany({
      where: { rack: { storeId: selectedStoreId, active: true }, quantity: { gt: 0 } },
      select: {
        rackId: true,
        stockItemId: true,
        quantity: true,
        version: true,
        rack: { select: { number: true } },
        stockItem: {
          select: {
            rackPendings: { where: { storeId: selectedStoreId, status: "OPEN" }, select: { id: true } },
          },
        },
      },
    });
    const candidates: RackCandidate[] = candidateRows.map((row) => ({
      rackId: row.rackId,
      rackNumber: row.rack.number,
      stockItemId: row.stockItemId,
      quantity: row.quantity,
      version: row.version,
      hasPendingWork: row.stockItem.rackPendings.length > 0,
    }));
    readyParcel = {
      ...readyParcel,
      orders: activeBatch.entries.map((entry) => {
        const decision = {
          UNPROCESSED: "Unprocessed",
          PACKAGED: "Packaged",
          SKIPPED: "Skipped",
        }[entry.decision] as ReadyParcelWorkspace["orders"][number]["decision"];
        const savedAllocations = Array.isArray(entry.frozenAllocations)
          ? (entry.frozenAllocations as ReadyParcelWorkspace["orders"][number]["racks"])
          : [];
        let racksForOrder = savedAllocations;
        if (racksForOrder.length === 0 && decision === "Unprocessed") {
          const allocations: ReadyParcelWorkspace["orders"][number]["racks"] = [];
          for (const line of entry.order.lines) {
            try {
              allocations.push(
                ...pickFromRacks(line.stockItemId, line.quantity, candidates).map((allocation) => ({
                  ...allocation,
                  stockItemId: line.stockItemId,
                })),
              );
            } catch {
              // An empty suggestion is rendered as a real rack-stock shortage.
            }
          }
          racksForOrder = allocations;
        }
        return {
          orderId: orderRows.find((order) => order.id === entry.orderId)?.code ?? entry.orderId,
          decision,
          racks: racksForOrder,
          frozen: entry.frozenAllocations !== null && entry.frozenAt !== null,
        };
      }),
    };
  }

  return {
    activeStoreId: selectedStoreId,
    stores: workspaceStores,
    canViewCosts,
    canViewPayments,
    canViewInStorePayments,
    customers,
    orders,
    products,
    stock,
    purchases,
    expenses,
    racks,
    adjustments,
    readyParcel,
  };
}
