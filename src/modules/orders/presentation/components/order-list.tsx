"use client";

import { useMemo, useState } from "react";
import { ArrowDownUp, ChevronDown, ChevronRight, Copy, MoreHorizontal, Plus, Search, SlidersHorizontal, Truck } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import type { WorkspaceOrder, WorkspaceProduct } from "@/shared/types/workspace";

const filterValues = ["All orders", "Pending", "Confirmed", "Ready to dispatch", "Dispatched", "Delivered", "Return processing"] as const;

export function OrdersScreen({ orders, products, canCreate, onView, onRequestCreate }: { orders: WorkspaceOrder[]; products: WorkspaceProduct[]; canCreate: boolean; onView: (order: WorkspaceOrder) => void; onRequestCreate: () => void }) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("All orders");
  const [showFilter, setShowFilter] = useState(false);
  const [openOrder, setOpenOrder] = useState<string | null>(null);
  const filtered = useMemo(() => orders.filter((order) => {
    const q = query.toLowerCase();
    const matchQuery = !q || [order.id, order.customer, order.phone, order.product, order.consignment ?? ""].some((value) => value.toLowerCase().includes(q));
    return matchQuery && (statusFilter === "All orders" || order.status === statusFilter);
  }), [orders, query, statusFilter]);
  const pendingCount = orders.filter((order) => order.status === "Pending").length;

  return (
    <section className="screen-content">
      <PageHeader eyebrow="SALES OPERATIONS" title="Orders" description="Manage every order from confirmation through delivery." action={canCreate ? <button className="button button-primary desktop-create" onClick={onRequestCreate}><Plus size={17} /> New order</button> : undefined} />
      <div className="orders-summary-strip">
        <div><span className="strip-icon strip-blue"><ShoppingCartIcon /></span><div><strong>{orders.length}</strong><small>Total orders</small></div></div>
        <div><span className="strip-icon strip-amber"><ClockMini /></span><div><strong>{pendingCount}</strong><small>Needs attention</small></div></div>
        <div><span className="strip-icon strip-green"><Truck size={16} /></span><div><strong>{orders.filter((order) => order.status === "Dispatched").length}</strong><small>In delivery</small></div></div>
        <div className="strip-period"><span className="live-dot" /> Live order book</div>
      </div>
      <div className="table-toolbar">
        <label className="search-field"><Search size={17} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search order, customer, phone or consignment…" aria-label="Search orders" />{query && <button aria-label="Clear search" onClick={() => setQuery("")}>×</button>}</label>
        <div className="filter-wrap"><button className={`button button-outline filter-button ${statusFilter !== "All orders" ? "filter-active" : ""}`} onClick={() => setShowFilter((value) => !value)}><SlidersHorizontal size={16} /> <span>{statusFilter === "All orders" ? "Filter" : statusFilter}</span><ChevronDown size={15} /></button>
          {showFilter && <div className="filter-menu">{filterValues.map((value) => <button key={value} className={statusFilter === value ? "selected" : ""} onClick={() => { setStatusFilter(value); setShowFilter(false); }}>{value}<span>{value === "All orders" ? orders.length : orders.filter((order) => order.status === value).length}</span></button>)}</div>}
        </div>
        <button className="button button-outline sort-button" onClick={() => setOpenOrder(openOrder ? null : "sort")}><ArrowDownUp size={16} /><span>Newest first</span></button>
      </div>
      {filtered.length === 0 ? <div className="table-empty"><Search size={24} /><strong>No matching orders</strong><span>Try a different search or clear your filters.</span></div> : <>
        <div className="desktop-table-wrap"><table className="data-table orders-table"><thead><tr><th>Order</th><th>Customer</th><th>Product</th><th>Channel</th><th>Status</th><th>Collectable</th><th>Consignment</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{filtered.map((order) => <tr key={order.id} onClick={() => onView(order)} className="clickable-row"><td><button className="order-id-button" onClick={(event) => { event.stopPropagation(); onView(order); }}>{order.id}<small>{order.date}</small></button></td><td><div className="customer-cell"><span className="avatar-small">{initials(order.customer)}</span><div><strong>{order.customer}</strong><small>{order.phone}</small></div></div></td><td><div className="table-product"><strong>{order.product}</strong><small>{order.variant} · {order.quantity} item{order.quantity === 1 ? "" : "s"}</small></div></td><td><span className="channel-dot"><i className={`channel-${order.channel.toLowerCase().replaceAll(" ", "-")}`} />{order.channel}</span></td><td><StatusBadge status={order.status} /></td><td><strong className="amount-cell">৳{formatAmount(order.collectable)}</strong><small className="muted-row">{order.collected === null ? "Collection restricted" : Number(order.collected) > 0 ? `৳${formatAmount(order.collected)} collected` : "Not collected"}</small></td><td>{order.consignment ? <button className="consignment-link" onClick={(event) => { event.stopPropagation(); void navigator.clipboard?.writeText(order.consignment ?? ""); }}>{order.courier} · {order.consignment}<Copy size={12} /></button> : <span className="muted-row">Not booked</span>}</td><td><button className="icon-button row-action" aria-label={`View ${order.id}`} onClick={(event) => { event.stopPropagation(); onView(order); }}><MoreHorizontal size={18} /></button></td></tr>)}</tbody></table></div>
        <div className="mobile-order-list">{filtered.map((order) => <article className={`mobile-order-card ${openOrder === order.id ? "expanded" : ""}`} key={order.id}>
          <button className="mobile-order-summary" onClick={() => setOpenOrder(openOrder === order.id ? null : order.id)} aria-expanded={openOrder === order.id}>
            <div className="mobile-order-first"><strong>{order.id}</strong><span className="order-type-pill">{order.channel === "In-store" ? "Counter" : order.channel}</span><StatusBadge status={order.status} /></div>
            <div className="mobile-order-second"><div className="customer-cell"><span className="avatar-small">{initials(order.customer)}</span><div><strong>{order.customer}</strong><small>{order.phone}</small></div></div><strong className="mobile-collectable">৳{formatAmount(order.collectable)}</strong></div>
            <div className="mobile-order-third"><span className="mobile-consignment">{order.consignment ? <><Truck size={13} /> {order.courier} · {order.consignment}</> : <span className="muted-row">No consignment</span>}</span><span className="mobile-date">{order.date}</span><ChevronDown size={15} className="expand-indicator" /></div>
          </button>
          {openOrder === order.id && <div className="mobile-order-expanded"><div className="mobile-product-summary"><span className={`product-thumb thumb-${productTone(products, order.sku)}`}><ShoppingCartIcon /></span><div><strong>{order.product}</strong><small>{order.variant} · SKU {order.sku} · Qty {order.quantity}</small></div></div><div className="mobile-order-meta"><span>Collected <strong>{order.collected === null ? "Restricted" : `৳${formatAmount(order.collected)}`}</strong></span><span>Channel <strong>{order.channel}</strong></span><span>Address <strong>{order.address || "In store"}</strong></span></div><button className="button button-outline mobile-view-order" onClick={() => onView(order)}>Open order details <ChevronRight size={16} /></button></div>}
        </article>)}</div>
      </>}
      <div className="table-footer"><span>Showing <strong>{filtered.length}</strong> of <strong>{orders.length}</strong> orders</span><div className="pagination"><button disabled>Previous</button><button className="page-current">1</button><button disabled>Next</button></div></div>
      {canCreate && <button className="floating-create" onClick={onRequestCreate} aria-label="Create order"><Plus size={22} /></button>}
    </section>
  );
}

function initials(name: string) { return name.split(" ").slice(0, 2).map((part) => part[0]).join("").toUpperCase(); }
function formatAmount(value: string | null) { return value === null ? "Restricted" : Number(value).toLocaleString("en-BD", { maximumFractionDigits: 0 }); }
function productTone(products: WorkspaceProduct[], sku: string) { return products.find((product) => product.sku === sku)?.imageTone ?? "mint"; }
function ShoppingCartIcon() { return <span className="cart-glyph">▰</span>; }
function ClockMini() { return <span className="clock-glyph">◷</span>; }
