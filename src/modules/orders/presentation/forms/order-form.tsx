"use client";

import { useState } from "react";
import { CircleAlert, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { Dialog } from "@/components/shared/dialog";
import type { WorkspaceChannel, WorkspaceProduct } from "@/shared/types/workspace";

export interface NewOrderInput {
  customer: string;
  phone: string;
  address: string;
  channel: WorkspaceChannel;
  productId: string;
  quantity: number;
  lineDiscount: string;
  orderDiscount: string;
  deliveryCharge: string;
  advance: string;
  orderDate: string;
  holdUntil: string;
  note: string;
}

export function OrderFormDialog({ open, onClose, products, canRecordAdvance, canCreateCounterSale, canEditDiscounts, onSubmit }: { open: boolean; onClose: () => void; products: WorkspaceProduct[]; canRecordAdvance: boolean; canCreateCounterSale: boolean; canEditDiscounts: boolean; onSubmit: (input: NewOrderInput) => void }) {
  const [customer, setCustomer] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [channel, setChannel] = useState<WorkspaceChannel>("Facebook");
  const [productId, setProductId] = useState(products[0]?.id ?? "");
  const [quantity, setQuantity] = useState(1);
  const [lineDiscount, setLineDiscount] = useState("0");
  const [orderDiscount, setOrderDiscount] = useState("0");
  const [deliveryCharge, setDeliveryCharge] = useState("80");
  const [advance, setAdvance] = useState("0");
  const [orderDate, setOrderDate] = useState("");
  const [holdUntil, setHoldUntil] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  const selectedProduct = products.find((product) => product.id === productId);
  const subtotal = Number(selectedProduct?.price ?? 0) * quantity;
  const estimatedTotal = Math.max(0, subtotal - Number(lineDiscount || 0) - Number(orderDiscount || 0)) + Number(deliveryCharge || 0);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!customer.trim() || !phone.trim() || !productId) { setError("Add the customer, phone number and a product to continue."); return; }
    if (channel !== "In-store" && !address.trim()) { setError("Add a delivery address for online orders."); return; }
    if (!Number.isSafeInteger(quantity) || quantity <= 0) { setError("Quantity must be a positive whole number."); return; }
    setError("");
    onSubmit({ customer: customer.trim(), phone: phone.trim(), address: address.trim(), channel, productId, quantity, lineDiscount: canEditDiscounts ? lineDiscount : "0", orderDiscount: canEditDiscounts ? orderDiscount : "0", deliveryCharge: channel === "In-store" ? "0" : deliveryCharge, advance: canRecordAdvance && channel !== "In-store" ? advance : "0", orderDate, holdUntil, note: note.trim() });
  }

  return (
    <Dialog open={open} onClose={onClose} title="Create an order" description="Add customer and product details. The server recalculates all totals before saving." size="large">
      <form className="form-stack" onSubmit={submit}>
        <div className="form-section-title"><span className="form-section-icon"><ShoppingBag size={17} /></span><div><strong>Order details</strong><small>Choose the sales channel and customer.</small></div></div>
        <div className="form-grid two-col">
          <label className="field"><span>Sales channel</span><select value={channel} onChange={(e) => setChannel(e.target.value as WorkspaceChannel)}><option>Facebook</option><option>Instagram</option><option>Website</option>{canCreateCounterSale && <option>In-store</option>}<option>Other</option></select></label>
          <label className="field"><span>Customer name</span><input value={customer} onChange={(e) => setCustomer(e.target.value)} placeholder="e.g. Nusrat Jahan" autoComplete="name" /></label>
          <label className="field"><span>Phone number</span><input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01XXX-XXXXXX" inputMode="tel" autoComplete="tel" /></label>
          {channel === "In-store" ? <label className="field"><span>Order date <em>Optional</em></span><input type="date" value={orderDate} onChange={(e) => setOrderDate(e.target.value)} /></label> : <label className="field"><span>Delivery address</span><input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Area, upazila, district" /></label>}
        </div>
        <div className="form-section-title form-section-spaced"><span className="form-section-icon"><Plus size={17} /></span><div><strong>Line items</strong><small>One sellable SKU per line.</small></div></div>
        <div className="order-product-row">
          <label className="field product-select-field"><span>Product / variant</span><select value={productId} onChange={(e) => setProductId(e.target.value)}>{products.filter((product) => !product.archived).map((product) => <option key={product.id} value={product.id}>{product.title} · {product.variant} · {product.sku}</option>)}</select></label>
          <label className="field quantity-field"><span>Qty</span><input type="number" min="1" step="1" value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} /></label>
        </div>
        <div className={`form-grid ${canEditDiscounts ? "three-col" : "two-col"}`}>
          {canEditDiscounts && <label className="field"><span>Line discount (৳)</span><input type="number" min="0" step="0.01" value={lineDiscount} onChange={(e) => setLineDiscount(e.target.value)} /></label>}
          {canEditDiscounts && <label className="field"><span>Order discount (৳)</span><input type="number" min="0" step="0.01" value={orderDiscount} onChange={(e) => setOrderDiscount(e.target.value)} /></label>}
          <label className="field"><span>Delivery charge (৳)</span><input type="number" min="0" step="0.01" value={deliveryCharge} onChange={(e) => setDeliveryCharge(e.target.value)} disabled={channel === "In-store"} /></label>
        </div>
        <div className="form-grid two-col">
          {canRecordAdvance && channel !== "In-store" && <label className="field"><span>Advance collected (৳)</span><input type="number" min="0" step="0.01" value={advance} onChange={(e) => setAdvance(e.target.value)} /></label>}
          <label className="field"><span>Hold until <em>Optional</em></span><input type="date" value={holdUntil} onChange={(e) => setHoldUntil(e.target.value)} /></label>
          <label className="field field-full"><span>Internal note <em>Optional</em></span><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Only visible to your team" /></label>
        </div>
        <div className="order-preview"><div><span>Estimated customer collectable</span><small>Final amount is recalculated on save</small></div><strong>৳{estimatedTotal.toLocaleString("en-BD", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></div>
        {error && <div className="form-error"><CircleAlert size={17} /><span>{error}</span></div>}
        <div className="dialog-actions"><button className="button button-ghost" type="button" onClick={onClose}><Trash2 size={16} /> Discard</button><button className="button button-primary" type="submit">Create order <span>→</span></button></div>
      </form>
    </Dialog>
  );
}
