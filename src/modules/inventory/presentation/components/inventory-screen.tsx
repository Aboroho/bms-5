"use client";

import { useMemo, useState } from "react";
import { ArrowDownToLine, ArrowLeftRight, Boxes, CircleAlert, ClipboardList, Plus, Search, SlidersHorizontal } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { AdjustmentDialog, type AdjustmentKind } from "@/modules/inventory/presentation/forms/adjustment-form";
import type { WorkspaceAdjustment, WorkspaceProduct, WorkspaceRack, WorkspaceStock } from "@/shared/types/workspace";

export function InventoryScreen({ products, stock, racks, adjustments, canAdjust, canManageRacks, canSetRackStock, canRackStockIn, canRackStockOut, canApproveAdjustments, onAdjust, onCreateRack, onSetRackStock, onApproveAdjustment, onNavigate }: {
  products: WorkspaceProduct[];
  stock: WorkspaceStock[];
  racks: WorkspaceRack[];
  adjustments: WorkspaceAdjustment[];
  canAdjust: boolean;
  canManageRacks: boolean;
  canSetRackStock: boolean;
  canRackStockIn: boolean;
  canRackStockOut: boolean;
  canApproveAdjustments: boolean;
  onAdjust: (input: { productId: string; quantity: number; kind: AdjustmentKind; reason: string }) => void;
  onCreateRack: (input: { number: string; label?: string }) => void;
  onSetRackStock: (input: { rackId: string; stockItemId: string; quantity: number }) => void;
  onApproveAdjustment: (adjustmentId: string) => void;
  onNavigate: (screen: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [tab, setTab] = useState("On hand");
  const [filterOpen, setFilterOpen] = useState(false);
  const [rackDialog, setRackDialog] = useState(false);
  const [rackNumber, setRackNumber] = useState("");
  const [rackLabel, setRackLabel] = useState("");
  const [allocationDialog, setAllocationDialog] = useState(false);
  const [rackId, setRackId] = useState(racks[0]?.id ?? "");
  const [stockItemId, setStockItemId] = useState(products[0]?.id ?? "");
  const [rackQuantity, setRackQuantity] = useState(0);
  const rows = useMemo(() => products.filter((product) => !product.archived).map((product) => ({ product, stock: stock.find((item) => item.productId === product.id) })).filter((row) => `${row.product.title} ${row.product.sku} ${row.product.variant}`.toLowerCase().includes(query.toLowerCase())), [products, stock, query]);
  const available = stock.reduce((total, item) => total + item.available, 0);
  const booked = stock.reduce((total, item) => total + item.booked, 0);
  const incoming = stock.reduce((total, item) => total + item.inAir + item.incoming, 0);
  const transit = stock.reduce((total, item) => total + item.outgoing, 0);
  const selectedRackStock = racks.find((rack) => rack.id === rackId)?.stock.find((item) => item.stockItemId === stockItemId);
  const currentRackQuantity = selectedRackStock?.quantity ?? 0;
  const canSaveRackQuantity = canSetRackStock && (
    rackQuantity === currentRackQuantity ||
    (rackQuantity > currentRackQuantity && canRackStockIn) ||
    (rackQuantity < currentRackQuantity && canRackStockOut)
  );
  const beginAllocation = (rack: WorkspaceRack) => {
    setRackId(rack.id);
    const itemId = products[0]?.id ?? "";
    setStockItemId(itemId);
    setRackQuantity(rack.stock.find((item) => item.stockItemId === itemId)?.quantity ?? 0);
    setAllocationDialog(true);
  };
  return <section className="screen-content"><PageHeader eyebrow="STOCK CONTROL" title="Inventory" description="Store-scoped ledger balances and physical rack positions." action={canAdjust ? <button className="button button-primary desktop-create" onClick={() => setAdjustOpen(true)} disabled={!products.length}><Plus size={17} /> Adjust stock</button> : undefined} />
    <div className="inventory-definition"><div className="definition-mark"><Boxes size={19} /></div><div><strong>Available is what you can sell</strong><p>On hand = Available + Booked. Transit, damaged and completed goods remain separate ledger buckets.</p></div><button className="text-action" onClick={() => onNavigate("reports")}><ClipboardList size={15} /> View inventory reports</button></div>
    <div className="bucket-grid"><div className="bucket-card bucket-available"><span><i /> Available</span><strong>{available.toLocaleString("en-BD")}</strong><small>Sellable now</small></div><div className="bucket-card bucket-booked"><span><i /> Booked</span><strong>{booked.toLocaleString("en-BD")}</strong><small>Reserved by orders</small></div><div className="bucket-card bucket-incoming"><span><i /> Supplier / return transit</span><strong>{incoming.toLocaleString("en-BD")}</strong><small>In air and incoming</small></div><div className="bucket-card bucket-transit"><span><i /> Outgoing transit</span><strong>{transit.toLocaleString("en-BD")}</strong><small>Handed to courier</small></div></div>
    {adjustments.length > 0 && <section className="panel inventory-adjustments"><div className="panel-heading"><div><h2>Adjustments awaiting approval</h2><p>Stock has not moved until a different authorized user approves.</p></div><span className="attention-count">{adjustments.length}</span></div>{adjustments.map((adjustment) => <div className="attention-item" key={adjustment.id}><span className="attention-icon attention-orange"><CircleAlert size={17} /></span><span><strong>{adjustment.code} · {adjustment.lines.map((line) => `${line.sku} × ${line.quantity}`).join(", ")}</strong><small>{adjustment.reason} · {adjustment.note}</small></span>{canApproveAdjustments && <button className="button button-outline" onClick={() => onApproveAdjustment(adjustment.id)}>Approve</button>}</div>)}</section>}
    <div className="stock-actions-row"><div className="inventory-view-tabs">{["On hand", "By bucket", "Movement history"].map((view) => <button key={view} className={tab === view ? "active" : ""} onClick={() => { setTab(view); if (view === "Movement history") onNavigate("reports"); }}>{view}</button>)}</div><button className="button button-outline" onClick={() => onNavigate("ready-parcel")}><ArrowLeftRight size={16} /> Ready Parcel</button></div>
    <div className="table-toolbar inventory-toolbar"><label className="search-field"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search SKU or product…" aria-label="Search inventory" />{query && <button onClick={() => setQuery("")}>×</button>}</label><div className="filter-wrap"><button className="button button-outline filter-button" onClick={() => setFilterOpen((value) => !value)}><SlidersHorizontal size={16} /><span>Current store</span></button>{filterOpen && <div className="filter-menu"><button className="selected" onClick={() => setFilterOpen(false)}>Current store balances <span>Scoped</span></button></div>}</div>{canAdjust && <button className="button button-outline sort-button" onClick={() => setAdjustOpen(true)} disabled={!products.length}><ArrowDownToLine size={16} /><span>Adjust</span></button>}</div>
    <div className="desktop-table-wrap"><table className="data-table inventory-table"><thead><tr><th>Sellable item</th><th>Available</th><th>Booked</th><th>On hand</th><th>In air</th><th>In transit</th><th>Damaged</th><th>Valuation</th></tr></thead><tbody>{rows.map(({ product, stock: quantity }) => { const availableQty = quantity?.available ?? 0; const bookedQty = quantity?.booked ?? 0; const onHand = availableQty + bookedQty; return <tr key={product.id}><td><div className="product-cell"><span className={`product-thumb thumb-${product.imageTone}`}><span className="product-art-glyph">◈</span></span><div><strong>{product.title}</strong><small>{product.variant} · {product.sku}</small></div></div></td><td><strong className={availableQty <= 5 ? "stock-low" : "stock-good"}>{availableQty}</strong></td><td>{bookedQty}</td><td><strong>{onHand}</strong></td><td className="muted-cell">{quantity?.inAir ?? 0}</td><td className="muted-cell">{quantity?.outgoing ?? 0}</td><td>{quantity?.damaged ?? 0}</td><td className="cost-cell">{product.cost === null ? "Restricted" : `৳${(Number(product.cost) * onHand).toLocaleString("en-BD")}`}</td></tr>; })}</tbody></table>{rows.length === 0 && <div className="table-empty"><Boxes size={24} /><strong>No sellable items in this store</strong><span>Products and stock balances will appear after they are created.</span></div>}</div>
    <section className="panel rack-management-panel"><div className="panel-heading"><div><h2>Physical racks</h2><p>Rack quantities are location assignments within the store&apos;s ledger stock.</p></div>{canManageRacks && <button className="button button-outline" onClick={() => setRackDialog(true)}><Plus size={15} /> Add rack</button>}</div>{racks.length === 0 ? <div className="table-empty"><strong>No racks configured</strong><span>{canManageRacks ? "Add a rack before preparing physical picks." : "An authorized manager can configure physical rack locations."}</span></div> : <><div className="rack-management-grid">{racks.map((rack) => <article className="rack-management-card" key={rack.id}><div><strong>Rack {rack.number}</strong><small>{rack.label || "No label"}</small></div>{canSetRackStock && <button className="text-action" onClick={() => beginAllocation(rack)}>Set stock <Plus size={14} /></button>}{rack.stock.length ? rack.stock.map((line) => <div className="rack-allocation" key={line.stockItemId}><span><strong>{line.product}</strong><small>{line.sku} · version {line.version}</small></span><span className="rack-qty">{line.quantity}</span></div>) : <p className="muted-row">No quantities assigned.</p>}</article>)}</div>{canSetRackStock && <button className="button button-outline" onClick={() => { setRackId(racks[0]?.id ?? ""); setStockItemId(products[0]?.id ?? ""); setRackQuantity(0); setAllocationDialog(true); }} disabled={!products.length}><Plus size={15} /> Assign stock to a rack</button>}</>}</section>
    <div className="inventory-footnote"><CircleAlert size={14} /><span>Rack quantities are tracked separately from stock movement balances. Ready Parcel validates versions before posting.</span></div>{canAdjust && <button className="floating-create" onClick={() => setAdjustOpen(true)} aria-label="Adjust stock" disabled={!products.length}><Plus size={22} /></button>}
    <AdjustmentDialog open={canAdjust && adjustOpen} onClose={() => setAdjustOpen(false)} products={products} onSubmit={(input) => { onAdjust(input); setAdjustOpen(false); }} />
    {rackDialog && <div className="dialog-backdrop"><section className="dialog-panel dialog-medium" role="dialog" aria-modal="true"><header className="dialog-header"><div><h2>Create physical rack</h2><p>Rack number is unique within this store.</p></div><button className="icon-button" onClick={() => setRackDialog(false)}>×</button></header><form className="dialog-body form-stack" onSubmit={(event) => { event.preventDefault(); onCreateRack({ number: rackNumber.trim(), ...(rackLabel.trim() ? { label: rackLabel.trim() } : {}) }); setRackDialog(false); setRackNumber(""); setRackLabel(""); }}><label className="field"><span>Rack number</span><input value={rackNumber} onChange={(event) => setRackNumber(event.target.value)} maxLength={40} required /></label><label className="field"><span>Label <em>Optional</em></span><input value={rackLabel} onChange={(event) => setRackLabel(event.target.value)} maxLength={120} /></label><div className="dialog-actions"><button type="button" className="button button-ghost" onClick={() => setRackDialog(false)}>Cancel</button><button type="submit" className="button button-primary">Create rack</button></div></form></section></div>}
    {allocationDialog && canSetRackStock && <div className="dialog-backdrop"><section className="dialog-panel dialog-medium" role="dialog" aria-modal="true"><header className="dialog-header"><div><h2>Set rack stock</h2><p>Enter the physical count for this rack and sellable SKU.</p></div><button className="icon-button" onClick={() => setAllocationDialog(false)}>×</button></header><form className="dialog-body form-stack" onSubmit={(event) => { event.preventDefault(); if (!rackId || !stockItemId || !canSaveRackQuantity) return; onSetRackStock({ rackId, stockItemId, quantity: rackQuantity }); setAllocationDialog(false); }}><label className="field"><span>Rack</span><select value={rackId} onChange={(event) => setRackId(event.target.value)}>{racks.map((rack) => <option key={rack.id} value={rack.id}>{rack.number} {rack.label}</option>)}</select></label><label className="field"><span>Sellable SKU</span><select value={stockItemId} onChange={(event) => { const nextId = event.target.value; setStockItemId(nextId); setRackQuantity(racks.find((rack) => rack.id === rackId)?.stock.find((line) => line.stockItemId === nextId)?.quantity ?? 0); }}>{products.filter((product) => !product.archived).map((product) => <option key={product.id} value={product.id}>{product.title} · {product.variant} · {product.sku}</option>)}</select></label><label className="field"><span>Physical quantity</span><input type="number" min="0" step="1" value={rackQuantity} onChange={(event) => setRackQuantity(Number(event.target.value))} /></label><small>Current rack count: {currentRackQuantity}</small>{!canSaveRackQuantity && <small className="field-error">Your role cannot move rack stock in that direction.</small>}<div className="dialog-actions"><button type="button" className="button button-ghost" onClick={() => setAllocationDialog(false)}>Cancel</button><button type="submit" className="button button-primary" disabled={!canSaveRackQuantity}>Save rack count</button></div></form></section></div>}
  </section>;
}
