"use client";

import { useState } from "react";
import { Store, Warehouse } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";

export function StoreSetupScreen({ onCreated }: { onCreated: (input: { code: string; name: string; type: "STORE" | "WAREHOUSE"; address?: string; district?: string }) => void }) {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [type, setType] = useState<"STORE" | "WAREHOUSE">("STORE");
  const [address, setAddress] = useState("");
  const [district, setDistrict] = useState("");
  return <section className="screen-content"><PageHeader eyebrow="FIRST-TIME SETUP" title="Create your first store" description="Business activity is store-scoped. Add a real location before entering stock, customers or orders." /><div className="settings-form-card"><div className="form-section-title"><span className="form-section-icon">{type === "STORE" ? <Store size={17} /> : <Warehouse size={17} />}</span><div><strong>Location details</strong><small>This store will be assigned to your administrator account.</small></div></div><form className="form-stack" onSubmit={(event) => { event.preventDefault(); onCreated({ code: code.trim().toUpperCase(), name: name.trim(), type, ...(address.trim() ? { address: address.trim() } : {}), ...(district.trim() ? { district: district.trim() } : {}) }); }}><div className="form-grid two-col"><label className="field"><span>Store code</span><input value={code} onChange={(event) => setCode(event.target.value)} placeholder="BOGURA-01" minLength={2} maxLength={16} required /></label><label className="field"><span>Location name</span><input value={name} onChange={(event) => setName(event.target.value)} placeholder="Bogura Main Store" minLength={2} maxLength={120} required /></label><label className="field"><span>Location type</span><select value={type} onChange={(event) => setType(event.target.value as "STORE" | "WAREHOUSE")}><option value="STORE">Retail store</option><option value="WAREHOUSE">Warehouse</option></select></label><label className="field"><span>District</span><input value={district} onChange={(event) => setDistrict(event.target.value)} placeholder="Optional" /></label><label className="field field-full"><span>Address</span><input value={address} onChange={(event) => setAddress(event.target.value)} placeholder="Street, area or locality" /></label></div><div className="dialog-actions"><button className="button button-primary" type="submit">Create store and continue <span>→</span></button></div></form></div></section>;
}
