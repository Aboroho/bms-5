"use client";

import { useMemo, useState } from "react";
import { ArrowRight, Mail, MapPin, Plus, Search, UserRound } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import type { WorkspaceCustomer, WorkspaceOrder } from "@/shared/types/workspace";

interface CustomerRow extends WorkspaceCustomer {
  orders: number;
  collected: string | null;
  latest: string;
}

export function CustomersScreen({ customers, orders, canCreate, canViewPayments, canViewInStorePayments, onCreate }: {
  customers: WorkspaceCustomer[];
  orders: WorkspaceOrder[];
  canCreate: boolean;
  canViewPayments: boolean;
  canViewInStorePayments: boolean;
  onCreate: (customer: { name: string; phone: string; address: string }) => void;
}) {
  const [query, setQuery] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const canViewCollections = canViewPayments || canViewInStorePayments;
  const rows: CustomerRow[] = useMemo(() => customers.map((customer) => {
    const linked = orders.filter((order) => order.customerId === customer.id);
    const visibleCollections = linked.filter((order) => order.collected !== null);
    return {
      ...customer,
      orders: linked.length,
      collected: canViewCollections
        ? visibleCollections.reduce((total, order) => total + Number(order.collected), 0).toFixed(2)
        : null,
      latest: linked[0]?.date ?? "No orders yet",
    };
  }), [customers, orders, canViewCollections]);
  const filtered = rows.filter((customer) => customer.active && `${customer.name} ${customer.phone} ${customer.address}`.toLowerCase().includes(query.toLowerCase()));
  const active = rows.find((customer) => customer.id === selected);
  const visibleCollected = orders.filter((order) => order.collected !== null).reduce((total, order) => total + Number(order.collected), 0);

  return <section className="screen-content"><PageHeader eyebrow="CUSTOMER DIRECTORY" title="Customers" description="Customer profiles linked to this store. Phone numbers are searchable, never treated as unique identities." action={canCreate ? <button className="button button-primary desktop-create" onClick={() => setShowForm(true)}><Plus size={17} /> Add customer</button> : undefined} />
    <div className="customer-highlights"><div><span className="customer-highlight-icon"><UserRound size={17} /></span><span><strong>{rows.length}</strong><small>Customer profiles</small></span></div><div><span><strong>{orders.reduce((total, order) => total + order.quantity, 0)}</strong><small>Items ordered</small></span></div>{canViewCollections && <div><span><strong>৳{visibleCollected.toLocaleString("en-BD", { maximumFractionDigits: 2 })}</strong><small>Visible recorded collections</small></span></div>}</div>
    <div className="table-toolbar"><label className="search-field"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by name, phone or address…" aria-label="Search customers" />{query && <button onClick={() => setQuery("")} aria-label="Clear search">×</button>}</label><span className="button button-outline sort-button">Current store</span></div>
    <div className="desktop-table-wrap"><table className="data-table customer-table"><thead><tr><th>Customer</th><th>Phone</th><th>Delivery address</th><th>Orders</th><th>Collected</th><th>Last order</th><th></th></tr></thead><tbody>{filtered.map((customer) => <tr key={customer.id} className="clickable-row" onClick={() => setSelected(customer.id)}><td><div className="customer-cell"><span className="avatar-small">{customer.name.split(" ").slice(0, 2).map((part) => part[0]).join("")}</span><strong>{customer.name}</strong></div></td><td>{customer.phone}</td><td className="address-cell">{customer.address || "—"}</td><td>{customer.orders}</td><td>{customer.collected === null ? <span className="muted-row">Restricted</span> : <strong>৳{Number(customer.collected).toLocaleString("en-BD", { maximumFractionDigits: 2 })}</strong>}</td><td className="muted-row">{customer.latest}</td><td><ArrowRight size={15} className="muted-icon" /></td></tr>)}</tbody></table></div>
    <div className="mobile-customer-list">{filtered.map((customer) => <button className="mobile-customer-card" key={customer.id} onClick={() => setSelected(customer.id)}><span className="avatar-large">{customer.name.split(" ").slice(0, 2).map((part) => part[0]).join("")}</span><span><strong>{customer.name}</strong><small><UserRound size={12} /> {customer.phone}</small><small><MapPin size={12} /> {customer.address || "Address not set"}</small></span><ArrowRight size={16} /></button>)}</div>
    {filtered.length === 0 && <div className="table-empty"><UserRound size={24} /><strong>No customer profiles found</strong><span>Customers saved against this store will appear here.</span></div>}
    <div className="table-footer"><span>Showing <strong>{filtered.length}</strong> profiles</span><span className="cost-footnote">Several customers may share one phone number</span></div>
    {canCreate && <button className="floating-create" onClick={() => setShowForm(true)} aria-label="Add customer"><Plus size={22} /></button>}
    <div className={`customer-detail-drawer ${active ? "open" : ""}`} aria-hidden={!active}>{active && <><button className="drawer-close" onClick={() => setSelected(null)}>×</button><span className="avatar-large">{active.name.split(" ").slice(0, 2).map((part) => part[0]).join("")}</span><h2>{active.name}</h2><a href={`tel:${active.phone}`}>{active.phone}</a><p><MapPin size={15} /> {active.address || "No saved delivery address"}</p><div className="customer-detail-stats"><span><b>{active.orders}</b> orders</span><span><b>{active.collected === null ? "Restricted" : `৳${Number(active.collected).toLocaleString("en-BD", { maximumFractionDigits: 2 })}`}</b> collected</span></div><h3>Recent orders</h3>{orders.filter((order) => order.customerId === active.id).map((order) => <div className="customer-order-row" key={order.recordId}><strong>{order.id}</strong><span>{order.date}</span><b>৳{Number(order.collectable).toLocaleString("en-BD")}</b></div>)}</>}</div><div className={`drawer-scrim ${active ? "visible" : ""}`} onClick={() => setSelected(null)} />
    {showForm && canCreate && <div className="dialog-backdrop"><section className="dialog-panel dialog-medium" role="dialog" aria-modal="true"><header className="dialog-header"><div><h2>Add customer</h2><p>Save a store-linked customer profile.</p></div><button className="icon-button" onClick={() => setShowForm(false)} aria-label="Close">×</button></header><form className="dialog-body form-stack" onSubmit={(event) => { event.preventDefault(); if (!name.trim() || !phone.trim()) return; onCreate({ name: name.trim(), phone: phone.trim(), address: address.trim() }); setName(""); setPhone(""); setAddress(""); setShowForm(false); }}><label className="field"><span>Full name</span><input value={name} onChange={(event) => setName(event.target.value)} required /></label><label className="field"><span>Phone number</span><input value={phone} onChange={(event) => setPhone(event.target.value)} inputMode="tel" required /></label><label className="field"><span>Delivery address</span><input value={address} onChange={(event) => setAddress(event.target.value)} /></label><p className="helper-text"><Mail size={14} /> Same-name profiles with different details remain separate.</p><div className="dialog-actions"><button type="button" className="button button-ghost" onClick={() => setShowForm(false)}>Cancel</button><button type="submit" className="button button-primary">Save customer</button></div></form></section></div>}
  </section>;
}
