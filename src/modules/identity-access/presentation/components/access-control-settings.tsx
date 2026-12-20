"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { KeyRound, Plus, ShieldCheck, Store, Trash2, UserRound, UsersRound } from "lucide-react";
import { Dialog } from "@/components/shared/dialog";

type RoleRecord = {
  id: string;
  name: string;
  description: string | null;
  isAdministrator: boolean;
  protected: boolean;
  userCount: number;
  permissions: string[];
  createdAt: string;
};

type PermissionRecord = { key: string; category: string; label: string; adminOnly: boolean };
type StoreRecord = { id: string; name: string; code: string; type: string };
type UserRecord = {
  id: string;
  name: string;
  email: string;
  active: boolean;
  roleId: string | null;
  role: { id: string; name: string; isAdministrator: boolean } | null;
  primaryStoreId: string | null;
  stores: StoreRecord[];
  createdAt: string;
};

type IdentityData = {
  users: UserRecord[];
  roles: RoleRecord[];
  catalog: PermissionRecord[];
  stores: StoreRecord[];
};
type UserDraft = {
  name: string;
  email: string;
  password: string;
  roleId: string;
  storeIds: string[];
  primaryStoreId: string | null;
  active: boolean;
};
type RoleDraft = { name: string; description: string; permissions: string[] };

async function responseError(response: Response) {
  try {
    const body = (await response.json()) as { error?: { message?: string } };
    return body.error?.message ?? "The request could not be completed.";
  } catch {
    return "The request could not be completed.";
  }
}

export function AccessControlSettings({
  canManageUsers,
  canManageRoles,
  isAdministrator,
}: {
  canManageUsers: boolean;
  canManageRoles: boolean;
  isAdministrator: boolean;
}) {
  const [identity, setIdentity] = useState<IdentityData>({
    users: [],
    roles: [],
    catalog: [],
    stores: [],
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  const [tab, setTab] = useState<"users" | "roles">(canManageUsers ? "users" : "roles");
  const [userEditor, setUserEditor] = useState<UserRecord | "new" | null>(null);
  const [roleEditor, setRoleEditor] = useState<RoleRecord | "new" | null>(null);
  const [query, setQuery] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const requests: Promise<Response>[] = [fetch("/api/roles", { cache: "no-store" })];
      if (canManageUsers) requests.push(fetch("/api/users", { cache: "no-store" }));
      const responses = await Promise.all(requests);
      for (const response of responses) {
        if (!response.ok) throw new Error(await responseError(response));
      }
      const rolePayload = (await responses[0]!.json()) as {
        data: RoleRecord[];
        catalog: PermissionRecord[];
      };
      const userPayload = canManageUsers
        ? ((await responses[1]!.json()) as {
            data: UserRecord[];
            roles: Array<{ id: string; name: string; isAdministrator: boolean }>;
            stores: StoreRecord[];
          })
        : null;
      const roles = rolePayload.data.map((role) => ({
        ...role,
        permissions: role.permissions ?? [],
        userCount: role.userCount ?? 0,
      }));
      setIdentity({
        users: userPayload?.data ?? [],
        roles:
          userPayload?.roles.map((role) => {
            const full = roles.find((candidate) => candidate.id === role.id);
            return (
              full ?? {
                id: role.id,
                name: role.name,
                description: null,
                isAdministrator: role.isAdministrator,
                protected: false,
                userCount: 0,
                permissions: [],
                createdAt: "",
              }
            );
          }) ?? roles,
        catalog: rolePayload.catalog,
        stores: userPayload?.stores ?? [],
      });
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Access records could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [canManageUsers]);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  const filteredUsers = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return identity.users;
    return identity.users.filter((user) =>
      `${user.name} ${user.email} ${user.role?.name ?? ""} ${user.stores.map((store) => store.name).join(" ")}`
        .toLowerCase()
        .includes(needle),
    );
  }, [identity.users, query]);

  async function saveUser(draft: UserDraft) {
    setSaving(true);
    setStatus("");
    try {
      const isNew = userEditor === "new";
      const endpoint = isNew ? "/api/users" : `/api/users/${encodeURIComponent(userEditor!.id)}`;
      const method = isNew ? "POST" : "PATCH";
      const body = isNew
        ? {
            name: draft.name,
            email: draft.email,
            password: draft.password,
            roleId: draft.roleId,
            storeIds: draft.storeIds,
            primaryStoreId: draft.primaryStoreId,
          }
        : {
            name: draft.name,
            roleId: draft.roleId,
            storeIds: draft.storeIds,
            primaryStoreId: draft.primaryStoreId,
            active: draft.active,
          };
      const response = await fetch(endpoint, {
        method,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!response.ok) throw new Error(await responseError(response));
      setUserEditor(null);
      setStatus(
        isNew
          ? "User account created. Share the initial password securely."
          : "User access updated.",
      );
      await load();
    } catch (error) {
      const message = error instanceof Error ? error.message : "The user could not be saved.";
      setStatus(message);
      throw error instanceof Error ? error : new Error(message);
    } finally {
      setSaving(false);
    }
  }

  async function saveRole(draft: RoleDraft) {
    setSaving(true);
    setStatus("");
    try {
      const isNew = roleEditor === "new";
      const endpoint = isNew ? "/api/roles" : `/api/roles/${encodeURIComponent(roleEditor!.id)}`;
      const response = await fetch(endpoint, {
        method: isNew ? "POST" : "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(draft),
      });
      if (!response.ok) throw new Error(await responseError(response));
      setRoleEditor(null);
      setStatus(isNew ? "Role created." : "Role permissions updated.");
      await load();
    } catch (error) {
      const message = error instanceof Error ? error.message : "The role could not be saved.";
      setStatus(message);
      throw error instanceof Error ? error : new Error(message);
    } finally {
      setSaving(false);
    }
  }

  async function removeRole(role: RoleRecord) {
    if (!window.confirm(`Delete the ${role.name} role? This cannot be undone.`)) return;
    setSaving(true);
    setStatus("");
    try {
      const response = await fetch(`/api/roles/${encodeURIComponent(role.id)}`, {
        method: "DELETE",
      });
      if (!response.ok) throw new Error(await responseError(response));
      setStatus(`${role.name} role deleted.`);
      await load();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "The role could not be deleted.");
    } finally {
      setSaving(false);
    }
  }

  const rolesForAssignment = identity.roles.filter(
    (role) => isAdministrator || !role.isAdministrator,
  );
  const showTabs = canManageUsers && canManageRoles;

  return (
    <div className="access-control-panel">
      <div className="access-panel-heading">
        <div>
          <span className="access-eyebrow">IDENTITY & ACCESS</span>
          <h3>People and permissions</h3>
          <p>Accounts, role permissions and store access are managed on the server.</p>
        </div>
        <span className="access-live-pill">
          <i /> Server managed
        </span>
      </div>
      {showTabs && (
        <div className="access-tabs" role="tablist" aria-label="Access management sections">
          <button
            role="tab"
            aria-selected={tab === "users"}
            className={tab === "users" ? "active" : ""}
            onClick={() => setTab("users")}
          >
            <UsersRound size={15} />
            Users
          </button>
          <button
            role="tab"
            aria-selected={tab === "roles"}
            className={tab === "roles" ? "active" : ""}
            onClick={() => setTab("roles")}
          >
            <KeyRound size={15} />
            Roles & permissions
          </button>
        </div>
      )}

      {status && (
        <div className="access-status" role="status">
          {status}
          <button type="button" onClick={() => setStatus("")} aria-label="Dismiss message">
            ×
          </button>
        </div>
      )}
      {loadError && (
        <div className="access-error" role="alert">
          <strong>Could not load access records</strong>
          <span>{loadError}</span>
          <button className="button button-outline" type="button" onClick={() => void load()}>
            Try again
          </button>
        </div>
      )}
      {loading && !loadError ? (
        <div className="access-loading">
          <span className="auth-spinner" /> Loading access records…
        </div>
      ) : null}

      {!loading && !loadError && tab === "users" && canManageUsers && (
        <section className="access-content" aria-label="User accounts">
          <div className="access-toolbar">
            <label className="access-search">
              <span className="sr-only">Search users</span>
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search name, email, role or store"
              />
            </label>
            <button
              className="button button-primary"
              type="button"
              onClick={() => setUserEditor("new")}
              disabled={!rolesForAssignment.length}
            >
              <Plus size={15} /> Add user
            </button>
          </div>
          {identity.users.length === 0 ? (
            <div className="access-empty">
              <UserRound size={20} />
              <strong>No user accounts found</strong>
              <span>Create an account and assign its role and store scope.</span>
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="access-empty">
              <strong>No users match that search.</strong>
            </div>
          ) : (
            <div className="access-user-list">
              {filteredUsers.map((user) => (
                <article className="access-user-row" key={user.id}>
                  <span className="access-avatar">{initials(user.name)}</span>
                  <div className="access-user-main">
                    <strong>{user.name}</strong>
                    <span>{user.email}</span>
                    <small>
                      <Store size={12} />
                      {user.stores.length
                        ? user.stores.map((store) => store.name).join(" · ")
                        : "No store access"}
                    </small>
                  </div>
                  <div className="access-user-meta">
                    <span
                      className={`access-role-chip ${user.role?.isAdministrator ? "admin" : ""}`}
                    >
                      {user.role?.name ?? "No role"}
                    </span>
                    <span className={`access-active-chip ${user.active ? "active" : "inactive"}`}>
                      <i />
                      {user.active ? "Active" : "Inactive"}
                    </span>
                  </div>
                  <button
                    className="button button-outline access-edit-button"
                    type="button"
                    onClick={() => setUserEditor(user)}
                  >
                    Manage
                  </button>
                </article>
              ))}
            </div>
          )}
          <p className="access-note">
            <ShieldCheck size={14} /> Store assignments are enforced separately from role
            permissions. Deactivated accounts cannot create a session.
          </p>
        </section>
      )}

      {!loading && !loadError && tab === "roles" && (canManageRoles || canManageUsers) && (
        <section className="access-content" aria-label="Roles and permissions">
          <div className="access-toolbar">
            <div className="access-toolbar-copy">
              <strong>
                {identity.roles.length} role{identity.roles.length === 1 ? "" : "s"}
              </strong>
              <span>Administrator-only permissions cannot be added to regular roles.</span>
            </div>
            {canManageRoles && (
              <button
                className="button button-primary"
                type="button"
                onClick={() => setRoleEditor("new")}
              >
                <Plus size={15} /> Create role
              </button>
            )}
          </div>
          {identity.roles.length === 0 ? (
            <div className="access-empty">
              <KeyRound size={20} />
              <strong>No roles available</strong>
              <span>
                Run the protected database bootstrap to create the Administrator and Staff roles.
              </span>
            </div>
          ) : (
            <div className="access-role-list">
              {identity.roles.map((role) => (
                <article className="access-role-card" key={role.id}>
                  <div className="access-role-title">
                    <span className={`access-role-icon ${role.isAdministrator ? "admin" : ""}`}>
                      {role.isAdministrator ? <ShieldCheck size={17} /> : <KeyRound size={16} />}
                    </span>
                    <div>
                      <strong>{role.name}</strong>
                      <small>
                        {role.description ||
                          (role.isAdministrator
                            ? "Full access to this business."
                            : "No description provided.")}
                      </small>
                    </div>
                    <span className="access-role-count">
                      {role.userCount} user{role.userCount === 1 ? "" : "s"}
                    </span>
                  </div>
                  {role.isAdministrator ? (
                    <div className="access-admin-summary">
                      <ShieldCheck size={13} /> Administrator role has full access and is protected
                      from edits.
                    </div>
                  ) : (
                    <div className="access-permission-chips">
                      {role.permissions.length ? (
                        role.permissions
                          .slice(0, 9)
                          .map((permission) => (
                            <span key={permission}>
                              {permission.replaceAll(".", " · ").replaceAll("_", " ")}
                            </span>
                          ))
                      ) : (
                        <span className="access-no-permissions">No permissions assigned</span>
                      )}
                      {role.permissions.length > 9 && (
                        <span>+{role.permissions.length - 9} more</span>
                      )}
                    </div>
                  )}
                  {canManageRoles && !role.protected && !role.isAdministrator && (
                    <div className="access-role-actions">
                      <button
                        type="button"
                        className="button button-outline"
                        onClick={() => setRoleEditor(role)}
                      >
                        Edit permissions
                      </button>
                      <button
                        type="button"
                        className="button button-ghost access-delete-button"
                        onClick={() => void removeRole(role)}
                        disabled={saving}
                      >
                        <Trash2 size={14} /> Delete
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {!canManageUsers && !canManageRoles && (
        <div className="access-error" role="alert">
          Your account does not have permission to manage people or roles.
        </div>
      )}

      {userEditor && (
        <UserEditorDialog
          key={userEditor === "new" ? "new-user" : userEditor.id}
          user={userEditor === "new" ? null : userEditor}
          roles={rolesForAssignment}
          stores={identity.stores}
          saving={saving}
          onClose={() => setUserEditor(null)}
          onSubmit={saveUser}
        />
      )}
      {roleEditor && (
        <RoleEditorDialog
          key={roleEditor === "new" ? "new-role" : roleEditor.id}
          role={roleEditor === "new" ? null : roleEditor}
          catalog={identity.catalog}
          saving={saving}
          onClose={() => setRoleEditor(null)}
          onSubmit={saveRole}
        />
      )}
    </div>
  );
}

function UserEditorDialog({
  user,
  roles,
  stores,
  saving,
  onClose,
  onSubmit,
}: {
  user: UserRecord | null;
  roles: Array<{ id: string; name: string; isAdministrator: boolean }>;
  stores: StoreRecord[];
  saving: boolean;
  onClose: () => void;
  onSubmit: (draft: UserDraft) => Promise<void>;
}) {
  const [name, setName] = useState(user?.name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [password, setPassword] = useState("");
  const [roleId, setRoleId] = useState(user?.roleId ?? roles[0]?.id ?? "");
  const [storeIds, setStoreIds] = useState(user?.stores.map((store) => store.id) ?? []);
  const [primaryStoreId, setPrimaryStoreId] = useState(
    user?.stores.some((store) => store.id === user.primaryStoreId) ? user.primaryStoreId : null,
  );
  const [active, setActive] = useState(user?.active ?? true);
  const [error, setError] = useState("");

  function toggleStore(storeId: string) {
    const next = storeIds.includes(storeId)
      ? storeIds.filter((id) => id !== storeId)
      : [...storeIds, storeId];
    setStoreIds(next);
    if (primaryStoreId && !next.includes(primaryStoreId)) setPrimaryStoreId(next[0] ?? null);
    if (!primaryStoreId && next.length) setPrimaryStoreId(next[0]!);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!roleId) {
      setError("Choose a role before saving this account.");
      return;
    }
    const selectedRole = roles.find((role) => role.id === roleId);
    if (selectedRole && !selectedRole.isAdministrator && storeIds.length === 0) {
      setError("Assign at least one active store to every non-administrator account.");
      return;
    }
    if (primaryStoreId && !storeIds.includes(primaryStoreId)) {
      setError("The primary store must also be selected for this user.");
      return;
    }
    if (!user && password.length < 12) {
      setError("Use an initial password with at least 12 characters.");
      return;
    }
    try {
      await onSubmit({
        name: name.trim(),
        email: email.trim(),
        password,
        roleId,
        storeIds,
        primaryStoreId,
        active,
      });
    } catch (submitError) {
      setError(
        submitError instanceof Error ? submitError.message : "The account could not be saved.",
      );
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={user ? "Manage user access" : "Create user account"}
      description={
        user
          ? "Update this account's role, activity and assigned stores."
          : "Accounts are created with a role and store scope. Share the initial password privately."
      }
      size="large"
    >
      <form className="form-stack access-editor-form" onSubmit={submit}>
        <div className="form-grid two-col">
          <label className="field">
            <span>Full name</span>
            <input
              autoComplete="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
              maxLength={120}
            />
          </label>
          <label className="field">
            <span>Work email</span>
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
              maxLength={254}
              disabled={Boolean(user)}
            />
          </label>
          {!user && (
            <label className="field field-full">
              <span>Initial password</span>
              <input
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                minLength={12}
                maxLength={128}
              />
              <small>
                At least 12 characters. The password is stored as a one-way hash and never shown
                again.
              </small>
            </label>
          )}
          <label className="field">
            <span>Role</span>
            <select value={roleId} onChange={(event) => setRoleId(event.target.value)} required>
              <option value="">Choose a role</option>
              {roles.map((role) => (
                <option key={role.id} value={role.id}>
                  {role.name}
                  {role.isAdministrator ? " · Administrator" : ""}
                </option>
              ))}
            </select>
          </label>
          {user && (
            <label className="access-checkbox-field">
              <input
                type="checkbox"
                checked={active}
                onChange={(event) => setActive(event.target.checked)}
              />
              <span>
                <strong>Account active</strong>
                <small>Inactive accounts cannot sign in or use protected APIs.</small>
              </span>
            </label>
          )}
        </div>
        <div className="access-store-assignment">
          <div>
            <strong>Store access</strong>
            <small>
              Choose locations for this account. Non-administrators need at least one active store.
            </small>
          </div>
          {stores.length ? (
            <div className="access-store-options">
              {stores.map((store) => (
                <label key={store.id}>
                  <input
                    type="checkbox"
                    checked={storeIds.includes(store.id)}
                    onChange={() => toggleStore(store.id)}
                  />
                  <span>
                    <Store size={13} />
                    <strong>{store.name}</strong>
                    <small>
                      {store.type === "WAREHOUSE" ? "Warehouse" : "Store"} · {store.code}
                    </small>
                  </span>
                </label>
              ))}
            </div>
          ) : (
            <p className="access-no-permissions">No active stores are available to assign.</p>
          )}
        </div>
        <label className="field">
          <span>
            Primary store <em>Optional</em>
          </span>
          <select
            value={primaryStoreId ?? ""}
            onChange={(event) => setPrimaryStoreId(event.target.value || null)}
          >
            <option value="">No primary store</option>
            {stores
              .filter((store) => storeIds.includes(store.id))
              .map((store) => (
                <option key={store.id} value={store.id}>
                  {store.name}
                </option>
              ))}
          </select>
        </label>
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <button className="button button-ghost" type="button" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button className="button button-primary" type="submit" disabled={saving}>
            {saving ? "Saving…" : user ? "Save access" : "Create account"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function RoleEditorDialog({
  role,
  catalog,
  saving,
  onClose,
  onSubmit,
}: {
  role: RoleRecord | null;
  catalog: PermissionRecord[];
  saving: boolean;
  onClose: () => void;
  onSubmit: (draft: RoleDraft) => Promise<void>;
}) {
  const [name, setName] = useState(role?.name ?? "");
  const [description, setDescription] = useState(role?.description ?? "");
  const [permissions, setPermissions] = useState(() => new Set(role?.permissions ?? []));
  const [error, setError] = useState("");
  const groupedCatalog = useMemo(() => {
    const groups = new Map<string, PermissionRecord[]>();
    for (const permission of catalog) {
      const rows = groups.get(permission.category) ?? [];
      rows.push(permission);
      groups.set(permission.category, rows);
    }
    return [...groups.entries()].sort(([left], [right]) => left.localeCompare(right));
  }, [catalog]);

  function togglePermission(permission: PermissionRecord) {
    if (permission.adminOnly) return;
    setPermissions((current) => {
      const next = new Set(current);
      if (next.has(permission.key)) next.delete(permission.key);
      else next.add(permission.key);
      return next;
    });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!name.trim()) {
      setError("Enter a role name.");
      return;
    }
    try {
      await onSubmit({
        name: name.trim(),
        description: description.trim(),
        permissions: [...permissions],
      });
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "The role could not be saved.");
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={role ? `Edit ${role.name}` : "Create role"}
      description="Select the business capabilities this role should receive. Store access is assigned per user."
      size="large"
    >
      <form className="form-stack access-editor-form" onSubmit={submit}>
        <div className="form-grid two-col">
          <label className="field">
            <span>Role name</span>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
              maxLength={80}
            />
          </label>
          <label className="field">
            <span>
              Description <em>Optional</em>
            </span>
            <input
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={500}
            />
          </label>
        </div>
        <div className="access-permission-heading">
          <div>
            <strong>Permissions</strong>
            <small>{permissions.size} selected</small>
          </div>
          <span>
            <ShieldCheck size={13} /> Admin-only permissions are locked
          </span>
        </div>
        <div className="access-permission-groups">
          {groupedCatalog.map(([category, entries]) => (
            <fieldset className="access-permission-group" key={category}>
              <legend>{category}</legend>
              <div>
                {entries.map((permission) => (
                  <label
                    className={permission.adminOnly ? "locked" : ""}
                    key={permission.key}
                    title={permission.adminOnly ? "Administrator-only permission" : permission.key}
                  >
                    <input
                      type="checkbox"
                      checked={permissions.has(permission.key)}
                      disabled={permission.adminOnly}
                      onChange={() => togglePermission(permission)}
                    />
                    <span>{permission.label}</span>
                    {permission.adminOnly && <small>Admin only</small>}
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </div>
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <button className="button button-ghost" type="button" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button className="button button-primary" type="submit" disabled={saving}>
            {saving ? "Saving…" : role ? "Save role" : "Create role"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function initials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => word[0]?.toUpperCase() ?? "")
      .join("") || "U"
  );
}
