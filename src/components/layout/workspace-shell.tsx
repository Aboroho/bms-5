"use client";

import { useCallback, useMemo, useState } from "react";
import {
  ArrowRight, Bell, Boxes, ChartNoAxesCombined, Check, ChevronDown, ClipboardList,
  Home, LifeBuoy, LogOut, Menu, Package, PackageCheck, Search, Settings2, ShoppingBag,
  Store, UsersRound, WalletCards, X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useWorkspaceData } from "@/components/hooks/use-workspace-data";
import { authClient } from "@/modules/identity-access/infrastructure/auth-client";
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
import { StoreSetupScreen } from "@/modules/settings/presentation/components/store-setup-screen";
import type { WorkspaceOrder } from "@/shared/types/workspace";
import type { AdjustmentKind } from "@/modules/inventory/presentation/forms/adjustment-form";
import type { NewProductInput } from "@/modules/catalogue/presentation/forms/product-form";
import type { NewPurchaseInput } from "@/modules/purchasing/presentation/forms/purchase-form";
import type { PermissionKey } from "@/modules/identity-access/domain/policies/permission-catalog.policy";

type NavigationItem = { id: string; label: string; icon: LucideIcon; permission?: PermissionKey };
const navigation: { title: string; items: NavigationItem[] }[] = [
  { title: "Workspace", items: [{ id: "overview", label: "Overview", icon: Home }] },
  { title: "Commerce", items: [{ id: "orders", label: "Orders", icon: ShoppingBag, permission: "orders.view" }, { id: "ready-parcel", label: "Ready Parcel", icon: PackageCheck, permission: "inventory.ready_parcel.view" }] },
  { title: "Stock & supply", items: [{ id: "products", label: "Products", icon: Package, permission: "products.view" }, { id: "inventory", label: "Inventory", icon: Boxes, permission: "inventory.view" }, { id: "purchases", label: "Purchases", icon: ClipboardList, permission: "purchases.view" }] },
  { title: "People & finance", items: [{ id: "customers", label: "Customers", icon: UsersRound, permission: "customers.view" }, { id: "finance", label: "Finance", icon: WalletCards, permission: "expenses.view" }, { id: "reports", label: "Reports", icon: ChartNoAxesCombined, permission: "reports.view" }] },
];
const screenNames: Record<string, string> = { overview: "Overview", orders: "Orders", "ready-parcel": "Ready Parcel", products: "Products", inventory: "Inventory", purchases: "Purchases", customers: "Customers", finance: "Finance", reports: "Reports", settings: "Settings" };
const screenPermissions: Partial<Record<string, PermissionKey>> = {
  orders: "orders.view",
  "ready-parcel": "inventory.ready_parcel.view",
  products: "products.view",
  inventory: "inventory.view",
  purchases: "purchases.view",
  customers: "customers.view",
  finance: "expenses.view",
  reports: "reports.view",
};

export type WorkspaceSessionUser = {
  userId: string;
  name: string;
  email: string;
  roleName: string;
  isAdministrator: boolean;
  permissions: string[];
};

type ApiError = { error?: { message?: string } };

export function WorkspaceShell({ sessionUser }: { sessionUser: WorkspaceSessionUser }) {
  const [requestedStoreId, setRequestedStoreId] = useState<string | null>(null);
  const { data, loading, error: loadError, refresh } = useWorkspaceData(requestedStoreId);
  const activeStoreId = requestedStoreId ?? data.activeStoreId;
  const activeStore = data.stores.find((store) => store.id === activeStoreId) ?? null;
  const [screen, setScreen] = useState("overview");
  const [storeMenu, setStoreMenu] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [globalSearch, setGlobalSearch] = useState("");
  const [showNotifications, setShowNotifications] = useState(false);
  const [createOrderOpen, setCreateOrderOpen] = useState(false);
  const [orderFormSession, setOrderFormSession] = useState(0);
  const [selectedOrderRecordId, setSelectedOrderRecordId] = useState<string | null>(null);
  const [toast, setToast] = useState("");
  const [actionPending, setActionPending] = useState(false);

  const can = useCallback((permission: PermissionKey) => sessionUser.isAdministrator || sessionUser.permissions.includes(permission), [sessionUser.isAdministrator, sessionUser.permissions]);
  const canManageUsers = can("users.manage");
  const canManageRoles = can("roles.manage");
  const canManageSettings = sessionUser.isAdministrator || can("settings.manage") || canManageUsers || canManageRoles;

  const notify = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 3_800);
  }, []);

  const runAction = useCallback(async (body: Record<string, unknown>, endpoint = "/api/workspace/actions") => {
    setActionPending(true);
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = (await response.json()) as ApiError & { data?: unknown };
      if (!response.ok) throw new Error(payload.error?.message ?? "The request could not be completed.");
      await refresh();
      return payload.data;
    } catch (requestError) {
      notify(requestError instanceof Error ? requestError.message : "The request could not be completed.");
      return null;
    } finally {
      setActionPending(false);
    }
  }, [notify, refresh]);

  const signOut = async () => {
    try {
      const result = await authClient.signOut();
      if (result.error) throw new Error(result.error.message || "The session could not be closed.");
      window.location.replace("/login");
    } catch (requestError) {
      notify(requestError instanceof Error ? requestError.message : "Sign out failed. Please try again.");
    }
  };

  const visibleNavigation = useMemo(() => navigation.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.permission || can(item.permission)),
  })).filter((group) => group.items.length > 0), [can]);

  const goTo = useCallback((next: string) => {
    if (!(next in screenNames) || (next === "settings" && !canManageSettings)) return;
    const requiredPermission = screenPermissions[next];
    if (requiredPermission && !can(requiredPermission)) {
      notify("Your account does not have permission to open this screen.");
      return;
    }
    setScreen(next);
    setMobileNav(false);
    setShowNotifications(false);
  }, [can, canManageSettings, notify]);

  const globalResults = useMemo(() => {
    const query = globalSearch.trim().toLowerCase();
    if (!query) return [];
    return [
      ...data.orders.filter((order) => `${order.id} ${order.customer} ${order.phone} ${order.consignment ?? ""}`.toLowerCase().includes(query)).slice(0, 4).map((order) => ({
        title: order.id, detail: `${order.customer} · ${order.status}`, kind: "Order",
        action: () => { setSelectedOrderRecordId(order.recordId); setShowSearch(false); },
      })),
      ...data.products.filter((product) => `${product.title} ${product.sku} ${product.variant}`.toLowerCase().includes(query)).slice(0, 3).map((product) => ({
        title: product.title, detail: `${product.variant} · ${product.sku}`, kind: "Product",
        action: () => { goTo("products"); setShowSearch(false); },
      })),
      ...data.customers.filter((customer) => `${customer.name} ${customer.phone}`.toLowerCase().includes(query)).slice(0, 3).map((customer) => ({
        title: customer.name, detail: customer.phone, kind: "Customer",
        action: () => { goTo("customers"); setShowSearch(false); },
      })),
    ];
  }, [data.customers, data.orders, data.products, globalSearch, goTo]);

  const selectedOrder = selectedOrderRecordId
    ? data.orders.find((order) => order.recordId === selectedOrderRecordId) ?? null
    : null;

  function openCreateOrder() {
    setOrderFormSession((session) => session + 1);
    setCreateOrderOpen(true);
  }

  async function createOrder(input: NewOrderInput) {
    if (!activeStoreId) return notify("Create or select a store before entering an order.");
    const channel = ({ Facebook: "FACEBOOK", Instagram: "INSTAGRAM", Website: "WEBSITE", "In-store": "IN_STORE", Other: "OTHER" } as const)[input.channel];
    const response = await runAction({
      storeId: activeStoreId,
      idempotencyKey: crypto.randomUUID(),
      customerName: input.customer,
      phone: input.phone,
      address: input.address,
      channel,
      lines: [{ stockItemId: input.productId, quantity: input.quantity, lineDiscount: { kind: "FIXED", amount: input.lineDiscount } }],
      orderDiscount: { kind: "FIXED", amount: input.orderDiscount },
      deliveryCharge: input.deliveryCharge,
      advanceAmount: input.advance,
      orderDate: input.orderDate || undefined,
      holdUntil: input.holdUntil || undefined,
      note: input.note,
    }, "/api/orders");
    if (response) {
      setCreateOrderOpen(false);
      notify("Order saved in PostgreSQL.");
    }
  }

  async function changeOrder(order: WorkspaceOrder, action: OrderAction, booking?: { courierName: string; consignmentId: string }) {
    const command = action === "accept-return" ? "accept-return" : action === "damage-return" ? "damage-return" : action === "lose-return" ? "lose-return" : action;
    const result = await runAction({ action: "order-action", orderId: order.recordId, command, ...(booking ?? {}) });
    if (result) {
      await refresh();
      notify(`${order.id} updated.`);
    }
  }

  async function addOrderLabel(order: WorkspaceOrder, text: string) {
    const result = await runAction({ action: "order-label", orderId: order.recordId, text });
    if (result) {
      await refresh();
      notify("Order label saved.");
    }
  }

  const pageContent = () => {
    if (screen === "overview") return <DashboardOverview
      orders={data.orders} stock={data.stock} products={data.products}
      storeName={activeStore?.name ?? "No store selected"} userName={sessionUser.name}
      canViewPayments={data.canViewPayments} canViewOrders={can("orders.view")} canViewInventory={can("inventory.view")}
      canCreateOrder={can("orders.create")} canViewPurchases={can("purchases.view")}
      canViewReadyParcel={can("inventory.ready_parcel.view")} canViewReports={can("reports.view")}
      onCreate={() => { if (can("orders.view")) goTo("orders"); openCreateOrder(); }} onView={(order) => setSelectedOrderRecordId(order.recordId)} onNavigate={goTo}
    />;
    if (screen === "orders") return <OrdersScreen orders={data.orders} products={data.products} canCreate={can("orders.create")}
      onView={(order) => setSelectedOrderRecordId(order.recordId)} onRequestCreate={openCreateOrder} />;
    if (screen === "products") return <ProductsScreen products={data.products} canCreate={can("products.create")} canArchive={can("products.archive")} canViewInventory={can("inventory.view")}
      onCreate={async (product: NewProductInput) => {
        if (!activeStoreId) return notify("Create or select a store before adding catalogue items.");
        const result = await runAction({ action: "create-product", storeId: activeStoreId, ...product });
        if (result && typeof result === "object" && "openingStockStatus" in result) {
          const status = result.openingStockStatus;
          notify(status === "DRAFT"
            ? `${product.title} saved; opening stock was submitted for independent approval.`
            : `${product.title} saved in the catalogue.`);
        }
      }}
      onArchive={(stockItemId) => { if (activeStoreId) void runAction({ action: "archive-product", storeId: activeStoreId, stockItemId }); }} />;
    if (screen === "inventory") return <InventoryScreen products={data.products} stock={data.stock}
      racks={data.racks} adjustments={data.adjustments} canAdjust={can("inventory.adjust")} canManageRacks={can("inventory.racks.manage")}
      canSetRackStock={can("inventory.racks.view") && (can("inventory.racks.in") || can("inventory.racks.out"))}
      canRackStockIn={can("inventory.racks.in")} canRackStockOut={can("inventory.racks.out")}
      canApproveAdjustments={can("inventory.adjust.approve")}
      onCreateRack={(input) => { if (activeStoreId) void runAction({ action: "create-rack", storeId: activeStoreId, ...input }); }}
      onSetRackStock={(input) => { if (activeStoreId) void runAction({ action: "set-rack-stock", storeId: activeStoreId, ...input }); }}
      onApproveAdjustment={(adjustmentId) => { if (activeStoreId) void runAction({ action: "approve-adjustment", storeId: activeStoreId, adjustmentId }); }}
      onAdjust={(input: { productId: string; quantity: number; kind: AdjustmentKind; reason: string }) => {
        if (!activeStoreId) return notify("Create or select a store before adjusting stock.");
        void runAction({ action: "adjust-stock", storeId: activeStoreId, stockItemId: input.productId, ...input }).then((result) => {
          if (result && typeof result === "object" && "status" in result) notify(result.status === "DRAFT" ? "Adjustment submitted for independent approval." : "Stock adjustment posted to the ledger.");
        });
      }} onNavigate={goTo} />;
    if (screen === "ready-parcel") return <ReadyParcelScreen orders={data.orders} batch={data.readyParcel}
      canStart={can("inventory.ready_parcel.start") && can("inventory.racks.view")} canUpdate={can("inventory.ready_parcel.update")} canConfirm={can("inventory.ready_parcel.confirm")}
      onStart={() => { if (activeStoreId) void runAction({ action: "ready-start", storeId: activeStoreId }); }}
      onDecision={(orderCode, decision) => {
        const order = data.orders.find((item) => item.id === orderCode);
        if (activeStoreId && data.readyParcel.id && order) void runAction({ action: "ready-decision", storeId: activeStoreId, batchId: data.readyParcel.id, orderId: order.recordId, decision });
      }}
      onGoTo={(orderCode) => {
        const index = data.readyParcel.orders.findIndex((entry) => entry.orderId === orderCode);
        if (activeStoreId && data.readyParcel.id && index >= 0) void runAction({ action: "ready-position", storeId: activeStoreId, batchId: data.readyParcel.id, index });
      }} onNavigate={goTo}
      onPause={() => { if (activeStoreId && data.readyParcel.id) void runAction({ action: "ready-status", storeId: activeStoreId, batchId: data.readyParcel.id, status: "PAUSED" }); }}
      onResume={() => { if (activeStoreId && data.readyParcel.id) void runAction({ action: "ready-status", storeId: activeStoreId, batchId: data.readyParcel.id, status: "ACTIVE" }); }}
      onConfirm={() => { if (activeStoreId && data.readyParcel.id) void runAction({ action: "ready-confirm", storeId: activeStoreId, batchId: data.readyParcel.id }); }}
      onReset={(orderCode) => {
        const order = data.orders.find((item) => item.id === orderCode);
        if (activeStoreId && data.readyParcel.id && order) void runAction({ action: "ready-reset", storeId: activeStoreId, batchId: data.readyParcel.id, orderId: order.recordId });
      }} />;
    if (screen === "purchases") return <PurchasesScreen purchases={data.purchases} products={data.products} storeId={activeStoreId}
      canCreate={can("purchases.create")} canReceive={can("purchases.receive")} canComplete={can("purchases.complete")} canViewCosts={data.canViewCosts}
      canExport={can("reports.view") && can("reports.export") && can("purchases.view") && data.canViewCosts} onToast={notify}
      onCreate={async (input: NewPurchaseInput) => {
        if (!activeStoreId) return notify("Create or select a store before creating a purchase.");
        const result = await runAction({ action: "create-purchase", storeId: activeStoreId, ...input, stockItemId: input.productId });
        if (result) notify("Purchase order saved; ordered units are now in the IN_AIR ledger bucket.");
      }}
      onReceive={(purchaseId, quantity, stockItemId) => {
        const purchase = data.purchases.find((item) => item.id === purchaseId || item.recordId === purchaseId);
        if (purchase) void runAction({ action: "receive-purchase", storeId: purchase.storeId, purchaseId: purchase.recordId, stockItemId, quantity, idempotencyKey: crypto.randomUUID() });
      }}
      onComplete={(purchaseId) => {
        const purchase = data.purchases.find((item) => item.id === purchaseId || item.recordId === purchaseId);
        if (purchase) void runAction({ action: "complete-purchase", storeId: purchase.storeId, purchaseId: purchase.recordId });
      }} />;
    if (screen === "customers") return <CustomersScreen customers={data.customers} orders={data.orders}
      canCreate={can("customers.create")} canViewPayments={data.canViewPayments} canViewInStorePayments={data.canViewInStorePayments}
      onCreate={(customer) => { if (activeStoreId) void runAction({ action: "create-customer", storeId: activeStoreId, ...customer }); }} />;
    if (screen === "finance") return <FinanceScreen orders={data.orders} expenses={data.expenses}
      canViewPayments={data.canViewPayments} canViewInStorePayments={data.canViewInStorePayments} canCreateExpense={can("expenses.create")}
      onCreateExpense={(expense) => {
        if (!activeStoreId) return notify("Create or select a store before recording an expense.");
        void runAction({ action: "create-expense", storeId: activeStoreId, ...expense });
      }} />;
    if (screen === "reports") return <ReportsScreen orders={data.orders} stock={data.stock}
      purchases={data.purchases} storeId={activeStoreId} storeName={activeStore?.name ?? "No store selected"}
      canViewOrders={can("orders.view")} canViewInventory={can("inventory.view")} canViewMovements={can("inventory.movements.view")}
      canViewPurchases={can("purchases.view")} canViewCosts={data.canViewCosts} canViewPayments={data.canViewPayments}
      canViewProfit={can("reports.profit") && data.canViewCosts && can("payments.view")}
      canExport={can("reports.export")} onToast={notify} />;
    return <SettingsScreen
      onToast={notify} identityAccess={{ canManageUsers, canManageRoles, isAdministrator: sessionUser.isAdministrator }}
      stores={data.stores} activeStoreId={activeStoreId}
      onCreateStore={(store) => { void runAction(store, "/api/stores").then((result) => { if (result) { setRequestedStoreId(null); notify("Location created."); } }); }} />;
  };

  const pendingCount = data.orders.filter((order) => order.status === "Pending").length;
  const lowStockCount = can("inventory.view") ? data.products.filter((product) => product.available <= 5).length : 0;
  const pendingPurchaseCount = data.purchases.filter((purchase) => purchase.pending > 0).length;

  return (
    <div className="workspace-app">
      <aside className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}>
        <div className="brand-lockup"><div className="brand-mark"><span>b</span><i /></div><div><strong>boroho</strong><small>BUSINESS SUITE</small></div><button className="mobile-close-sidebar" onClick={() => setMobileNav(false)} aria-label="Close navigation"><X size={19} /></button></div>
        {activeStore ? <button className="sidebar-store-select" onClick={() => { setStoreMenu((value) => !value); setMobileNav(false); }}><span className="store-avatar"><Store size={16} /></span><span><small>ACTIVE LOCATION</small><strong>{activeStore.name}</strong></span><ChevronDown size={15} /></button> : <div className="sidebar-store-select"><span className="store-avatar"><Store size={16} /></span><span><small>ACTIVE LOCATION</small><strong>No store configured</strong></span></div>}
        {storeMenu && <div className="sidebar-store-menu">{data.stores.map((store, index) => <button key={store.id} className={store.id === activeStoreId ? "selected" : ""} onClick={() => { setRequestedStoreId(store.id); setStoreMenu(false); notify(`${store.name} selected.`); }}><span className={`store-dot store-dot-${index % 3}`} /><span>{store.name}<small>{store.type === "WAREHOUSE" ? "Warehouse" : "Retail store"}</small></span>{store.id === activeStoreId && <Check size={15} />}</button>)}</div>}
        <div className="nav-groups">{visibleNavigation.map((group) => <div className="nav-group" key={group.title}><span className="nav-group-title">{group.title}</span>{group.items.map((item) => { const Icon = item.icon; return <button key={item.id} className={`nav-item ${screen === item.id ? "active" : ""}`} onClick={() => goTo(item.id)}><Icon size={18} strokeWidth={1.8} /><span>{item.label}</span>{item.id === "orders" && pendingCount > 0 && <i className="nav-badge">{pendingCount}</i>}</button>; })}</div>)}{canManageSettings && <div className="nav-group admin-group"><span className="nav-group-title">Administration</span><button className={`nav-item ${screen === "settings" ? "active" : ""}`} onClick={() => goTo("settings")}><Settings2 size={18} strokeWidth={1.8} /><span>Settings</span></button></div>}</div>
        <div className="sidebar-bottom"><button className="sidebar-help" onClick={() => notify("Help and support documentation is being prepared.")}><LifeBuoy size={17} /><span>Help & support</span><ArrowRight size={14} /></button><div className="sidebar-user"><div className="profile-avatar">{userInitials(sessionUser.name)}</div><div className="sidebar-user-info"><strong>{sessionUser.name}</strong><small>{sessionUser.roleName}</small></div><button className="profile-more" aria-label="Sign out" title={`Sign out ${sessionUser.email}`} onClick={() => void signOut()}><LogOut size={14} /></button></div></div>
        <span className="sidebar-version">BOROHO OPS <i /> POSTGRESQL</span>
      </aside>
      {mobileNav && <button className="sidebar-backdrop" aria-label="Close navigation" onClick={() => setMobileNav(false)} />}
      <div className="workspace-main">
        <header className="topbar"><div className="topbar-left"><button className="mobile-menu-button" onClick={() => setMobileNav(true)} aria-label="Open navigation"><Menu size={20} /></button><div className="topbar-breadcrumb"><span>Workspace</span><span>/</span><strong>{screenNames[screen] ?? "Overview"}</strong></div></div>
          <div className="topbar-actions">{showSearch ? <div className="global-search-wrap"><Search size={16} /><input autoFocus value={globalSearch} onChange={(event) => setGlobalSearch(event.target.value)} placeholder="Search orders, products, customers…" onKeyDown={(event) => { if (event.key === "Escape") setShowSearch(false); }} /><button onClick={() => { setShowSearch(false); setGlobalSearch(""); }} aria-label="Close search"><X size={16} /></button>{globalSearch && <div className="global-search-results">{globalResults.length ? globalResults.map((result) => <button key={`${result.kind}-${result.title}`} onClick={result.action}><span className="global-result-icon">{result.kind === "Order" ? <ShoppingBag size={15} /> : result.kind === "Product" ? <Package size={15} /> : <UsersRound size={15} />}</span><span><strong>{result.title}</strong><small>{result.detail}</small></span><i>{result.kind}</i></button>) : <div className="search-no-results">No matching records found.</div>}</div>}</div> : <button className="topbar-icon" aria-label="Search" onClick={() => setShowSearch(true)}><Search size={18} /></button>}
            {activeStore && <button className="topbar-store" onClick={() => setStoreMenu((value) => !value)}><span className="store-status-dot" /><span>{activeStore.name}</span><ChevronDown size={14} /></button>}
            <div className="topbar-notice-wrap"><button className={`topbar-icon notification-button ${showNotifications ? "active" : ""}`} aria-label="Notifications" onClick={() => setShowNotifications((value) => !value)}><Bell size={18} />{pendingCount + lowStockCount + pendingPurchaseCount > 0 && <i />}</button>{showNotifications && <div className="notification-popover"><div className="popover-header"><strong>Operations</strong><button onClick={() => setShowNotifications(false)}>Close</button></div>{pendingCount > 0 && <button className="notification-row" onClick={() => goTo("orders")}><span className="notification-dot notif-orange"><ShoppingBag size={14} /></span><span><strong>{pendingCount} pending orders</strong><small>Review orders awaiting confirmation.</small></span></button>}{lowStockCount > 0 && <button className="notification-row" onClick={() => goTo("inventory")}><span className="notification-dot notif-red"><Boxes size={14} /></span><span><strong>{lowStockCount} low-stock items</strong><small>Available quantity is five or fewer.</small></span></button>}{pendingPurchaseCount > 0 && <button className="notification-row" onClick={() => goTo("purchases")}><span className="notification-dot notif-blue"><PackageCheck size={14} /></span><span><strong>{pendingPurchaseCount} open purchases</strong><small>Receipts are still outstanding.</small></span></button>}{pendingCount + lowStockCount + pendingPurchaseCount === 0 && <div className="search-no-results">No outstanding operational alerts.</div>}</div>}</div><div className="topbar-divider" /><button className="topbar-profile" onClick={() => void signOut()} aria-label={`Sign out ${sessionUser.email}`} title="Sign out"><span className="profile-avatar">{userInitials(sessionUser.name)}</span><span className="top-profile-name">{sessionUser.name}<small>{sessionUser.roleName}</small></span><LogOut size={14} /></button>
          </div>
        </header>
        <div className="workspace-content" key={`${screen}:${activeStoreId ?? "none"}`}>
          {loadError ? <section className="screen-content"><div className="table-empty"><strong>Workspace data could not be loaded</strong><span>{loadError}</span><button className="button button-outline" onClick={() => void refresh()}>Retry</button></div></section> : loading && data.activeStoreId === null ? <div className="workspace-loading" aria-label="Loading workspace"><div className="loading-spinner" /></div> : data.stores.length === 0 && sessionUser.isAdministrator ? <StoreSetupScreen onCreated={async (input) => {
            const response = await runAction(input, "/api/stores");
            if (response) { setRequestedStoreId(null); setScreen("overview"); }
          }} /> : data.stores.length === 0 ? <section className="screen-content"><div className="table-empty"><strong>No store access is assigned</strong><span>Ask an administrator to assign an active store to your account.</span></div></section> : pageContent()}
        </div>
        <footer className="workspace-footer"><span><span className="footer-status-dot" /> {actionPending ? "Saving changes…" : "Connected to PostgreSQL"}</span><span>Asia/Dhaka · BDT ৳</span><span>Boroho BMS <i>·</i> Version 1.0.0</span></footer>
      </div>
      {data.stores.length > 0 && <OrderFormDialog key={orderFormSession} open={createOrderOpen} onClose={() => setCreateOrderOpen(false)} products={data.products} canRecordAdvance={can("payments.create")} canCreateCounterSale={can("payments.in_store.create")} canEditDiscounts={can("orders.edit_price")} onSubmit={(input) => void createOrder(input)} />}
      <OrderDetailDialog order={selectedOrder} onClose={() => setSelectedOrderRecordId(null)} onAction={(order, action, booking) => void changeOrder(order, action, booking)} onAddLabel={(order, text) => void addOrderLabel(order, text)} onPrint={() => window.print()} canPrintInvoice={can("invoices.print")} canConfirmOrder={can("orders.confirm")} canBookCourier={can("orders.book_courier")} canDispatchOrder={can("orders.mark_dispatched")} canRecordDelivery={can("returns.delivery_result")} canStartReturn={can("returns.manage")} canInspectReturn={can("returns.outcome")} canCancelOrder={can("orders.cancel")} canManageLabels={can("orders.labels.manage")} />
      {toast && <div className="toast-message" role="status"><span><Check size={15} /></span>{toast}<button onClick={() => setToast("")} aria-label="Dismiss message"><X size={15} /></button></div>}
      {loading && data.activeStoreId !== null && <div className="workspace-loading" aria-label="Loading workspace"><div className="loading-spinner" /></div>}
    </div>
  );
}

function userInitials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("") || "U";
}
