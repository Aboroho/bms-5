"use client";

import { useMemo, useState } from "react";
import { Archive, ArrowUpRight, Boxes, ChevronDown, MoreHorizontal, PackageSearch, Plus, Search, SlidersHorizontal } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { ProductFormDialog, type NewProductInput } from "@/modules/catalogue/presentation/forms/product-form";
import type { WorkspaceProduct } from "@/shared/types/workspace";

export function ProductsScreen({ products, canCreate, canArchive, canViewInventory, onCreate, onArchive }: {
  products: WorkspaceProduct[];
  canCreate: boolean;
  canArchive: boolean;
  canViewInventory: boolean;
  onCreate: (product: NewProductInput) => void;
  onArchive: (productId: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All categories");
  const [formOpen, setFormOpen] = useState(false);
  const [showFilter, setShowFilter] = useState(false);
  const categories = ["All categories", ...new Set(products.map((product) => product.category))];
  const filtered = useMemo(() => products.filter((product) => !product.archived &&
    (category === "All categories" || product.category === category) &&
    `${product.title} ${product.sku} ${product.variant}`.toLowerCase().includes(query.toLowerCase())), [products, category, query]);

  return <section className="screen-content"><PageHeader eyebrow="PRODUCT CATALOGUE" title="Products" description="Manage your shared catalogue, sellable variants, prices and cost snapshots." action={canCreate ? <button className="button button-primary desktop-create" onClick={() => setFormOpen(true)}><Plus size={17} /> Add product</button> : undefined} />
    <div className="catalogue-summary"><div className="catalogue-summary-icon"><PackageSearch size={19} /></div><div><strong>{products.filter((product) => !product.archived).length} sellable variants</strong><span>Across {new Set(products.map((product) => product.title)).size} products and {categories.length - 1} categories</span></div>{canCreate && <button className="summary-action" onClick={() => setShowFilter((value) => !value)}>Catalogue settings <ArrowUpRight size={15} /></button>}</div>
    <div className="table-toolbar"><label className="search-field"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search product, SKU or variant…" aria-label="Search products" />{query && <button onClick={() => setQuery("")} aria-label="Clear search">×</button>}</label><div className="filter-wrap"><button className="button button-outline filter-button" onClick={() => setShowFilter((value) => !value)}><SlidersHorizontal size={16} /><span>{category}</span><ChevronDown size={15} /></button>{showFilter && <div className="filter-menu">{categories.map((item) => <button key={item} className={category === item ? "selected" : ""} onClick={() => { setCategory(item); setShowFilter(false); }}>{item}<span>{item === "All categories" ? products.length : products.filter((product) => product.category === item).length}</span></button>)}</div>}</div><span className="button button-outline sort-button"><Boxes size={16} /><span>{products.length} variants</span></span></div>
    <div className="desktop-table-wrap"><table className="data-table product-table"><thead><tr><th>Product / variant</th><th>Category</th><th>SKU</th><th>Selling price</th><th>Unit cost</th>{canViewInventory && <th>Available</th>}{canArchive && <th><span className="sr-only">Actions</span></th>}</tr></thead><tbody>{filtered.map((product) => <tr key={product.id}><td><div className="product-cell"><span className={`product-thumb thumb-${product.imageTone}`}><span className="product-art-glyph">◈</span></span><div><strong>{product.title}</strong><small>{product.variant}</small></div></div></td><td><span className="category-pill">{product.category}</span></td><td className="sku-text">{product.sku}</td><td><strong className="amount-cell">৳{Number(product.price).toLocaleString("en-BD")}</strong></td><td className="cost-cell">{product.cost === null ? "Restricted" : `৳${Number(product.cost).toLocaleString("en-BD")}`}</td>{canViewInventory && <td><span className={`stock-number ${product.available <= 5 ? "stock-low" : ""}`}>{product.available}<small> units</small></span>{product.available <= 5 && <span className="low-stock-tag">Low stock</span>}</td>}{canArchive && <td><button className="icon-button row-action" aria-label={`Archive ${product.title} ${product.variant}`} onClick={() => { if (window.confirm(`Archive ${product.title} · ${product.variant} from the shared catalogue?`)) onArchive(product.id); }}><MoreHorizontal size={18} /></button></td>}</tr>)}</tbody></table></div>
    <div className="mobile-product-grid">{filtered.map((product) => <article key={product.id} className="mobile-product-card"><div className={`product-thumb thumb-${product.imageTone}`}><span className="product-art-glyph">◈</span></div><div className="mobile-product-title"><strong>{product.title}</strong><small>{product.variant} · {product.sku}</small><span>{product.category}</span></div><div className="mobile-product-price"><strong>৳{Number(product.price).toLocaleString("en-BD")}</strong><small className={canViewInventory && product.available <= 5 ? "stock-low" : ""}>{canViewInventory ? `${product.available} available` : "Stock restricted"}</small></div></article>)}</div>
    {filtered.length === 0 && <div className="table-empty"><PackageSearch size={25} /><strong>No products match</strong><span>Try another search or add a new sellable SKU.</span></div>}
    <div className="table-footer"><span>Showing <strong>{filtered.length}</strong> of <strong>{products.filter((product) => !product.archived).length}</strong> variants</span><span className="cost-footnote"><Archive size={13} /> Costs visible to authorized staff</span></div>
    {canCreate && <><button className="floating-create" onClick={() => setFormOpen(true)} aria-label="Add product"><Plus size={22} /></button><ProductFormDialog open={formOpen} onClose={() => setFormOpen(false)} onSubmit={(product) => { onCreate(product); setFormOpen(false); }} /></>}
  </section>;
}
