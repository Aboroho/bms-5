"use client";

import { useMemo, useState } from "react";
import { ArrowRight, Bell, Boxes, ChartNoAxesCombined, Check, ChevronDown, CircleAlert, ClipboardList, Home, LifeBuoy, Menu, Package, PackageCheck, Search, Settings2, ShoppingBag, Store, UsersRound, WalletCards, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useWorkspaceData } from "@/components/hooks/use-workspace-data";
import { demoRackStock } from "@/shared/data/demo-data";
import { pickFromRacks, rackStockKey, validateFrozenAllocation } from "@/modules/inventory/domain/policies/rack-picking.policy";
import { OrderFormDialog, type NewOrderInput } from "@/modules/orders/presentation/forms/order-form";
import { DashboardOverview } from "@/modules/reports/presentation/components/dashboard-overview";
import { OrdersScreen } from "@/modules/orders/presentation/components/order-list";
import { OrderDetailDialog, type OrderAction } from "@/modules/orders/presentation/components/order-detail";
import { ProductsScreen } from "@/modules/catalogue/presentation/components/product-list";
import { InventoryScreen } from "@/modules/inventory/presentation/components/inventory-screen";
import { ReadyParcelScreen } from "@/modules/inventory/presentation/components/ready-parcel-workspace";
import { PurchasesScreen } from "@/modules/purchasing/presentation/components/purchases-screen";
import { CustomersScreen } from "@/modules/customers/presentation/components/customers-screen";
import { FinanceScreen } from "@/modules/expenses/presentation/components/finance-screen";
import { ReportsScreen } from "@/modules/reports/presentation/components/reports-screen";
import { SettingsScreen } from "@/modules/settings/presentation/components/settings-screen";
import { calculateOrderPricing } from "@/modules/orders/domain/policies/order-pricing.policy";
import { assertOrderTransition, type InternalOrderStatus } from "@/modules/orders/domain/policies/order-status.policy";
import { validateReadyParcelConfirmation } from "@/modules/inventory/domain/policies/ready-parcel.policy";
import { assertReturnReceipt, returnOutcome } from "@/modules/returns-exchanges/domain/policies/return-outcome.policy";
import { assertNewHoldUntil } from "@/shared/utilities/business-date";
import { normalizeBangladeshPhone } from "@/shared/utilities/bangladesh-phone";
import { money } from "@/shared/domain/money";
import type { WorkspaceOrder, WorkspaceProduct, WorkspaceStock } from "@/shared/types/workspace";
import type { AdjustmentKind } from "@/modules/inventory/presentation/forms/adjustment-form";
import type { NewProductInput } from "@/modules/catalogue/presentation/forms/product-form";
import type { NewPurchaseInput } from "@/modules/purchasing/presentation/forms/purchase-form";

const navigation: { title: string; items: { id: string; label: string; icon: LucideIcon; badge?: string }[] }[] = [
  { title: "Workspace", items: [{ id: "overview", label: "Overview", icon: Home }] },
  { title: "Commerce", items: [{ id: "orders", label: "Orders", icon: ShoppingBag, badge: "7" }, { id: "ready-parcel", label: "Ready Parcel", icon: PackageCheck }] },
  { title: "Stock & supply", items: [{ id: "products", label: "Products", icon: Package }, { id: "inventory", label: "Inventory", icon: Boxes }, { id: "purchases", label: "Purchases", icon: ClipboardList }] },
  { title: "People & finance", items: [{ id: "customers", label: "Customers", icon: UsersRound }, { id: "finance", label: "Finance", icon: WalletCards }, { id: "reports", label: "Reports", icon: ChartNoAxesCombined }] },
];
const screenNames: Record<string, string> = { overview: "Overview", orders: "Orders", "ready-parcel": "Ready Parcel", products: "Products", inventory: "Inventory", purchases: "Purchases", customers: "Customers", finance: "Finance", reports: "Reports", settings: "Settings" };
const stores = ["Bogura Main Store", "Rajshahi Warehouse", "Dhaka Gulshan"];

export function WorkspaceShell() {
  const { data, setData, hydrated } = useWorkspaceData();
  const [screen, setScreen] = useState("overview");
  const [activeStore, setActiveStore] = useState(stores[0]!);
  const [storeMenu, setStoreMenu] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [globalSearch, setGlobalSearch] = useState("");
  const [showNotifications, setShowNotifications] = useState(false);
  const [createOrderOpen, setCreateOrderOpen] = useState(false);
  const [orderFormSession, setOrderFormSession] = useState(0);
  const [selectedOrder, setSelectedOrder] = useState<WorkspaceOrder | null>(null);
  const [toast, setToast] = useState("");
  const [businessName, setBusinessName] = useState("Boroho Retail Co.");

  const notify = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 3300);
  };
  const goTo = (next: string) => {
    if (!(next in screenNames)) return;
    setScreen(next);
    setMobileNav(false);
    setShowNotifications(false);
  };
  const openCreateOrder = () => {
    setOrderFormSession((session) => session + 1);
    setCreateOrderOpen(true);
  };

  const globalResults = useMemo(() => {
    const query = globalSearch.trim().toLowerCase();
    if (!query) return [];
    return [
      ...data.orders.filter((order) => `${order.id} ${order.customer} ${order.phone} ${order.consignment ?? ""}`.toLowerCase().includes(query)).slice(0, 4).map((order) => ({ title: order.id, detail: `${order.customer} · ${order.status}`, kind: "Order", action: () => { setSelectedOrder(order); setShowSearch(false); } })),
      ...data.products.filter((product) => `${product.title} ${product.sku} ${product.variant}`.toLowerCase().includes(query)).slice(0, 3).map((product) => ({ title: product.title, detail: `${product.variant} · ${product.sku}`, kind: "Product", action: () => { goTo("products"); setShowSearch(false); } })),
    ];
  }, [data.orders, data.products, globalSearch]);

  function createOrder(input: NewOrderInput) {
    try {
      const phone = normalizeBangladeshPhone(input.phone);
      if (input.holdUntil) assertNewHoldUntil(input.holdUntil);
      const product = data.products.find((item) => item.id === input.productId && !item.archived);
      if (!product) throw new Error("Select an active sellable product.");
      const currentStock = data.stock.find((item) => item.productId === product.id);
      const available = currentStock?.available ?? product.available;
      const priced = calculateOrderPricing({ lines: [{ quantity: input.quantity, unitPrice: product.price, lineDiscount: input.lineDiscount }], orderDiscount: { kind: "FIXED", amount: input.orderDiscount }, deliveryCharge: input.deliveryCharge, amountAlreadyPaid: input.channel === "In-store" ? 0 : input.advance });
      const isCounter = input.channel === "In-store";
      if (isCounter && available < input.quantity) throw new Error("A counter sale needs sufficient Available stock.");
      const canReserve = available >= input.quantity;
      const status: WorkspaceOrder["status"] = isCounter ? "Delivered" : canReserve ? "Pending" : "Pre-order";
      const collected = isCounter ? priced.customerCollectable : money(input.advance);
      const idNumber = Math.max(24018, ...data.orders.map((order) => Number(order.id.replace("BMS-", "")) || 0)) + 1;
      const newOrder: WorkspaceOrder = {
        id: `BMS-${idNumber}`,
        customer: input.customer,
        phone,
        address: input.address,
        channel: input.channel,
        status,
        product: product.title,
        sku: product.sku,
        variant: product.variant,
        quantity: input.quantity,
        unitPrice: money(product.price),
        lineDiscount: priced.lines[0]!.lineDiscount,
        orderDiscount: priced.orderDiscount,
        deliveryCharge: isCounter ? "0.00" : priced.customerCollectable === "0.00" ? "0.00" : money(input.deliveryCharge),
        collectable: priced.customerCollectable,
        collected,
        courier: null,
        consignment: null,
        courierBooked: false,
        date: input.orderDate ? formatDate(input.orderDate) : `Today, ${new Intl.DateTimeFormat("en-BD", { hour: "numeric", minute: "2-digit" }).format(new Date())}`,
        holdUntil: input.holdUntil || null,
        labels: [],
      };
      if (input.advance !== "0" && Number(input.advance) > 0) newOrder.labels.push({ text: "Advance received", type: "POSITIVE", source: "SYSTEM" });
      const newStock = currentStock ? { ...currentStock } : emptyStock(product.id);
      if (isCounter) { newStock.available -= input.quantity; newStock.complete += input.quantity; }
      else if (canReserve) { newStock.available -= input.quantity; newStock.booked += input.quantity; }
      const updatedStock = data.stock.some((item) => item.productId === product.id) ? data.stock.map((item) => item.productId === product.id ? newStock : item) : [...data.stock, newStock];
      const knownCustomer = data.customers.some((customer) => customer.name === input.customer && customer.phone === phone);
      const customers = knownCustomer ? data.customers : [...data.customers, { id: `CUS-${Date.now()}`, name: input.customer, phone, alternatePhone: "", address: input.address, active: true }];
      setData({ ...data, customers, orders: [newOrder, ...data.orders], stock: updatedStock, products: data.products.map((item) => item.id === product.id ? { ...item, available: newStock.available } : item) });
      setCreateOrderOpen(false);
      notify(isCounter ? `${newOrder.id} completed at the counter.` : canReserve ? `${newOrder.id} created and stock reserved.` : `${newOrder.id} created as Pre-order; no stock was reserved.`);
    } catch (error) {
      notify(error instanceof Error ? error.message : "The order could not be created.");
    }
  }

  function changeOrder(order: WorkspaceOrder, action: OrderAction) {
    try {
      const mappedStatus: Record<WorkspaceOrder["status"], InternalOrderStatus> = {
        Pending: "PENDING", Confirmed: "CONFIRMED", "Pre-order": "PRE_ORDER", "On hold": "ON_HOLD", "Ready to dispatch": "READY_TO_DISPATCH", Packaged: "PACKAGED", Dispatched: "DISPATCHED", Delivered: "DELIVERED", "Return processing": "RETURN_PROCESSING", "Exchange processing": "EXCHANGE_PROCESSING", Returned: "RETURNED", Exchanged: "EXCHANGED", Damaged: "DAMAGED", Lost: "LOST", "Partially delivered": "PARTIALLY_DELIVERED", "Partially exchanged": "PARTIALLY_EXCHANGED", "PD processing": "PD_PROCESSING", "PX processing": "PX_PROCESSING", Cancelled: "CANCELLED", Mixed: "MIXED",
      };
      let newStatus = order.status;
      let nextOrder: WorkspaceOrder = { ...order };
      const inventoryChanges = new Map<string, Partial<WorkspaceStock>>();
      const stock = (productId: string) => data.stock.find((row) => row.productId === productId) ?? emptyStock(productId);
      if (action === "confirm") {
        assertOrderTransition(mappedStatus[order.status], "CONFIRMED", { source: "MANUAL" });
        newStatus = "Confirmed";
      } else if (action === "book") {
        assertOrderTransition(mappedStatus[order.status], "READY_TO_DISPATCH", { source: "COURIER_BOOKING", courierBooked: true });
        newStatus = "Ready to dispatch";
        nextOrder = { ...nextOrder, courier: "Steadfast", consignment: `SFD-${Math.floor(950000 + Math.random() * 49000)}`, courierBooked: true };
      } else if (action === "dispatch") {
        const wasPackaged = order.status === "Packaged";
        assertOrderTransition(mappedStatus[order.status], "DISPATCHED", { source: "PHYSICAL_HANDOFF", courierBooked: order.courierBooked });
        if (!wasPackaged) {
          const current = stock(data.products.find((product) => product.sku === order.sku)?.id ?? "");
          if (current.booked < order.quantity) throw new Error("The order reservation changed. Reload before dispatching.");
          inventoryChanges.set(current.productId, { booked: current.booked - order.quantity, outgoing: current.outgoing + order.quantity });
        }
        newStatus = "Dispatched";
      } else if (action === "deliver") {
        if (order.status !== "Dispatched") throw new Error("Only dispatched orders can be recorded as delivered.");
        const current = stock(data.products.find((product) => product.sku === order.sku)?.id ?? "");
        if (current.outgoing < order.quantity) throw new Error("Outgoing stock is insufficient for this delivery outcome.");
        inventoryChanges.set(current.productId, { outgoing: current.outgoing - order.quantity, complete: current.complete + order.quantity });
        newStatus = "Delivered";
        nextOrder = { ...nextOrder, collected: order.collectable };
      } else if (action === "return") {
        if (order.status !== "Delivered" && order.status !== "Dispatched") throw new Error("Only physically delivered or dispatched quantities can begin a return.");
        const current = stock(data.products.find((product) => product.sku === order.sku)?.id ?? "");
        if (order.status === "Delivered") {
          if (current.complete < order.quantity) throw new Error("Completed inventory is insufficient to start the return.");
          inventoryChanges.set(current.productId, { complete: current.complete - order.quantity, incoming: current.incoming + order.quantity });
        } else {
          if (current.outgoing < order.quantity) throw new Error("Outgoing inventory is insufficient to start the courier return.");
          inventoryChanges.set(current.productId, { outgoing: current.outgoing - order.quantity, incoming: current.incoming + order.quantity });
        }
        newStatus = "Return processing";
      } else if (action === "accept-return" || action === "damage-return" || action === "lose-return") {
        const current = stock(data.products.find((product) => product.sku === order.sku)?.id ?? "");
        assertReturnReceipt({ status: mappedStatus[order.status], incomingQuantity: current.incoming, requestedQuantity: order.quantity });
        const disposition = action === "accept-return" ? "SELLABLE" : action === "damage-return" ? "DAMAGED" : "LOST";
        const outcome = returnOutcome(disposition);
        if (current.incoming < order.quantity) throw new Error("Incoming transit changed. Reload before inspecting this return.");
        inventoryChanges.set(current.productId, {
          incoming: current.incoming - order.quantity,
          ...(outcome.destinationBucket === "AVAILABLE" ? { available: current.available + order.quantity } : {}),
          ...(outcome.destinationBucket === "DAMAGED" ? { damaged: current.damaged + order.quantity } : {}),
          ...(outcome.destinationBucket === "LOST" ? { lost: current.lost + order.quantity } : {}),
        });
        newStatus = outcome.orderStatus === "RETURNED" ? "Returned" : outcome.orderStatus === "DAMAGED" ? "Damaged" : "Lost";
      } else if (action === "cancel") {
        assertOrderTransition(mappedStatus[order.status], "CANCELLED", { source: "MANUAL" });
        if (order.status === "Pending" || order.status === "Confirmed") {
          const current = stock(data.products.find((product) => product.sku === order.sku)?.id ?? "");
          if (current.booked < order.quantity) throw new Error("Booked stock changed. Reload before cancelling.");
          inventoryChanges.set(current.productId, { booked: current.booked - order.quantity, available: current.available + order.quantity });
        }
        newStatus = "Cancelled";
      }
      nextOrder = { ...nextOrder, status: newStatus };
      const changedStocks = data.stock.map((item) => {
        const change = inventoryChanges.get(item.productId);
        return change ? { ...item, ...change } : item;
      });
      setData({ ...data, orders: data.orders.map((item) => item.id === order.id ? nextOrder : item), stock: changedStocks, products: data.products.map((product) => { const update = changedStocks.find((item) => item.productId === product.id); return update ? { ...product, available: update.available } : product; }) });
      setSelectedOrder(nextOrder);
      notify(`${order.id} updated to ${newStatus}.`);
    } catch (error) {
      notify(error instanceof Error ? error.message : "This order action is not available.");
    }
  }

  function addOrderLabel(order: WorkspaceOrder, text: string) {
    const updated = { ...order, labels: [...order.labels, { text, type: "ATTENTION" as const, source: "MANUAL" as const }] };
    setData({ ...data, orders: data.orders.map((item) => item.id === order.id ? updated : item) });
    setSelectedOrder(updated);
    notify("Manual order label added.");
  }

  function addProduct(input: NewProductInput) {
    if (data.products.some((product) => product.sku.toLowerCase() === input.sku.toLowerCase())) { notify("That SKU already exists."); return; }
    const product: WorkspaceProduct = { id: `prod-${Date.now()}`, title: input.title, sku: input.sku, variant: input.variant, category: input.category, price: money(input.price), cost: money(input.cost), available: input.openingStock, imageTone: "mint" };
    setData({ ...data, products: [...data.products, product], stock: [...data.stock, { ...emptyStock(product.id), available: input.openingStock }] });
    notify(`${input.title} · ${input.variant} added to the demo catalogue.`);
  }

  function archiveProduct(productId: string) {
    setData({ ...data, products: data.products.map((product) => product.id === productId ? { ...product, archived: true } : product) });
    notify("Product archived. Historical records are retained.");
  }

  function adjustStock(input: { productId: string; quantity: number; kind: AdjustmentKind; reason: string }) {
    const current = data.stock.find((item) => item.productId === input.productId) ?? emptyStock(input.productId);
    if ((input.kind === "decrease" || input.kind === "damage") && current.available < input.quantity) { notify("Adjustment rejected: not enough Available stock."); return; }
    if (input.kind === "recovery" && current.damaged < input.quantity) { notify("Adjustment rejected: not enough damaged stock to recover."); return; }
    const next = { ...current };
    if (input.kind === "increase") next.available += input.quantity;
    if (input.kind === "decrease") next.available -= input.quantity;
    if (input.kind === "damage") { next.available -= input.quantity; next.damaged += input.quantity; }
    if (input.kind === "recovery") { next.damaged -= input.quantity; next.available += input.quantity; }
    const rows = data.stock.some((item) => item.productId === input.productId) ? data.stock.map((item) => item.productId === input.productId ? next : item) : [...data.stock, next];
    setData({ ...data, stock: rows, products: data.products.map((product) => product.id === input.productId ? { ...product, available: next.available } : product) });
    notify(`Adjustment posted: ${input.quantity} unit${input.quantity === 1 ? "" : "s"}. ${input.reason}`);
  }

  function createPurchase(input: NewPurchaseInput) {
    const product = data.products.find((item) => item.id === input.productId);
    if (!product || input.quantity <= 0 || !Number.isSafeInteger(input.quantity)) { notify("Purchase requires a valid SKU and positive whole quantity."); return; }
    const idNumber = Math.max(86, ...data.purchases.map((purchase) => Number(purchase.id.replace("PO-", "")) || 0)) + 1;
    const nextPurchase = { id: `PO-${String(idNumber).padStart(4, "0")}`, supplier: input.supplier, store: activeStore, status: "Pending" as const, ordered: input.quantity, received: 0, pending: input.quantity, total: (Number(input.unitCost) * input.quantity + Number(input.extraCharge)).toLocaleString("en-BD", { minimumFractionDigits: 2 }), date: "Today" };
    const current = data.stock.find((item) => item.productId === input.productId) ?? emptyStock(input.productId);
    const updated = { ...current, inAir: current.inAir + input.quantity };
    setData({ ...data, purchases: [nextPurchase, ...data.purchases], stock: data.stock.some((item) => item.productId === input.productId) ? data.stock.map((item) => item.productId === input.productId ? updated : item) : [...data.stock, updated] });
    notify(`${nextPurchase.id} created. ${input.quantity} units moved into purchase in-air.`);
  }

  function receivePurchase(purchaseId: string, quantity: number, productId: string) {
    const purchase = data.purchases.find((item) => item.id === purchaseId);
    const current = data.stock.find((item) => item.productId === productId);
    if (!purchase || quantity <= 0 || !Number.isSafeInteger(quantity) || quantity > purchase.pending) { notify("Receipt exceeds the purchase's current pending quantity."); return; }
    if (!current || current.inAir < quantity) { notify("Receipt rejected: the selected purchase line has insufficient IN_AIR quantity."); return; }
    const pending = purchase.pending - quantity; const received = purchase.received + quantity;
    const updatedStock = { ...current, inAir: current.inAir - quantity, available: current.available + quantity };
    setData({ ...data, purchases: data.purchases.map((item) => item.id === purchaseId ? { ...item, received, pending, status: pending === 0 ? "Complete" : "Partially received" } : item), stock: data.stock.map((item) => item.productId === productId ? updatedStock : item), products: data.products.map((item) => item.id === productId ? { ...item, available: updatedStock.available } : item) });
    notify(`${quantity} unit${quantity === 1 ? "" : "s"} received into Available stock.`);
  }

  function completePurchase(purchaseId: string) {
    const purchase = data.purchases.find((item) => item.id === purchaseId);
    if (!purchase || purchase.pending <= 0) return;
    let remaining = purchase.pending;
    const updatedStocks = data.stock.map((item) => {
      if (remaining <= 0 || item.inAir <= 0) return item;
      const amount = Math.min(remaining, item.inAir);
      remaining -= amount;
      return { ...item, inAir: item.inAir - amount, lostInAir: (item.lostInAir ?? 0) + amount };
    });
    if (remaining > 0) { notify("Purchase could not be completed: reconcile its remaining IN_AIR lines first."); return; }
    setData({ ...data, purchases: data.purchases.map((item) => item.id === purchaseId ? { ...item, pending: 0, status: "Complete" } : item), stock: updatedStocks });
    notify(`${purchaseId} completed. Remaining pending units moved to Lost in air.`);
  }

  function createCustomer(customer: { name: string; phone: string; address: string }) {
    try {
      const phone = normalizeBangladeshPhone(customer.phone);
      setData({ ...data, customers: [...data.customers, { id: `CUS-${Date.now()}`, name: customer.name, phone, alternatePhone: "", address: customer.address, active: true }] });
      notify("Customer profile saved. Matching phone numbers are not merged.");
    } catch (error) { notify(error instanceof Error ? error.message : "Phone number is invalid."); }
  }

  function startReadyParcel() {
    const eligible = data.orders.filter((order) => order.status === "Ready to dispatch" && order.courierBooked);
    if (!eligible.length) { notify("No eligible courier-booked orders are ready for parcel preparation."); return; }
    try {
      const entries = eligible.map((order) => ({ orderId: order.id, decision: "Unprocessed" as const, racks: pickFromRacks(order.sku, order.quantity, demoRackStock), frozen: false }));
      setData({ ...data, readyParcel: { active: true, paused: false, currentIndex: 0, orders: entries } });
      notify(`Ready Parcel batch started with ${eligible.length} order${eligible.length === 1 ? "" : "s"}.`);
    } catch (error) { notify(error instanceof Error ? error.message : "Rack allocation could not be prepared."); }
  }

  function setReadyDecision(orderId: string, decision: "Packaged" | "Skipped") {
    if (data.readyParcel.paused) { notify("Resume the batch before changing an order decision."); return; }
    const index = data.readyParcel.orders.findIndex((entry) => entry.orderId === orderId);
    if (index < 0) return;
    const entry = data.readyParcel.orders[index]!;
    if (entry.frozen && decision === "Skipped") { notify("Reset this frozen pick explicitly before changing the decision."); return; }
    const nextEntries = data.readyParcel.orders.map((item) => item.orderId !== orderId ? item : {
      ...item,
      decision,
      frozen: decision === "Packaged" ? true : false,
      racks: item.racks,
    });
    const nextIndex = nextEntries.findIndex((item, itemIndex) => itemIndex > index && item.decision === "Unprocessed");
    const firstRemaining = nextEntries.findIndex((item) => item.decision === "Unprocessed");
    setData({ ...data, readyParcel: { ...data.readyParcel, orders: nextEntries, currentIndex: nextIndex >= 0 ? nextIndex : firstRemaining >= 0 ? firstRemaining : index } });
  }

  function goToReadyOrder(orderId: string) {
    const index = data.readyParcel.orders.findIndex((entry) => entry.orderId === orderId);
    if (index >= 0) setData({ ...data, readyParcel: { ...data.readyParcel, currentIndex: index } });
  }

  function resetReadyPick(orderId: string) {
    const index = data.readyParcel.orders.findIndex((entry) => entry.orderId === orderId);
    const order = data.orders.find((item) => item.id === orderId);
    if (index < 0 || !data.readyParcel.orders[index]?.frozen || !order) return;
    try {
      const racks = pickFromRacks(order.sku, order.quantity, demoRackStock);
      setData({ ...data, readyParcel: { ...data.readyParcel, currentIndex: index, orders: data.readyParcel.orders.map((entry) => entry.orderId === orderId ? { ...entry, decision: "Unprocessed", racks, frozen: false } : entry) } });
      notify("Frozen pick reset explicitly. The rack suggestion was recalculated.");
    } catch (error) { notify(error instanceof Error ? error.message : "Pick reset failed."); }
  }

  function confirmReadyParcel() {
    try {
      validateReadyParcelConfirmation(data.readyParcel.orders.map((entry) => ({ internalStatus: data.orders.find((order) => order.id === entry.orderId)?.status ?? "UNKNOWN", courierBooked: data.orders.find((order) => order.id === entry.orderId)?.courierBooked ?? false, decision: entry.decision.toUpperCase() as "UNPROCESSED" | "PACKAGED" | "SKIPPED", frozenAllocationCount: entry.frozen && entry.racks.length ? 1 : 0 })));
      const packaged = data.readyParcel.orders.filter((entry) => entry.decision === "Packaged");
      const rackVersions = new Map(demoRackStock.map((rack) => [rackStockKey(rack.rackId, rack.stockItemId), rack.version]));
      const rackQuantities = new Map(demoRackStock.map((rack) => [rackStockKey(rack.rackId, rack.stockItemId), rack.quantity]));
      const allocationsByRackStock = new Map<string, number>();
      for (const entry of packaged) {
        validateFrozenAllocation(entry.racks, rackVersions, rackQuantities);
        for (const allocation of entry.racks) {
          const key = rackStockKey(allocation.rackId, allocation.stockItemId);
          allocationsByRackStock.set(key, (allocationsByRackStock.get(key) ?? 0) + allocation.quantity);
        }
      }
      for (const [key, quantity] of allocationsByRackStock) if (quantity > (rackQuantities.get(key) ?? 0)) throw new Error("Rack allocation conflict. Review the batch before confirming.");
      for (const entry of packaged) {
        const order = data.orders.find((item) => item.id === entry.orderId);
        const product = order && data.products.find((item) => item.sku === order.sku);
        const qty = product && data.stock.find((item) => item.productId === product.id);
        if (!order || order.status !== "Ready to dispatch" || !order.courierBooked || !qty || qty.booked < order.quantity) throw new Error("Batch validation failed: order or BOOKED stock changed. Reload and review the picks.");
      }
      const stockChanges = new Map<string, WorkspaceStock>();
      for (const entry of packaged) {
        const order = data.orders.find((item) => item.id === entry.orderId)!;
        const product = data.products.find((item) => item.sku === order.sku)!;
        const current = stockChanges.get(product.id) ?? data.stock.find((item) => item.productId === product.id)!;
        if (current.booked < order.quantity) throw new Error("Batch validation failed: overlapping picks exceed booked stock.");
        stockChanges.set(product.id, { ...current, booked: current.booked - order.quantity, outgoing: current.outgoing + order.quantity });
      }
      const updatedOrders = data.orders.map((order) => packaged.some((entry) => entry.orderId === order.id) ? { ...order, status: "Packaged" as const } : order);
      const updatedStock = data.stock.map((item) => stockChanges.get(item.productId) ?? item);
      setData({ ...data, orders: updatedOrders, stock: updatedStock, products: data.products.map((product) => { const update = updatedStock.find((item) => item.productId === product.id); return update ? { ...product, available: update.available } : product; },), readyParcel: { active: false, paused: false, orders: [], currentIndex: 0 } });
      setSelectedOrder(null);
      notify(`Ready Parcel confirmed. ${packaged.length} order${packaged.length === 1 ? "" : "s"} moved to Outgoing transit.`);
    } catch (error) { notify(error instanceof Error ? error.message : "Ready Parcel batch could not be confirmed."); }
  }

  const pageContent = () => {
    if (screen === "overview") return <DashboardOverview orders={data.orders} stock={data.stock} products={data.products} onCreate={() => { setScreen("orders"); openCreateOrder(); }} onView={setSelectedOrder} onNavigate={goTo} />;
    if (screen === "orders") return <OrdersScreen orders={data.orders} products={data.products} onView={setSelectedOrder} onRequestCreate={openCreateOrder} />;
    if (screen === "products") return <ProductsScreen products={data.products} onCreate={addProduct} onArchive={archiveProduct} />;
    if (screen === "inventory") return <InventoryScreen products={data.products} stock={data.stock} onAdjust={adjustStock} onNavigate={goTo} />;
    if (screen === "ready-parcel") return <ReadyParcelScreen orders={data.orders} batch={data.readyParcel} onStart={startReadyParcel} onDecision={setReadyDecision} onGoTo={goToReadyOrder} onNavigate={goTo} onPause={() => setData({ ...data, readyParcel: { ...data.readyParcel, paused: true } })} onResume={() => setData({ ...data, readyParcel: { ...data.readyParcel, paused: false } })} onConfirm={confirmReadyParcel} onReset={resetReadyPick} />;
    if (screen === "purchases") return <PurchasesScreen purchases={data.purchases} products={data.products} onReceive={receivePurchase} onComplete={completePurchase} onCreate={createPurchase} />;
    if (screen === "customers") return <CustomersScreen customers={data.customers} orders={data.orders} onCreate={createCustomer} />;
    if (screen === "finance") return <FinanceScreen orders={data.orders} onToast={notify} />;
    if (screen === "reports") return <ReportsScreen orders={data.orders} products={data.products} stock={data.stock} purchases={data.purchases} onToast={notify} />;
    return <SettingsScreen storeName={businessName} onStoreName={setBusinessName} onToast={notify} />;
  };

  return <div className="workspace-app">
    <aside className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}>
      <div className="brand-lockup"><div className="brand-mark"><span>b</span><i /></div><div><strong>boroho</strong><small>BUSINESS SUITE</small></div><button className="mobile-close-sidebar" onClick={() => setMobileNav(false)} aria-label="Close navigation"><X size={19} /></button></div>
      <button className="sidebar-store-select" onClick={() => { setStoreMenu((value) => !value); setMobileNav(false); }}><span className="store-avatar"><Store size={16} /></span><span><small>ACTIVE LOCATION</small><strong>{activeStore}</strong></span><ChevronDown size={15} /></button>
      {storeMenu && <div className="sidebar-store-menu">{stores.map((store, index) => <button key={store} className={store === activeStore ? "selected" : ""} onClick={() => { setActiveStore(store); setStoreMenu(false); notify(`${store} selected for this local preview.`); }}><span className={`store-dot store-dot-${index}`} /><span>{store}<small>{index === 1 ? "Warehouse" : "Retail store"}</small></span>{store === activeStore && <Check size={15} />}</button>)}</div>}
      <div className="nav-groups">{navigation.map((group) => <div className="nav-group" key={group.title}><span className="nav-group-title">{group.title}</span>{group.items.map((item) => { const Icon = item.icon; return <button key={item.id} className={`nav-item ${screen === item.id ? "active" : ""}`} onClick={() => goTo(item.id)}><Icon size={18} strokeWidth={1.8} /><span>{item.label}</span>{item.badge && <i className="nav-badge">{item.badge}</i>}</button>; })}</div>)}<div className="nav-group admin-group"><span className="nav-group-title">Administration</span><button className={`nav-item ${screen === "settings" ? "active" : ""}`} onClick={() => goTo("settings")}><Settings2 size={18} strokeWidth={1.8} /><span>Settings</span></button></div></div>
      <div className="sidebar-bottom"><button className="sidebar-help" onClick={() => notify("Help centre and setup guides are included in docs/.")}><LifeBuoy size={17} /><span>Help & support</span><ArrowRight size={14} /></button><div className="sidebar-user"><div className="profile-avatar">FR</div><div className="sidebar-user-info"><strong>Farhana Rahman</strong><small>Administrator</small></div><button className="profile-more" aria-label="Account menu" onClick={() => notify("Signed in as the local demo administrator.")}>···</button></div></div>
      <span className="sidebar-version">BOROHO OPS <i /> LOCAL PREVIEW</span>
    </aside>
    {mobileNav && <button className="sidebar-backdrop" aria-label="Close navigation" onClick={() => setMobileNav(false)} />}
    <div className="workspace-main">
      <header className="topbar"><div className="topbar-left"><button className="mobile-menu-button" onClick={() => setMobileNav(true)} aria-label="Open navigation"><Menu size={20} /></button><div className="topbar-breadcrumb"><span>Workspace</span><span>/</span><strong>{screenNames[screen] ?? "Overview"}</strong></div></div><div className="topbar-actions">
        {showSearch ? <div className="global-search-wrap"><Search size={16} /><input autoFocus value={globalSearch} onChange={(event) => setGlobalSearch(event.target.value)} placeholder="Search anything…" onKeyDown={(event) => { if (event.key === "Escape") setShowSearch(false); }} /><button onClick={() => { setShowSearch(false); setGlobalSearch(""); }} aria-label="Close search"><X size={16} /></button>{globalSearch && <div className="global-search-results">{globalResults.length ? globalResults.map((result) => <button key={`${result.kind}-${result.title}`} onClick={result.action}><span className="global-result-icon">{result.kind === "Order" ? <ShoppingBag size={15} /> : <Package size={15} />}</span><span><strong>{result.title}</strong><small>{result.detail}</small></span><i>{result.kind}</i></button>) : <div className="search-no-results">No matching records found.</div>}</div>}</div> : <button className="topbar-icon" aria-label="Search" onClick={() => setShowSearch(true)}><Search size={18} /></button>}
        <div className="topbar-store-wrap"><button className="topbar-store" onClick={() => setStoreMenu((value) => !value)}><span className="store-status-dot" /><span>{activeStore}</span><ChevronDown size={14} /></button></div>
        <div className="topbar-notice-wrap"><button className={`topbar-icon notification-button ${showNotifications ? "active" : ""}`} aria-label="Notifications" onClick={() => setShowNotifications((value) => !value)}><Bell size={18} /><i /></button>{showNotifications && <div className="notification-popover"><div className="popover-header"><strong>Notifications</strong><button onClick={() => setShowNotifications(false)}>Mark all read</button></div><button className="notification-row" onClick={() => goTo("orders")}><span className="notification-dot notif-orange"><ShoppingBag size={14} /></span><span><strong>7 orders need confirmation</strong><small>Review new orders before they go out.</small><em>12 minutes ago</em></span></button><button className="notification-row" onClick={() => goTo("inventory")}><span className="notification-dot notif-red"><CircleAlert size={14} /></span><span><strong>Low stock on 3 variants</strong><small>AeroRun Flex · White 41 is nearly out.</small><em>38 minutes ago</em></span></button><button className="notification-row" onClick={() => goTo("purchases")}><span className="notification-dot notif-blue"><PackageCheck size={14} /></span><span><strong>Purchase receipt outstanding</strong><small>PO-0086 has 16 units in air.</small><em>1 hour ago</em></span></button><div className="popover-footer" onClick={() => goTo("reports")}>View operations <ArrowRight size={14} /></div></div>}</div>
        <div className="topbar-divider" /><button className="topbar-profile" onClick={() => notify("Profile settings are available from Administration.")}><span className="profile-avatar">FR</span><span className="top-profile-name">Farhana Rahman<small>Admin</small></span><ChevronDown size={14} /></button>
      </div></header>
      <div className="workspace-content" key={screen}>{pageContent()}</div>
      <footer className="workspace-footer"><span><span className="footer-status-dot" /> All systems operational</span><span>Asia/Dhaka · BDT ৳</span><span>Boroho BMS <i>·</i> Version 1.0.0</span></footer>
    </div>
    <OrderFormDialog key={orderFormSession} open={createOrderOpen} onClose={() => setCreateOrderOpen(false)} products={data.products} onSubmit={createOrder} />
    <OrderDetailDialog order={selectedOrder} onClose={() => setSelectedOrder(null)} onAction={changeOrder} onAddLabel={addOrderLabel} onPrint={(order) => { setSelectedOrder(order); window.print(); }} />
    {toast && <div className="toast-message" role="status"><span><Check size={15} /></span>{toast}<button onClick={() => setToast("")} aria-label="Dismiss message"><X size={15} /></button></div>}
    {!hydrated && <div className="workspace-loading" aria-label="Loading workspace"><div className="loading-spinner" /></div>}
  </div>;
}

function emptyStock(productId: string): WorkspaceStock { return { productId, available: 0, booked: 0, inAir: 0, lostInAir: 0, incoming: 0, outgoing: 0, damaged: 0, complete: 0, lost: 0 }; }
function formatDate(value: string) { const date = new Date(`${value}T12:00:00.000Z`); return new Intl.DateTimeFormat("en-BD", { timeZone: "Asia/Dhaka", day: "numeric", month: "short", year: "numeric" }).format(date); }
