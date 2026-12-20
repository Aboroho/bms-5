"use client";

import { useState } from "react";
import { ArrowDownToLine, ArrowRight, BarChart3, Boxes, CalendarDays, CircleDollarSign, FileBarChart, PackageCheck, Search, ShoppingBag, Truck } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import type { WorkspaceOrder, WorkspacePurchase, WorkspaceStock } from "@/shared/types/workspace";

interface ReportCard { id: string; title: string; description: string; icon: typeof BarChart3; category: string; tone: string }
const reportList: ReportCard[] = [
  { id: "sales-date", title: "Sales by date", description: "Daily order value and order count.", icon: CalendarDays, category: "Sales", tone: "green" },
  { id: "sales-channel", title: "Sales by channel", description: "Compare recorded order value across sales channels.", icon: BarChart3, category: "Sales", tone: "blue" },
  { id: "order-book", title: "Order book", description: "Current order status, items and customer collectable.", icon: ShoppingBag, category: "Orders", tone: "violet" },
  { id: "stock-levels", title: "Stock levels", description: "Ledger balances by sellable SKU and store.", icon: Boxes, category: "Inventory", tone: "amber" },
  { id: "stock-movements", title: "Stock movements", description: "Append-only inventory movements and references.", icon: PackageCheck, category: "Inventory", tone: "green" },
  { id: "purchases", title: "Purchases & receipts", description: "Supplier commitments and receipt progress.", icon: Truck, category: "Purchasing", tone: "blue" },
  { id: "courier-charges", title: "Courier reconciliation", description: "Matched collections, charges and settlement status.", icon: CircleDollarSign, category: "Finance", tone: "violet" },
  { id: "profit", title: "Operational profit", description: "Order line cost and recorded courier charges.", icon: FileBarChart, category: "Finance", tone: "amber" },
];

function dateInDhaka(value: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(value);
  return `${parts.find((part) => part.type === "year")?.value}-${parts.find((part) => part.type === "month")?.value}-${parts.find((part) => part.type === "day")?.value}`;
}
function defaultFrom() {
  const date = new Date(`${dateInDhaka(new Date())}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() - 29);
  return date.toISOString().slice(0, 10);
}

export function ReportsScreen({ orders, stock, purchases, storeId, storeName, canViewOrders, canViewInventory, canViewMovements, canViewPurchases, canViewCosts, canViewPayments, canViewProfit, canExport, onToast }: {
  orders: WorkspaceOrder[];
  stock: WorkspaceStock[];
  purchases: WorkspacePurchase[];
  storeId: string | null;
  storeName: string;
  canViewOrders: boolean;
  canViewInventory: boolean;
  canViewMovements: boolean;
  canViewPurchases: boolean;
  canViewCosts: boolean;
  canViewPayments: boolean;
  canViewProfit: boolean;
  canExport: boolean;
  onToast: (message: string) => void;
}) {
  const [category, setCategory] = useState("All reports");
  const [active, setActive] = useState<string | null>(null);
  const [from, setFrom] = useState(defaultFrom);
  const [through, setThrough] = useState(() => dateInDhaka(new Date()));
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState<Record<string, string | number>>({});
  const canViewReport = (reportId: string) => {
    if (["sales-date", "sales-channel", "order-book"].includes(reportId)) return canViewOrders;
    if (reportId === "stock-levels") return canViewInventory;
    if (reportId === "stock-movements") return canViewMovements;
    if (reportId === "purchases") return canViewPurchases && canViewCosts;
    if (reportId === "courier-charges") return canViewPayments;
    if (reportId === "profit") return canViewProfit;
    return false;
  };
  const filtered = reportList.filter((report) => (category === "All reports" || report.category === category) && `${report.title} ${report.description}`.toLowerCase().includes(query.toLowerCase()) && canViewReport(report.id));

  async function loadReport(reportId: string) {
    if (!storeId) return onToast("Select an active store before viewing reports.");
    setActive(reportId);
    setLoading(true);
    try {
      const url = new URL("/api/reports", window.location.origin);
      url.searchParams.set("report", reportId);
      url.searchParams.set("from", from);
      url.searchParams.set("through", through);
      url.searchParams.set("storeId", storeId);
      const response = await fetch(url, { cache: "no-store" });
      const payload = await response.json() as { data?: { rows?: Record<string, unknown>[]; summary?: Record<string, string | number> }; error?: { message?: string } };
      if (!response.ok || !payload.data) throw new Error(payload.error?.message ?? "The report could not be loaded.");
      setRows(payload.data.rows ?? []);
      setSummary(payload.data.summary ?? {});
    } catch (error) {
      setRows([]);
      onToast(error instanceof Error ? error.message : "The report could not be loaded.");
    } finally {
      setLoading(false);
    }
  }

  async function exportCsv(reportId: string) {
    if (!canExport) return onToast("Your account does not have report export permission.");
    if (!storeId) return onToast("Select an active store before exporting.");
    try {
      const url = new URL("/api/reports", window.location.origin);
      url.searchParams.set("report", reportId);
      url.searchParams.set("from", from);
      url.searchParams.set("through", through);
      url.searchParams.set("storeId", storeId);
      url.searchParams.set("export", "csv");
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) {
        const payload = await response.json() as { error?: { message?: string } };
        throw new Error(payload.error?.message ?? "The report export could not be created.");
      }
      const blob = await response.blob();
      const downloadUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = `boroho-${reportId}-${from}-${through}.csv`;
      link.click();
      URL.revokeObjectURL(downloadUrl);
      onToast(`${reportList.find((report) => report.id === reportId)?.title ?? "Report"} exported from PostgreSQL.`);
    } catch (error) {
      onToast(error instanceof Error ? error.message : "The report export could not be created.");
    }
  }

  const previewColumns = rows.length ? Object.keys(rows[0]!) : [];
  const orderValue = orders.reduce((total, order) => total + Number(order.collectable), 0);
  const availableUnits = stock.reduce((total, item) => total + item.available, 0);
  const summaryCards = [
    ...(canViewOrders ? [{ value: String(orders.length), label: "orders loaded" }, { value: `৳${orderValue.toLocaleString("en-BD", { maximumFractionDigits: 2 })}`, label: "customer collectable" }] : []),
    ...(canViewInventory ? [{ value: availableUnits.toLocaleString("en-BD"), label: "available units" }] : []),
    ...(canViewPurchases ? [{ value: String(purchases.filter((purchase) => purchase.pending > 0).length), label: "open purchases" }] : []),
  ];
  return <section className="screen-content"><PageHeader eyebrow="BUSINESS INSIGHT" title="Reports" description="PostgreSQL-backed reports, scoped to your accessible store and selected period." />
    <div className="report-filter-panel"><div className="report-date-fields"><label className="field"><span>From</span><input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label><label className="field"><span>Through</span><input type="date" value={through} onChange={(event) => setThrough(event.target.value)} /></label><button className="button button-primary" onClick={() => active ? void loadReport(active) : onToast("Choose a report to view the selected date range.")}>Apply range <ArrowRight size={15} /></button></div><div className="report-scope"><span className="live-dot" /> {storeName} <span>·</span> Asia/Dhaka business dates</div></div>
    <div className="report-summary-row">{summaryCards.map((card) => <div key={card.label}><strong>{card.value}</strong><span>{card.label}</span></div>)}</div>
    <div className="report-catalogue-header"><div><h2>Report catalogue</h2><p>Viewing and exports are checked against your role and store scope.</p></div><label className="search-field report-search"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a report…" /></label></div><div className="report-category-tabs">{["All reports", "Sales", "Orders", "Inventory", "Purchasing", "Finance"].map((item) => <button key={item} className={category === item ? "active" : ""} onClick={() => setCategory(item)}>{item}</button>)}</div>
    <div className="report-card-grid">{filtered.map((report) => { const Icon = report.icon; return <article className={`report-card ${active === report.id ? "report-selected" : ""}`} key={report.id}><div className="report-card-top"><span className={`report-icon report-${report.tone}`}><Icon size={19} /></span><button className="report-arrow" aria-label={`View ${report.title}`} onClick={() => void loadReport(report.id)}><ArrowRight size={16} /></button></div><span className="report-category-label">{report.category}</span><h3>{report.title}</h3><p>{report.description}</p><div className="report-card-actions"><button onClick={() => void loadReport(report.id)}>View report <ArrowRight size={14} /></button><button disabled={!canExport || !canViewReport(report.id)} onClick={() => void exportCsv(report.id)} aria-label={`Export ${report.title}`}><ArrowDownToLine size={15} /></button></div></article>; })}</div>
    {active && <section className="panel report-preview"><div className="panel-heading"><div><h2>{reportList.find((item) => item.id === active)?.title}</h2><p>{from} to {through} · {storeName}{Object.keys(summary).length ? ` · ${Object.entries(summary).map(([key, value]) => `${key}: ${value}`).join(" · ")}` : ""}</p></div><button className="button button-primary" disabled={!canExport || !canViewReport(active)} onClick={() => void exportCsv(active)}><ArrowDownToLine size={15} /> Export CSV</button></div><div className="report-preview-table">{loading ? <div className="table-empty"><strong>Loading report…</strong></div> : rows.length ? <table className="data-table"><thead><tr>{previewColumns.map((column) => <th key={column}>{column.replaceAll(/([A-Z])/g, " $1")}</th>)}</tr></thead><tbody>{rows.slice(0, 100).map((row, index) => <tr key={`${String(row.reference ?? row.order ?? row.purchase ?? index)}-${index}`}>{previewColumns.map((column) => <td key={column}>{String(row[column] ?? "—")}</td>)}</tr>)}</tbody></table> : <div className="table-empty"><strong>No records in this range</strong><span>Try a wider date range or choose another report.</span></div>}</div></section>}
  </section>;
}
