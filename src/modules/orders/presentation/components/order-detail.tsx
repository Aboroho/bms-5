"use client";

import { useState } from "react";
import { Activity, ArrowDownLeft, ArrowRight, Copy, ExternalLink, FileText, MapPin, Package, Phone, Plus, RotateCcw, Tag, Truck, UserRound, X } from "lucide-react";
import { Dialog } from "@/components/shared/dialog";
import { StatusBadge } from "@/components/shared/status-badge";
import { formatBdt } from "@/shared/domain/money";
import type { WorkspaceOrder } from "@/shared/types/workspace";

export type OrderAction = "confirm" | "book" | "dispatch" | "deliver" | "return" | "accept-return" | "damage-return" | "lose-return" | "cancel";
type DetailTab = "items" | "customer" | "return" | "exchange" | "activity";
type BookingDetails = { courierName: string; consignmentId: string };

export function OrderDetailDialog({ order, onClose, onAction, onAddLabel, onPrint, canPrintInvoice, canConfirmOrder, canBookCourier, canDispatchOrder, canRecordDelivery, canStartReturn, canInspectReturn, canCancelOrder, canManageLabels }: {
  order: WorkspaceOrder | null;
  onClose: () => void;
  onAction: (order: WorkspaceOrder, action: OrderAction, booking?: BookingDetails) => void;
  onAddLabel: (order: WorkspaceOrder, text: string) => void;
  onPrint: (order: WorkspaceOrder) => void;
  canPrintInvoice: boolean;
  canConfirmOrder: boolean;
  canBookCourier: boolean;
  canDispatchOrder: boolean;
  canRecordDelivery: boolean;
  canStartReturn: boolean;
  canInspectReturn: boolean;
  canCancelOrder: boolean;
  canManageLabels: boolean;
}) {
  const [tab, setTab] = useState<DetailTab>("items");
  const [showLabel, setShowLabel] = useState(false);
  const [showBooking, setShowBooking] = useState(false);
  const [courierName, setCourierName] = useState("");
  const [consignmentId, setConsignmentId] = useState("");
  const [labelText, setLabelText] = useState("");
  if (!order) return null;
  const collectedPercent = order.collected !== null && Number(order.collectable) > 0 ? Math.min(100, Number(order.collected) / Number(order.collectable) * 100) : 0;
  const canConfirm = canConfirmOrder && order.status === "Pending";
  const canBook = canBookCourier && order.status === "Confirmed";
  const canDispatch = canDispatchOrder && (order.status === "Packaged" || order.status === "Ready to dispatch");
  const canDeliver = canRecordDelivery && order.status === "Dispatched";
  const canReturn = canStartReturn && (order.status === "Delivered" || order.status === "Dispatched");
  const canInspectCurrentReturn = canInspectReturn && order.status === "Return processing";
  const canCancel = canCancelOrder && (order.status === "Pending" || order.status === "Confirmed");
  const doBook = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!courierName.trim() || !consignmentId.trim()) return;
    onAction(order, "book", { courierName: courierName.trim(), consignmentId: consignmentId.trim() });
    setShowBooking(false);
    setCourierName("");
    setConsignmentId("");
  };

  return <Dialog open={Boolean(order)} onClose={onClose} title="Order details" description={`${order.id} · ${order.date}`} size="large">
    <div className="order-detail-topline"><div className="order-detail-customer"><span className="avatar-large">{order.customer.split(" ").slice(0, 2).map((part) => part[0]).join("")}</span><div><h3>{order.customer}</h3><div className="order-detail-subline"><span>{order.channel} order</span><span>·</span><StatusBadge status={order.status} /></div></div></div>{canPrintInvoice && <button className="button button-outline" onClick={() => onPrint(order)}><FileText size={16} /> Invoice</button>}</div>
    <div className="order-financial-banner"><div className="financial-banner-main"><span>Customer collectable</span><strong>{formatBdt(order.collectable)}</strong><small>{order.collected === null ? "Collection details are not available to this account" : Number(order.collected) === 0 ? "No collection recorded" : `${formatBdt(order.collected)} collected`}</small></div><div className="financial-banner-details"><div><span>Items</span><strong>{formatBdt(order.lines.reduce((sum, line) => sum + Number(line.unitPrice) * line.quantity, 0))}</strong></div><div><span>Line discount</span><strong>− {formatBdt(order.lineDiscount)}</strong></div><div><span>Order discount</span><strong>− {formatBdt(order.orderDiscount)}</strong></div><div><span>Delivery</span><strong>{formatBdt(order.deliveryCharge)}</strong></div></div>{order.collected !== null && <div className="collection-progress"><span style={{ width: `${collectedPercent}%` }} /></div>}</div>
    <nav className="detail-tabs" aria-label="Order details tabs">{([["items", "Line items"], ["customer", "Customer & courier"], ["return", "Return & delivery"], ["exchange", "Exchange"], ["activity", "Activity"]] as [DetailTab, string][]).map(([value, label]) => <button key={value} className={tab === value ? "active" : ""} onClick={() => setTab(value)}>{label}</button>)}</nav>
    <div className="detail-tab-content">
      {tab === "items" && <div className="detail-items">{order.lines.map((line) => <div className="detail-line-item" key={line.id}><span className="product-art product-art-mint"><Package size={22} /></span><div className="detail-product"><strong>{line.product}</strong><small>{line.variant} · SKU {line.sku}</small><span>Qty {line.quantity} × {formatBdt(line.unitPrice)}</span></div><div className="detail-line-total"><StatusBadge status={line.status} /><strong>{formatBdt(line.lineTotal)}</strong></div></div>)}<div className="detail-line-note"><span>Internal note</span><p>{order.address || "No delivery address attached."}</p></div></div>}
      {tab === "customer" && <div className="customer-courier-grid"><div className="mini-detail-card"><div className="mini-card-title"><UserRound size={16} /><strong>Customer</strong></div><p>{order.customer}</p>{order.phone && <a href={`tel:${order.phone}`}><Phone size={14} /> {order.phone}</a>}<span><MapPin size={14} /> {order.address || "In-store purchase"}</span></div><div className="mini-detail-card"><div className="mini-card-title"><Truck size={16} /><strong>Courier booking</strong></div>{order.consignment ? <><p>{order.courier ?? "Courier"}</p><button className="copy-value" onClick={() => void navigator.clipboard?.writeText(order.consignment ?? "")}>{order.consignment}<Copy size={13} /></button><span className="courier-state"><i /> Booking recorded</span></> : <><p>Not booked</p><span>A real carrier name and consignment ID are required to record a manual booking.</span></>}</div></div>}
      {tab === "return" && <div className="workflow-placeholder"><span className="workflow-icon"><RotateCcw size={20} /></span>{order.status === "Return processing" ? <><strong>Inspect the physical return</strong><p>Choose an outcome only after the goods arrive at the expected store.</p>{canInspectCurrentReturn ? <div className="return-outcome-actions"><button className="button button-primary" onClick={() => onAction(order, "accept-return")}>Sellable · return to Available</button><button className="button button-outline" onClick={() => onAction(order, "damage-return")}>Mark damaged</button><button className="button button-ghost" onClick={() => onAction(order, "lose-return")}>Mark lost</button></div> : <span className="helper-pill">Return inspection access is restricted</span>}</> : <><strong>Delivery & physical return</strong><p>Record the physical outcome. Courier status alone does not update inventory.</p>{canDeliver ? <button className="button button-primary" onClick={() => onAction(order, "deliver")}>Record delivered <ArrowRight size={15} /></button> : canReturn ? <button className="button button-outline" onClick={() => onAction(order, "return")}>Start return processing <ArrowDownLeft size={15} /></button> : <span className="helper-pill">No delivery or return action is available to your account</span>}</>}</div>}
      {tab === "exchange" && <div className="workflow-placeholder"><span className="workflow-icon"><RotateCcw size={20} /></span><strong>Exchange workflow</strong><p>Exchange replacement orders are not enabled from this screen. No exchange or inventory changes have been recorded.</p></div>}
      {tab === "activity" && <div className="activity-list"><div className="activity-event"><span className="activity-marker activity-green"><Plus size={13} /></span><div><strong>Order created</strong><small>{order.date} · stored in PostgreSQL</small></div><span className="activity-amount">{formatBdt(order.collectable)}</span></div>{order.courierBooked && <div className="activity-event"><span className="activity-marker activity-blue"><Truck size={13} /></span><div><strong>Courier booking recorded</strong><small>{order.courier} · {order.consignment}</small></div></div>}<div className="activity-event"><span className="activity-marker activity-gray"><Activity size={13} /></span><div><strong>Current status: {order.status}</strong><small>Internal order status; courier settlement is separate.</small></div></div></div>}
    </div>
    {order.labels.length > 0 && <div className="order-detail-labels">{order.labels.map((label, index) => <span key={`${label.text}-${index}`} className={`order-label label-${label.type.toLowerCase()}`}>{label.text}{label.source === "SYSTEM" && <small>System</small>}</span>)}{canManageLabels && <button className="add-label-button" onClick={() => setShowLabel((value) => !value)}><Plus size={13} /> Label</button>}</div>}
    {order.labels.length === 0 && canManageLabels && <button className="add-label-inline" onClick={() => setShowLabel((value) => !value)}><Plus size={13} /> Add order label</button>}
    {showLabel && canManageLabels && <form className="label-add-row" onSubmit={(event) => { event.preventDefault(); if (!labelText.trim()) return; onAddLabel(order, labelText.trim()); setLabelText(""); setShowLabel(false); }}><input value={labelText} onChange={(event) => setLabelText(event.target.value)} placeholder="Label text" autoFocus maxLength={80} /><button className="button button-primary button-small" type="submit"><Tag size={13} /> Add label</button><button type="button" className="icon-button" aria-label="Close label form" onClick={() => setShowLabel(false)}><X size={15} /></button></form>}
    {showBooking && <form className="form-stack courier-booking-form" onSubmit={doBook}><div className="inline-warning"><Truck size={16} /> This records a manual booking reference only; no carrier API request is made.</div><div className="form-grid two-col"><label className="field"><span>Courier name</span><input value={courierName} onChange={(event) => setCourierName(event.target.value)} maxLength={120} required /></label><label className="field"><span>Real consignment ID</span><input value={consignmentId} onChange={(event) => setConsignmentId(event.target.value)} maxLength={160} required /></label></div><div className="dialog-actions"><button type="button" className="button button-ghost" onClick={() => setShowBooking(false)}>Cancel</button><button type="submit" className="button button-primary">Save booking reference</button></div></form>}
    <div className="order-action-bar"><div className="order-action-hint"><ExternalLink size={14} /> Status, courier and settlement are stored separately.</div><div className="order-action-buttons">{canConfirm && <button className="button button-primary" onClick={() => onAction(order, "confirm")}>Confirm order <ArrowRight size={15} /></button>}{canBook && <button className="button button-primary" onClick={() => setShowBooking(true)}><Truck size={15} /> Record courier booking</button>}{canDispatch && <button className="button button-primary" onClick={() => onAction(order, "dispatch")}>Mark dispatched <Truck size={15} /></button>}{canDeliver && <button className="button button-primary" onClick={() => onAction(order, "deliver")}>Record delivered <ArrowRight size={15} /></button>}{canReturn && <button className="button button-outline" onClick={() => onAction(order, "return")}>Start return <RotateCcw size={15} /></button>}{canCancel && <button className="button button-ghost danger-text" onClick={() => onAction(order, "cancel")}>Cancel</button>}</div></div>
  </Dialog>;
}
