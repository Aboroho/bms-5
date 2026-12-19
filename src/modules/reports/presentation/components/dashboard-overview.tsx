"use client";

import { ArrowDownRight, ArrowRight, ArrowUpRight, BellDot, Boxes, CircleAlert, Clock3, PackageCheck, Plus, ShoppingBag, Truck, WalletCards } from "lucide-react";
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { MetricCard } from "@/components/shared/metric-card";
import { StatusBadge } from "@/components/shared/status-badge";
import { salesSeries } from "@/shared/data/demo-data";
import { formatBdt } from "@/shared/domain/money";
import type { WorkspaceOrder, WorkspaceStock, WorkspaceProduct } from "@/shared/types/workspace";

export function DashboardOverview({ orders, stock, products, onCreate, onView, onNavigate }: { orders: WorkspaceOrder[]; stock: WorkspaceStock[]; products: WorkspaceProduct[]; onCreate: () => void; onView: (order: WorkspaceOrder) => void; onNavigate: (screen: string) => void }) {
  const onHand = stock.reduce((total, item) => total + item.available + item.booked, 0);
  const pending = orders.filter((order) => order.status === "Pending").length;
  const lowStock = products.filter((product) => product.available <= 5).length;
  const topOrders = orders.slice(0, 5);
  const stockData = [
    { name: "Available", value: stock.reduce((sum, item) => sum + item.available, 0), color: "#20856a" },
    { name: "Booked", value: stock.reduce((sum, item) => sum + item.booked, 0), color: "#96c9b8" },
    { name: "In transit", value: stock.reduce((sum, item) => sum + item.inAir + item.outgoing, 0), color: "#eebf6c" },
    { name: "Other", value: stock.reduce((sum, item) => sum + item.damaged + item.lost + item.incoming, 0), color: "#dfe9e4" },
  ];
  return (
    <section className="screen-content dashboard-screen">
      <div className="dashboard-welcome">
        <div><div className="eyebrow">SATURDAY, 19 DECEMBER 2026 <span className="eyebrow-dot" /> BOGURA MAIN STORE</div><h1>Good morning, Farhana <span className="wave">✦</span></h1><p>Your store is looking good. Here’s your operations snapshot.</p></div>
        <button className="button button-primary" onClick={onCreate}><Plus size={17} /> Create order</button>
      </div>
      <div className="demo-notice"><span className="notice-spark">✦</span><span><strong>Interactive demo workspace</strong> — changes save in this browser. Connect PostgreSQL and complete the deployment setup before using real business records.</span><button onClick={() => onNavigate("settings")} aria-label="Open setup settings"><ArrowRight size={16} /></button></div>
      <div className="metric-grid">
        <MetricCard label="Sales today" value="৳1,84,200" delta="↑ 12.4%" detail="vs. yesterday" icon={<WalletCards size={19} />} tone="green" />
        <MetricCard label="Orders today" value="48" delta="↑ 8.2%" detail="7 need confirmation" icon={<ShoppingBag size={19} />} tone="blue" />
        <MetricCard label="Available stock" value={onHand.toLocaleString("en-BD")} delta={`${lowStock} low`} detail="units on hand · 6 variants" icon={<Boxes size={19} />} tone="amber" />
        <MetricCard label="Pending orders" value={String(pending + 6)} detail="2 ready to dispatch" icon={<Clock3 size={19} />} tone="violet" />
      </div>
      <div className="dashboard-grid dashboard-top-grid">
        <section className="panel sales-panel">
          <div className="panel-heading"><div><div className="panel-title-row"><h2>Sales overview</h2><span className="chart-live"><i /> Live</span></div><p>Revenue performance, this week</p></div><button className="select-compact" onClick={() => onNavigate("reports")}>This week <span>⌄</span></button></div>
          <div className="sales-total"><strong>৳3,46,700</strong><span className="positive-change"><ArrowUpRight size={14} /> 10.8%</span><small>compared to last week</small></div>
          <div className="chart-legend"><span><i className="legend-current" /> This week</span><span><i className="legend-prior" /> Last week</span></div>
          <div className="sales-chart-wrap"><ResponsiveContainer width="100%" height="100%"><AreaChart data={salesSeries} margin={{ top: 12, right: 10, bottom: 0, left: -18 }}><defs><linearGradient id="salesGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#26856d" stopOpacity={0.19} /><stop offset="95%" stopColor="#26856d" stopOpacity={0} /></linearGradient></defs><CartesianGrid vertical={false} stroke="#eef2f0" strokeDasharray="3 5" /><XAxis dataKey="day" tickLine={false} axisLine={false} tick={{ fill: "#91a099", fontSize: 11 }} dy={8} /><YAxis tickLine={false} axisLine={false} tick={{ fill: "#91a099", fontSize: 10 }} tickFormatter={(value: number) => `${Math.round(value / 1000)}k`} /><Tooltip formatter={(value) => formatBdt(Number(value ?? 0))} contentStyle={{ border: "1px solid #e6ece8", borderRadius: 10, fontSize: 12, boxShadow: "0 8px 24px rgba(22,54,44,.1)" }} /><Area type="monotone" dataKey="lastWeek" stroke="#c9d5cf" strokeWidth={2} strokeDasharray="4 5" fill="transparent" /><Area type="monotone" dataKey="thisWeek" stroke="#20856a" strokeWidth={2.5} fill="url(#salesGradient)" activeDot={{ r: 4, fill: "#20856a", stroke: "#fff", strokeWidth: 2 }} /></AreaChart></ResponsiveContainer></div>
        </section>
        <section className="panel inventory-panel">
          <div className="panel-heading"><div><h2>Inventory snapshot</h2><p>Across active stores</p></div><button className="more-link" onClick={() => onNavigate("inventory")}>View stock <ArrowRight size={14} /></button></div>
          <div className="inventory-chart-wrap"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={stockData} dataKey="value" nameKey="name" innerRadius={63} outerRadius={83} paddingAngle={3} stroke="none">{stockData.map((entry) => <Cell key={entry.name} fill={entry.color} />)}</Pie><Tooltip formatter={(value) => [`${value} units`, "Stock"]} contentStyle={{ border: "1px solid #e6ece8", borderRadius: 9, fontSize: 12 }} /></PieChart></ResponsiveContainer><div className="donut-center"><strong>{onHand.toLocaleString("en-BD")}</strong><span>on hand</span></div></div>
          <div className="inventory-legend">{stockData.map((item) => <div key={item.name}><span><i style={{ backgroundColor: item.color }} />{item.name}</span><strong>{item.value.toLocaleString("en-BD")}</strong></div>)}</div>
          <div className="inventory-foot"><span><Boxes size={14} /> Stock levels are ledger-derived</span><button onClick={() => onNavigate("inventory")}>Open inventory <ArrowRight size={14} /></button></div>
        </section>
      </div>
      <div className="dashboard-grid dashboard-bottom-grid">
        <section className="panel recent-orders-panel">
          <div className="panel-heading"><div><h2>Recent orders</h2><p>Latest activity from your store</p></div><button className="more-link" onClick={() => onNavigate("orders")}>All orders <ArrowRight size={14} /></button></div>
          <div className="recent-order-list">{topOrders.map((order) => <button key={order.id} className="recent-order-row" onClick={() => onView(order)}><span className="avatar-small">{order.customer.split(" ").slice(0, 2).map((part) => part[0]).join("")}</span><span className="recent-order-info"><strong>{order.customer}</strong><small>{order.id} · {order.date}</small></span><span className="recent-order-right"><strong>৳{Number(order.collectable).toLocaleString("en-BD")}</strong><StatusBadge status={order.status} /></span></button>)}</div>
        </section>
        <section className="panel action-panel">
          <div className="panel-heading"><div><h2>Needs your attention</h2><p>Keep operations moving</p></div><span className="attention-count">{Math.max(2, lowStock + 1)}</span></div>
          <button className="attention-item" onClick={() => onNavigate("orders")}><span className="attention-icon attention-orange"><BellDot size={17} /></span><span><strong>{pending + 6} orders awaiting confirmation</strong><small>Follow up with customers before dispatch</small></span><ArrowRight size={15} /></button>
          <button className="attention-item" onClick={() => onNavigate("inventory")}><span className="attention-icon attention-red"><CircleAlert size={17} /></span><span><strong>{lowStock || 3} variants running low</strong><small>Some sizes are nearly out of stock</small></span><ArrowRight size={15} /></button>
          <button className="attention-item" onClick={() => onNavigate("purchases")}><span className="attention-icon attention-blue"><PackageCheck size={17} /></span><span><strong>1 purchase receipt to complete</strong><small>PO-0086 has 16 units pending</small></span><ArrowRight size={15} /></button>
          <div className="attention-foot"><span><ArrowDownRight size={14} /> Stock alerts refresh with each movement</span></div>
        </section>
      </div>
      <section className="quick-actions"><span className="quick-label">QUICK ACTIONS</span><button onClick={() => onNavigate("purchases")}><PackageCheck size={17} /> Receive purchase <ArrowRight size={14} /></button><button onClick={() => onNavigate("ready-parcel")}><Truck size={17} /> Ready Parcel <ArrowRight size={14} /></button><button onClick={() => onNavigate("reports")}><WalletCards size={17} /> View daily report <ArrowRight size={14} /></button></section>
    </section>
  );
}
