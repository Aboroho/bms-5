"use client";

import { ArrowDownRight, ArrowRight, BellDot, Boxes, CircleAlert, Clock3, PackageCheck, Plus, ShoppingBag, Truck, WalletCards } from "lucide-react";
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { MetricCard } from "@/components/shared/metric-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { formatBdt } from "@/shared/domain/money";
import type { WorkspaceOrder, WorkspaceStock, WorkspaceProduct } from "@/shared/types/workspace";

function businessDate(value: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(value);
  return `${parts.find((part) => part.type === "year")?.value}-${parts.find((part) => part.type === "month")?.value}-${parts.find((part) => part.type === "day")?.value}`;
}

function recentSales(orders: WorkspaceOrder[]) {
  const todayKey = businessDate(new Date());
  const todayUtc = new Date(`${todayKey}T00:00:00.000Z`);
  const dates = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(todayUtc);
    date.setUTCDate(date.getUTCDate() - (6 - index));
    return { key: date.toISOString().slice(0, 10), day: new Intl.DateTimeFormat("en-BD", { timeZone: "Asia/Dhaka", weekday: "short" }).format(date), thisWeek: 0 };
  });
  const dateMap = new Map(dates.map((date) => [date.key, date]));
  for (const order of orders) {
    const current = dateMap.get(businessDate(new Date(order.createdAt)));
    if (current) current.thisWeek += Number(order.collectable);
  }
  return dates;
}

export function DashboardOverview({ orders, stock, products, storeName, userName, canViewPayments, canViewOrders, canViewInventory, canCreateOrder, canViewPurchases, canViewReadyParcel, canViewReports, onCreate, onView, onNavigate }: {
  orders: WorkspaceOrder[];
  stock: WorkspaceStock[];
  products: WorkspaceProduct[];
  storeName: string;
  userName: string;
  canViewPayments: boolean;
  canViewOrders: boolean;
  canViewInventory: boolean;
  canCreateOrder: boolean;
  canViewPurchases: boolean;
  canViewReadyParcel: boolean;
  canViewReports: boolean;
  onCreate: () => void;
  onView: (order: WorkspaceOrder) => void;
  onNavigate: (screen: string) => void;
}) {
  const todayKey = businessDate(new Date());
  const visibleOrders = canViewOrders ? orders : [];
  const visibleStock = canViewInventory ? stock : [];
  const ordersToday = visibleOrders.filter((order) => businessDate(new Date(order.createdAt)) === todayKey);
  const todaysOrderValue = ordersToday.reduce((sum, order) => sum + Number(order.collectable), 0);
  const todayCollection = ordersToday.reduce((sum, order) => sum + Number(order.collected ?? 0), 0);
  const available = visibleStock.reduce((sum, item) => sum + item.available, 0);
  const booked = visibleStock.reduce((sum, item) => sum + item.booked, 0);
  const pending = visibleOrders.filter((order) => order.status === "Pending").length;
  const lowStockProducts = canViewInventory ? products.filter((product) => product.available <= 5) : [];
  const salesSeries = recentSales(visibleOrders);
  const stockData = [
    { name: "Available", value: available, color: "#20856a" },
    { name: "Booked", value: booked, color: "#96c9b8" },
    { name: "In transit", value: visibleStock.reduce((sum, item) => sum + item.inAir + item.incoming + item.outgoing, 0), color: "#eebf6c" },
    { name: "Other", value: visibleStock.reduce((sum, item) => sum + item.damaged + item.lost + (item.lostInAir ?? 0), 0), color: "#dfe9e4" },
  ];
  const onHand = available + booked;
  const topOrders = visibleOrders.slice(0, 5);
  const attentionCount = pending + lowStockProducts.length;
  const greeting = new Intl.DateTimeFormat("en-BD", { timeZone: "Asia/Dhaka", hour: "numeric" }).format(new Date()).toLowerCase().includes("pm") ? "Good afternoon" : "Good morning";

  return <section className="screen-content dashboard-screen">
    <div className="dashboard-welcome"><div><div className="eyebrow">{new Intl.DateTimeFormat("en-BD", { timeZone: "Asia/Dhaka", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(new Date()).toUpperCase()} <span className="eyebrow-dot" /> {storeName}</div><h1>{greeting}, {userName.split(" ")[0]} <span className="wave">✦</span></h1><p>Current operational data for this store.</p></div>{canCreateOrder && <button className="button button-primary" onClick={onCreate}><Plus size={17} /> Create order</button>}</div>
    {(canViewOrders || canViewInventory) && <div className="metric-grid">
      {canViewOrders && <MetricCard label={canViewPayments ? "Collected today" : "Order value today"} value={formatBdt(canViewPayments ? todayCollection : todaysOrderValue)} detail={canViewPayments ? "Recorded collections" : "New orders created today"} icon={<WalletCards size={19} />} tone="green" />}
      {canViewOrders && <MetricCard label="Orders today" value={String(ordersToday.length)} detail={`${pending} pending confirmation`} icon={<ShoppingBag size={19} />} tone="blue" />}
      {canViewInventory && <MetricCard label="Available stock" value={available.toLocaleString("en-BD")} delta={`${lowStockProducts.length} low`} detail={`units available · ${products.length} sellable items`} icon={<Boxes size={19} />} tone="amber" />}
      {canViewOrders && <MetricCard label="Pending orders" value={String(pending)} detail="Awaiting confirmation" icon={<Clock3 size={19} />} tone="violet" />}
    </div>}
    {(canViewOrders || canViewInventory) && <div className="dashboard-grid dashboard-top-grid">
      {canViewOrders && <section className="panel sales-panel"><div className="panel-heading"><div><div className="panel-title-row"><h2>Order value overview</h2><span className="chart-live"><i /> Current data</span></div><p>Daily order value for the most recent seven days</p></div>{canViewReports && <button className="select-compact" onClick={() => onNavigate("reports")}>Reports <span>→</span></button>}</div><div className="sales-total"><strong>{formatBdt(salesSeries.reduce((sum, item) => sum + item.thisWeek, 0))}</strong><small>Recorded order value in this view</small></div><div className="chart-legend"><span><i className="legend-current" /> Current seven days</span></div><div className="sales-chart-wrap">{visibleOrders.length ? <ResponsiveContainer width="100%" height="100%"><AreaChart data={salesSeries} margin={{ top: 12, right: 10, bottom: 0, left: -18 }}><defs><linearGradient id="salesGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#26856d" stopOpacity={0.19} /><stop offset="95%" stopColor="#26856d" stopOpacity={0} /></linearGradient></defs><CartesianGrid vertical={false} stroke="#eef2f0" strokeDasharray="3 5" /><XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fill: "#91a099", fontSize: 11 }} dy={8} /><YAxis tickLine={false} axisLine={false} tick={{ fill: "#91a099", fontSize: 10 }} tickFormatter={(value: number) => `${Math.round(value / 1000)}k`} /><Tooltip formatter={(value) => formatBdt(Number(value ?? 0))} contentStyle={{ border: "1px solid #e6ece8", borderRadius: 10, fontSize: 12 }} /><Area type="monotone" dataKey="thisWeek" stroke="#20856a" strokeWidth={2.5} fill="url(#salesGradient)" /></AreaChart></ResponsiveContainer> : <div className="table-empty"><strong>No sales activity yet</strong><span>Order totals will appear here after orders are recorded.</span></div>}</div></section>}
      {canViewInventory && <section className="panel inventory-panel"><div className="panel-heading"><div><h2>Inventory snapshot</h2><p>{storeName}</p></div><button className="more-link" onClick={() => onNavigate("inventory")}>View stock <ArrowRight size={14} /></button></div><div className="inventory-chart-wrap"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={stockData} dataKey="value" nameKey="name" innerRadius={63} outerRadius={83} paddingAngle={3} stroke="none">{stockData.map((entry) => <Cell key={entry.name} fill={entry.color} />)}</Pie><Tooltip formatter={(value) => [`${value} units`, "Stock"]} contentStyle={{ border: "1px solid #e6ece8", borderRadius: 9, fontSize: 12 }} /></PieChart></ResponsiveContainer><div className="donut-center"><strong>{onHand.toLocaleString("en-BD")}</strong><span>on hand</span></div></div><div className="inventory-legend">{stockData.map((item) => <div key={item.name}><span><i style={{ backgroundColor: item.color }} />{item.name}</span><strong>{item.value.toLocaleString("en-BD")}</strong></div>)}</div><div className="inventory-foot"><span><Boxes size={14} /> Ledger-derived balances</span><button onClick={() => onNavigate("inventory")}>Open inventory <ArrowRight size={14} /></button></div></section>}
    </div>}
    {(canViewOrders || canViewInventory) && <div className="dashboard-grid dashboard-bottom-grid">
      {canViewOrders && <section className="panel recent-orders-panel"><div className="panel-heading"><div><h2>Recent orders</h2><p>Latest orders in this store</p></div><button className="more-link" onClick={() => onNavigate("orders")}>All orders <ArrowRight size={14} /></button></div>{topOrders.length ? <div className="recent-order-list">{topOrders.map((order) => <button key={order.recordId} className="recent-order-row" onClick={() => onView(order)}><span className="avatar-small">{order.customer.split(" ").slice(0, 2).map((part) => part[0]).join("")}</span><span className="recent-order-info"><strong>{order.customer}</strong><small>{order.id} · {order.date}</small></span><span className="recent-order-right"><strong>{formatBdt(order.collectable)}</strong><StatusBadge status={order.status} /></span></button>)}</div> : <div className="table-empty"><strong>No orders yet</strong><span>Create a real order to start the order book.</span></div>}</section>}
      {(pending > 0 || lowStockProducts.length > 0 || canViewOrders || canViewInventory) && <section className="panel action-panel"><div className="panel-heading"><div><h2>Needs your attention</h2><p>Based on current records</p></div><span className="attention-count">{attentionCount}</span></div>{pending > 0 && <button className="attention-item" onClick={() => onNavigate("orders")}><span className="attention-icon attention-orange"><BellDot size={17} /></span><span><strong>{pending} orders awaiting confirmation</strong><small>Review pending customer orders.</small></span><ArrowRight size={15} /></button>}{lowStockProducts.length > 0 && <button className="attention-item" onClick={() => onNavigate("inventory")}><span className="attention-icon attention-red"><CircleAlert size={17} /></span><span><strong>{lowStockProducts.length} sellable items with low stock</strong><small>Available quantity is five or fewer.</small></span><ArrowRight size={15} /></button>}{pending === 0 && lowStockProducts.length === 0 && <div className="queue-empty"><PackageCheck size={24} /><strong>No open alerts</strong><span>New alerts will appear from current store data.</span></div>}<div className="attention-foot"><span><ArrowDownRight size={14} /> Alerts use current database records</span></div></section>}
    </div>}
    {(canViewPurchases || canViewReadyParcel || canViewReports) && <section className="quick-actions"><span className="quick-label">QUICK ACTIONS</span>{canViewPurchases && <button onClick={() => onNavigate("purchases")}><PackageCheck size={17} /> Purchases <ArrowRight size={14} /></button>}{canViewReadyParcel && <button onClick={() => onNavigate("ready-parcel")}><Truck size={17} /> Ready Parcel <ArrowRight size={14} /></button>}{canViewReports && <button onClick={() => onNavigate("reports")}><WalletCards size={17} /> Reports <ArrowRight size={14} /></button>}</section>}
  </section>;
}
