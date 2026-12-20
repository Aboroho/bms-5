"use client";

import { useState } from "react";
import { ArrowUpRight, Banknote, CircleHelp, Plus, ReceiptText, WalletCards } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import type { WorkspaceExpense, WorkspaceOrder } from "@/shared/types/workspace";

type ExpenseType = "ADVERTISEMENT" | "SALARY" | "PACKAGING_MATERIALS" | "RENT" | "OTHER";
const expenseTypes: { value: ExpenseType; label: string }[] = [
  { value: "ADVERTISEMENT", label: "Advertisement" },
  { value: "SALARY", label: "Salary" },
  { value: "PACKAGING_MATERIALS", label: "Packaging materials" },
  { value: "RENT", label: "Rent" },
  { value: "OTHER", label: "Other" },
];
function todayBusinessDate() {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  return `${parts.find((part) => part.type === "year")?.value}-${parts.find((part) => part.type === "month")?.value}-${parts.find((part) => part.type === "day")?.value}`;
}

export function FinanceScreen({ orders, expenses, canViewPayments, canViewInStorePayments, canCreateExpense, onCreateExpense }: {
  orders: WorkspaceOrder[];
  expenses: WorkspaceExpense[];
  canViewPayments: boolean;
  canViewInStorePayments: boolean;
  canCreateExpense: boolean;
  onCreateExpense: (input: { type: ExpenseType; amount: string; expenseDate: string; note?: string }) => void;
}) {
  const [tab, setTab] = useState("Overview");
  const [addingExpense, setAddingExpense] = useState(false);
  const [amount, setAmount] = useState("");
  const [type, setType] = useState<ExpenseType>("PACKAGING_MATERIALS");
  const [expenseDate, setExpenseDate] = useState(todayBusinessDate);
  const [note, setNote] = useState("");
  const collected = orders.reduce((sum, order) => sum + Number(order.collected ?? 0), 0);
  const expenseTotal = expenses.reduce((sum, expense) => sum + Number(expense.amount), 0);
  const courierOrders = orders.filter((order) => order.courierBooked);
  const unsettledCourierOrders = courierOrders.filter((order) => order.settlementStatus === "Unsettled" || order.settlementStatus === "In payment");
  const inStoreOrders = orders.filter((order) => order.channel === "In-store");
  const showCollections = canViewPayments || canViewInStorePayments;
  const tabs = ["Overview", ...(canViewPayments ? ["Courier reconciliation"] : []), ...(canViewPayments || canViewInStorePayments ? ["In-store collections"] : []), "Expenses"];

  return <section className="screen-content"><PageHeader eyebrow="OPERATIONAL FINANCE" title="Finance" description="Recorded collections, courier reconciliation status and operating expenses." action={canCreateExpense ? <button className="button button-primary desktop-create" onClick={() => setAddingExpense(true)}><Plus size={17} /> Add expense</button> : undefined} />
    <div className="finance-disclaimer"><CircleHelp size={16} /><span>Operational summaries only. This screen does not represent double-entry or statutory accounting.</span></div>
    <div className="finance-kpi-grid">{showCollections && <div className="finance-kpi"><span><WalletCards size={17} /> Recorded collections</span><strong>৳{collected.toLocaleString("en-BD", { maximumFractionDigits: 2 })}</strong><small>From payment records visible to your account</small></div>}{canViewPayments && <div className="finance-kpi"><span><Banknote size={17} /> Courier consignments unsettled</span><strong>{unsettledCourierOrders.length}</strong><small>Orders with an open payout state</small></div>}<div className="finance-kpi"><span><ReceiptText size={17} /> Expenses in view</span><strong>৳{expenseTotal.toLocaleString("en-BD", { maximumFractionDigits: 2 })}</strong><small>{expenses.length} stored expense record{expenses.length === 1 ? "" : "s"}</small></div></div>
    <div className="finance-tabs">{tabs.map((item) => <button key={item} className={tab === item ? "active" : ""} onClick={() => setTab(item)}>{item}</button>)}</div>
    {tab === "Overview" ? <div className="finance-content-grid"><section className="panel finance-batch-panel"><div className="panel-heading"><div><h2>Current financial activity</h2><p>Order and expense records in the selected store</p></div></div><div className="finance-overview-summary"><div><span>Orders</span><strong>{orders.length}</strong></div>{showCollections && <div><span>Collections visible</span><strong>৳{collected.toLocaleString("en-BD", { maximumFractionDigits: 2 })}</strong></div>}<div><span>Expenses</span><strong>৳{expenseTotal.toLocaleString("en-BD", { maximumFractionDigits: 2 })}</strong></div></div><button className="panel-bottom-link" onClick={() => setTab("Expenses")}>Review expenses <ArrowUpRight size={15} /></button></section>{canViewPayments && <section className="panel settlement-aside"><div className="panel-heading"><div><h2>Courier settlement status</h2><p>Based on linked order and payout records</p></div></div><div className="settlement-progress-row"><span>Settled orders</span><strong>{courierOrders.filter((order) => order.settlementStatus === "Settled").length}</strong></div><div className="settlement-progress-row"><span>In payment</span><strong>{courierOrders.filter((order) => order.settlementStatus === "In payment").length}</strong></div><div className="settlement-progress-row"><span>Unsettled</span><strong>{unsettledCourierOrders.filter((order) => order.settlementStatus === "Unsettled").length}</strong></div><div className="settlement-aside-note"><CircleHelp size={14} /> Only imported and matched courier payouts appear in settlement status.</div></section>}</div>
      : tab === "Courier reconciliation" ? <section className="panel expenses-panel"><div className="panel-heading"><div><h2>Courier-linked orders</h2><p>Settlement state is read from matched payout records.</p></div></div><div className="desktop-table-wrap"><table className="data-table"><thead><tr><th>Order</th><th>Courier</th><th>Consignment</th><th>Order status</th><th>Settlement</th></tr></thead><tbody>{courierOrders.map((order) => <tr key={order.recordId}><td><strong>{order.id}</strong></td><td>{order.courier ?? "—"}</td><td>{order.consignment ?? "—"}</td><td>{order.status}</td><td>{order.settlementStatus}</td></tr>)}</tbody></table>{courierOrders.length === 0 && <div className="table-empty"><strong>No courier-linked orders</strong><span>Orders appear after an actual courier consignment is recorded.</span></div>}</div></section>
      : tab === "In-store collections" ? <section className="panel expenses-panel"><div className="panel-heading"><div><h2>Counter orders</h2><p>In-store payment records, separate from courier settlements.</p></div></div><div className="desktop-table-wrap"><table className="data-table"><thead><tr><th>Order</th><th>Customer</th><th>Order value</th><th>Collected</th><th>Order date</th></tr></thead><tbody>{inStoreOrders.map((order) => <tr key={order.recordId}><td><strong>{order.id}</strong></td><td>{order.customer}</td><td>৳{Number(order.collectable).toLocaleString("en-BD")}</td><td>{order.collected === null ? "Restricted" : `৳${Number(order.collected).toLocaleString("en-BD")}`}</td><td>{order.date}</td></tr>)}</tbody></table>{inStoreOrders.length === 0 && <div className="table-empty"><strong>No in-store payments</strong><span>Counter orders and their recorded collections will appear here.</span></div>}</div></section>
      : <section className="panel expenses-panel"><div className="panel-heading"><div><h2>Recorded expenses</h2><p>Operating costs saved for the selected store.</p></div>{canCreateExpense && <button className="button button-outline" onClick={() => setAddingExpense(true)}><Plus size={15} /> Add expense</button>}</div><div className="desktop-table-wrap"><table className="data-table"><thead><tr><th>Expense</th><th>Category</th><th>Store</th><th>Date</th><th>Amount</th></tr></thead><tbody>{expenses.map((expense) => <tr key={expense.id}><td><strong>{expense.note}</strong></td><td><span className="category-pill">{expense.type}</span></td><td>{expense.store}</td><td>{expense.date}</td><td><strong>৳{Number(expense.amount).toLocaleString("en-BD", { maximumFractionDigits: 2 })}</strong></td></tr>)}</tbody></table>{expenses.length === 0 && <div className="table-empty"><strong>No expenses recorded</strong><span>Use Add expense to save an operational cost for this store.</span></div>}</div></section>}
    {addingExpense && canCreateExpense && <div className="dialog-backdrop"><section className="dialog-panel dialog-medium" role="dialog" aria-modal="true"><header className="dialog-header"><div><h2>Record an expense</h2><p>The selected store and actor are recorded on the server.</p></div><button className="icon-button" onClick={() => setAddingExpense(false)} aria-label="Close">×</button></header><form className="dialog-body form-stack" onSubmit={(event) => { event.preventDefault(); if (Number(amount) <= 0) return; onCreateExpense({ type, amount, expenseDate, ...(note.trim() ? { note: note.trim() } : {}) }); setAmount(""); setNote(""); setAddingExpense(false); }}><label className="field"><span>Expense category</span><select value={type} onChange={(event) => setType(event.target.value as ExpenseType)}>{expenseTypes.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label><div className="form-grid two-col"><label className="field"><span>Amount (৳)</span><input type="number" min="0.01" step="0.01" required value={amount} onChange={(event) => setAmount(event.target.value)} /></label><label className="field"><span>Expense date</span><input type="date" value={expenseDate} onChange={(event) => setExpenseDate(event.target.value)} required /></label></div><label className="field"><span>Note <em>Optional</em></span><input value={note} onChange={(event) => setNote(event.target.value)} placeholder="What was this expense for?" /></label><div className="dialog-actions"><button className="button button-ghost" type="button" onClick={() => setAddingExpense(false)}>Cancel</button><button className="button button-primary" type="submit"><Plus size={15} /> Save expense</button></div></form></section></div>}
  </section>;
}
