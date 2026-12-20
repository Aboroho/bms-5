"use client";

import { useState } from "react";
import { Building2, Plus, ShieldCheck, Store, UsersRound } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { AccessControlSettings } from "@/modules/identity-access/presentation/components/access-control-settings";
import type { WorkspaceStore } from "@/shared/types/workspace";

interface IdentityAccess {
  canManageUsers: boolean;
  canManageRoles: boolean;
  isAdministrator: boolean;
}

export function SettingsScreen({
  onToast,
  identityAccess,
  stores,
  activeStoreId,
  onCreateStore,
}: {
  onToast: (message: string) => void;
  identityAccess: IdentityAccess;
  stores: WorkspaceStore[];
  activeStoreId: string | null;
  onCreateStore: (store: { code: string; name: string; type: "STORE" | "WAREHOUSE"; district?: string; address?: string }) => void;
}) {
  const [active, setActive] = useState("stores");
  const [addingStore, setAddingStore] = useState(false);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [type, setType] = useState<"STORE" | "WAREHOUSE">("STORE");
  const [district, setDistrict] = useState("");
  const [address, setAddress] = useState("");
  const canManageLocations = identityAccess.isAdministrator;
  const sections = [
    { id: "stores", title: "Stores & warehouses", detail: "Real active locations available to your account.", icon: Store },
    ...(identityAccess.canManageUsers || identityAccess.canManageRoles ? [{ id: "users", title: "Users & permissions", detail: "Accounts, roles and store access assignments.", icon: UsersRound }] : []),
    { id: "security", title: "Security & audit", detail: "Authentication and access-control status.", icon: ShieldCheck },
  ];
  const selected = sections.find((section) => section.id === active) ?? sections[0]!;
  const SelectedIcon = selected.icon;

  return <section className="screen-content"><PageHeader eyebrow="ADMINISTRATION" title="Settings" description="Manage locations and access for this PostgreSQL-backed workspace." /><div className="settings-layout"><nav className="settings-nav" aria-label="Settings sections">{sections.map((section) => { const Icon = section.icon; return <button key={section.id} className={active === section.id ? "active" : ""} onClick={() => setActive(section.id)}><Icon size={17} /><span>{section.title}</span></button>; })}</nav><div className="settings-detail"><div className="settings-detail-head"><span className="settings-detail-icon"><SelectedIcon size={20} /></span><div><h2>{selected.title}</h2><p>{selected.detail}</p></div></div>
      {active === "stores" ? <div className="settings-form-card"><div className="settings-save-row"><div className="secure-note"><Building2 size={14} /> {stores.length} active location{stores.length === 1 ? "" : "s"} in your accessible scope</div>{canManageLocations && <button className="button button-primary" onClick={() => setAddingStore((value) => !value)}><Plus size={15} /> Add location</button>}</div>{stores.length ? <div className="desktop-table-wrap"><table className="data-table"><thead><tr><th>Location</th><th>Code</th><th>Type</th><th>Access</th></tr></thead><tbody>{stores.map((store) => <tr key={store.id}><td><strong>{store.name}</strong></td><td>{store.code}</td><td>{store.type === "WAREHOUSE" ? "Warehouse" : "Retail store"}</td><td>{store.id === activeStoreId ? "Active location" : "Accessible"}</td></tr>)}</tbody></table></div> : <div className="table-empty"><strong>No active locations</strong><span>An administrator must add a location to start business workflows.</span></div>}{addingStore && <form className="form-stack settings-add-store" onSubmit={(event) => { event.preventDefault(); onCreateStore({ code: code.trim().toUpperCase(), name: name.trim(), type, ...(district.trim() ? { district: district.trim() } : {}), ...(address.trim() ? { address: address.trim() } : {}) }); setAddingStore(false); setCode(""); setName(""); setDistrict(""); setAddress(""); }}><div className="form-grid two-col"><label className="field"><span>Location code</span><input value={code} onChange={(event) => setCode(event.target.value)} minLength={2} maxLength={16} required /></label><label className="field"><span>Location name</span><input value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={120} required /></label><label className="field"><span>Type</span><select value={type} onChange={(event) => setType(event.target.value as "STORE" | "WAREHOUSE")}><option value="STORE">Retail store</option><option value="WAREHOUSE">Warehouse</option></select></label><label className="field"><span>District</span><input value={district} onChange={(event) => setDistrict(event.target.value)} /></label><label className="field field-full"><span>Address</span><input value={address} onChange={(event) => setAddress(event.target.value)} /></label></div><div className="dialog-actions"><button type="button" className="button button-ghost" onClick={() => setAddingStore(false)}>Cancel</button><button type="submit" className="button button-primary">Create location</button></div></form>}</div> : active === "users" ? <AccessControlSettings {...identityAccess} /> : <div className="settings-form-card"><div className="integration-status good"><span className="integration-status-icon"><ShieldCheck size={16} /></span><div><strong>Database-backed authentication is active</strong><small>Public sign-up is disabled. User, role and store permissions are checked on each protected request.</small></div></div><p className="integration-explanation">No external courier or ecommerce account is reported as connected here. Manual courier references must be entered from an actual carrier booking; no provider request is simulated.</p><button className="button button-outline" onClick={() => onToast("Identity and access settings are managed by authorized administrators.")}>Security information</button></div>}
    </div></div></section>;
}
