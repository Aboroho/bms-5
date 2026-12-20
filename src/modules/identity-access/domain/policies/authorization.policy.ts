import type { PermissionKey } from "./permission-catalog.policy";

export interface ActorAccess { isAdministrator: boolean; permissions: ReadonlySet<PermissionKey>; accessibleStoreIds: ReadonlySet<string>; activeStoreIds: ReadonlySet<string> }

export function assertAuthorized(actor: ActorAccess, required: readonly PermissionKey[], storeIds: readonly string[] = []): void {
  if (!actor.isAdministrator && required.some((permission) => !actor.permissions.has(permission))) {
    throw new Error("FORBIDDEN: You do not have permission to perform this action.");
  }
  const distinctStores = new Set(storeIds.filter(Boolean));
  if ([...distinctStores].some((storeId) => !actor.activeStoreIds.has(storeId))) {
    throw new Error("FORBIDDEN_STORE: The selected store is inactive or unavailable.");
  }
  if (!actor.isAdministrator && [...distinctStores].some((storeId) => !actor.accessibleStoreIds.has(storeId))) {
    throw new Error("FORBIDDEN_STORE: You do not have access to this store.");
  }
}
