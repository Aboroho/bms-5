"use client";

import { useState } from "react";
import { ArrowDownToLine, Check, CircleAlert, Clock3, PackageCheck, Plus, Search, Truck } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { Dialog } from "@/components/shared/dialog";
import type { WorkspaceProduct, WorkspacePurchase } from "@/shared/types/workspace";
import { PurchaseFormDialog, type NewPurchaseInput } from "@/modules/purchasing/presentation/forms/purchase-form";

function todayBusinessDate() {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  return `${parts.find((part) => part.type === "year")?.value}-${parts.find((part) => part.type === "month")?.value}-${parts.find((part) => part.type === "day")?.value}`;
}

export function PurchasesScreen({ purchases, products, storeId, canCreate, canReceive, canComplete, canViewCosts, canExport, onToast, onReceive, onComplete, onCreate }: {
  purchases: WorkspacePurchase[];
  products: WorkspaceProduct[];
  storeId: string | null;
  canCreate: boolean;
  canReceive: boolean;
  canComplete: boolean;
  canViewCosts: boolean;
  canExport: boolean;
  onToast: (message: string) => void;
  onReceive: (purchaseId: string, quantity: number, stockItemId: string) => void;
  onComplete: (purchaseId: string) => void;
  onCreate: (input: NewPurchaseInput) => void;
}) {
  const [query, setQuery] = useState("");
  const [receiving, setReceiving] = useState<WorkspacePurchase | null>(null);
  const [creating, setCreating] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [stockItemId, setStockItemId] = useState("");
  const pending = purchases.filter((purchase) => purchase.pending > 0 && purchase.status !== "Cancelled");
  const filtered = purchases.filter((purchase) => `${purchase.id} ${purchase.supplier} ${purchase.store}`.toLowerCase().includes(query.toLowerCase()));
  const selectedLine = receiving?.lines.find((line) => line.stockItemId === stockItemId) ?? receiving?.lines.find((line) => line.quantityPending > 0);
  const completedValue = purchases.filter((purchase) => purchase.status === "Complete").reduce((sum, purchase) => sum + Number(purchase.total), 0);
  const startReceipt = (purchase: WorkspacePurchase) => {
    const firstPending = purchase.lines.find((line) => line.quantityPending > 0);
    setReceiving(purchase);
    setStockItemId(firstPending?.stockItemId ?? "");
    setQuantity(1);
  };
  const exportPurchases = async () => {
    if (!canExport || !storeId) return onToast("Your account cannot export purchases for this store.");
    try {
      const url = new URL("/api/reports", window.location.origin);
      url.searchParams.set("report", "purchases");
      url.searchParams.set("from", "2000-01-01");
      url.searchParams.set("through", todayBusinessDate());
      url.searchParams.set("storeId", storeId);
      url.searchParams.set("export", "csv");
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) {
        const payload = await response.json() as { error?: { message?: string } };
        throw new Error(payload.error?.message ?? "Purchase export failed.");
      }
      const objectUrl = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = `purchases-${storeId}.csv`;
      link.click();
      URL.revokeObjectURL(objectUrl);
    } catch (error) {
      onToast(error instanceof Error ? error.message : "Purchase export failed.");
    }
  };

  return <section className="screen-content"><PageHeader eyebrow="PROCUREMENT" title="Purchases" description="Track supplier orders, goods receipts and outstanding quantities." action={canCreate ? <button className="button button-primary desktop-create" onClick={() => setCreating(true)}><Plus size={17} /> New purchase</button> : undefined} />
    <div className="purchase-summary-grid"><div className="purchase-summary-card"><span className="purchase-summary-icon sum-amber"><Clock3 size={17} /></span><span>Open purchases</span><strong>{pending.length}</strong><small>{pending.reduce((total, purchase) => total + purchase.pending, 0)} units still expected</small></div><div className="purchase-summary-card"><span className="purchase-summary-icon sum-blue"><Truck size={17} /></span><span>Partially received</span><strong>{purchases.filter((purchase) => purchase.status === "Partially received").length}</strong><small>Receipts are recorded per purchase line</small></div><div className="purchase-summary-card"><span className="purchase-summary-icon sum-green"><PackageCheck size={17} /></span><span>Completed purchase value</span><strong>{canViewCosts ? `৳${completedValue.toLocaleString("en-BD", { maximumFractionDigits: 2 })}` : "Restricted"}</strong><small>All completed purchase orders in this store</small></div></div>
    {pending.length > 0 && (canReceive || canComplete) && <div className="purchase-alert"><span className="alert-indicator"><CircleAlert size={17} /></span><div><strong>{pending.length} purchase orders have stock in air</strong><span>Record each receipt or explicitly close outstanding quantities as lost.</span></div>{canReceive ? <button onClick={() => startReceipt(pending[0]!)}>Review open receipts <span>→</span></button> : <span className="muted-row">Receive access is restricted</span>}</div>}
    <div className="table-toolbar"><label className="search-field"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search purchase, supplier or store…" />{query && <button onClick={() => setQuery("")}>×</button>}</label><span className="button button-outline sort-button">{purchases.length} purchases</span>{canExport && <button className="button button-outline sort-button" onClick={() => void exportPurchases()}><ArrowDownToLine size={16} /><span>Export</span></button>}</div>
    <div className="desktop-table-wrap"><table className="data-table purchase-table"><thead><tr><th>Purchase</th><th>Supplier</th><th>Store</th><th>Qty ordered</th><th>Received / pending</th><th>Purchase value</th><th>Status</th><th>Actions</th></tr></thead><tbody>{filtered.map((purchase) => <tr key={purchase.recordId}><td><strong className="purchase-id">{purchase.id}</strong><small className="muted-row">{purchase.date}</small></td><td><strong>{purchase.supplier}</strong></td><td>{purchase.store}</td><td>{purchase.ordered}</td><td><div className="purchase-progress"><span>{purchase.received} received</span><small>{purchase.pending} pending</small></div><div className="progress-track"><i style={{ width: `${purchase.ordered ? purchase.received / purchase.ordered * 100 : 0}%` }} /></div></td><td><strong>{purchase.total === null ? "Restricted" : `৳${Number(purchase.total).toLocaleString("en-BD", { maximumFractionDigits: 2 })}`}</strong></td><td><StatusBadge status={purchase.status} /></td><td><div className="row-actions">{canReceive && purchase.pending > 0 && purchase.status !== "Cancelled" && <button className="table-action-button" onClick={() => startReceipt(purchase)}>Receive</button>}{canComplete && purchase.pending > 0 && <button className="icon-button row-action" title="Complete purchase and close remaining quantity as lost" onClick={() => { if (window.confirm(`Close the remaining ${purchase.pending} units on ${purchase.id} as lost in air?`)) onComplete(purchase.recordId); }}><Check size={16} /></button>}</div></td></tr>)}</tbody></table>{filtered.length === 0 && <div className="table-empty"><strong>No purchases found</strong><span>Create a purchase to record actual supplier commitments.</span></div>}</div>
    <div className="mobile-purchase-list">{filtered.map((purchase) => <article className="mobile-purchase-card" key={purchase.recordId}><div className="mobile-purchase-top"><div><strong>{purchase.id}</strong><small>{purchase.date}</small></div><StatusBadge status={purchase.status} /></div><div className="mobile-purchase-supplier"><span className="supplier-avatar">{purchase.supplier.slice(0, 1)}</span><div><strong>{purchase.supplier}</strong><small>{purchase.store}</small></div><strong className="mobile-purchase-total">{purchase.total === null ? "Restricted" : `৳${Number(purchase.total).toLocaleString("en-BD", { maximumFractionDigits: 2 })}`}</strong></div><div className="purchase-progress"><span>{purchase.received} received</span><small>{purchase.pending} pending</small></div><div className="progress-track"><i style={{ width: `${purchase.ordered ? purchase.received / purchase.ordered * 100 : 0}%` }} /></div>{canReceive && purchase.pending > 0 && <button className="button button-outline mobile-receive-button" onClick={() => startReceipt(purchase)}>Receive stock <PackageCheck size={15} /></button>}</article>)}</div>
    <div className="table-footer"><span>Showing <strong>{filtered.length}</strong> purchases</span><span className="cost-footnote">Receipt costs remain attached to purchase lines</span></div>{canCreate && <button className="floating-create" onClick={() => setCreating(true)} aria-label="Create purchase"><Plus size={22} /></button>}
    <Dialog open={Boolean(receiving)} onClose={() => setReceiving(null)} title="Receive purchase stock" description={receiving ? `${receiving.id} · ${receiving.pending} units pending` : ""}><form className="form-stack" onSubmit={(event) => { event.preventDefault(); if (!receiving || !selectedLine) return; onReceive(receiving.recordId, quantity, selectedLine.stockItemId); setReceiving(null); }}><div className="receipt-context"><PackageCheck size={19} /><span>Received quantities move <b>IN_AIR → AVAILABLE</b> and update the stock ledger.</span></div><label className="field"><span>Purchase line</span><select value={stockItemId} onChange={(event) => { setStockItemId(event.target.value); const line = receiving?.lines.find((item) => item.stockItemId === event.target.value); setQuantity(Math.max(1, Math.min(line?.quantityPending ?? 1, 1))); }}>{receiving?.lines.filter((line) => line.quantityPending > 0).map((line) => <option key={line.stockItemId} value={line.stockItemId}>{line.product} · {line.sku} · {line.quantityPending} pending</option>)}</select></label><label className="field"><span>Quantity received</span><input type="number" min="1" max={selectedLine?.quantityPending ?? 1} step="1" value={quantity} onChange={(event) => setQuantity(Number(event.target.value))} /></label><div className="dialog-actions"><button type="button" className="button button-ghost" onClick={() => setReceiving(null)}>Cancel</button><button type="submit" className="button button-primary" disabled={!selectedLine}><PackageCheck size={16} /> Record receipt</button></div></form></Dialog>
    {canCreate && <PurchaseFormDialog open={creating} onClose={() => setCreating(false)} products={products} onSubmit={(input) => { onCreate(input); setCreating(false); }} />}
  </section>;
}
