export const PERMISSIONS = [
  "products.view", "products.create", "products.edit", "products.archive", "products.restore", "products.delete", "costs.view", "catalog_settings.manage", "price_tags.print",
  "inventory.view", "inventory.racks.view", "inventory.racks.manage", "inventory.racks.in", "inventory.racks.out", "inventory.racks.transfer", "inventory.adjust", "inventory.adjust.approve", "inventory.adjust.reverse", "inventory.override", "inventory.movements.view", "inventory.cost.view", "inventory.reconcile", "inventory.ready_parcel.view", "inventory.ready_parcel.start", "inventory.ready_parcel.update", "inventory.ready_parcel.confirm", "inventory.ready_parcel.discard",
  "transfers.view", "transfers.create", "transfers.reverse",
  "purchases.view", "purchases.create", "purchases.edit", "purchases.cancel", "purchases.receive", "purchases.complete", "purchases.extra_received", "suppliers.view", "suppliers.manage",
  "customers.view", "customers.create", "customers.edit", "customers.archive", "customers.restore", "customers.delete",
  "orders.view", "orders.create", "orders.edit", "orders.edit_price", "orders.labels.manage", "orders.confirm", "orders.hold", "orders.cancel", "orders.delete", "orders.courier", "orders.mark_dispatched", "orders.book_courier", "orders.status.override", "orders.edit_after_dispatch", "orders.stock_override", "invoices.print",
  "returns.manage", "returns.inspect", "returns.process", "returns.delivery_result", "returns.outcome", "exchanges.manage", "exchanges.goods_receipt_override", "refunds.record", "refunds.manage", "refunds.override",
  "payments.view", "payments.sync", "payments.create", "payments.match", "payments.in_store.view", "payments.in_store.create", "payments.in_store.manage",
  "expenses.view", "expenses.create", "expenses.edit", "expenses.delete", "accounting_batches.view", "accounting_batches.create", "accounting_batches.finalize", "accounting_batches.revert", "accounting_batches.delete",
  "reports.view", "reports.export", "reports.profit", "audit.accounting", "users.manage", "roles.manage", "employees.manage", "settings.manage", "activity.view", "pos.settings",
  "ecommerce.view", "ecommerce.playground", "ecommerce.manage", "ecommerce.keys.manage", "ecommerce.tracking.view", "ecommerce.tracking.retry", "ecommerce.analytics.view", "ecommerce.attribution.correct",
] as const;

export type PermissionKey = (typeof PERMISSIONS)[number];
export const ADMIN_ONLY_PERMISSIONS: ReadonlySet<PermissionKey> = new Set([
  "inventory.override", "transfers.reverse", "orders.edit_after_dispatch", "orders.stock_override", "exchanges.goods_receipt_override", "refunds.override", "accounting_batches.revert", "ecommerce.playground", "ecommerce.manage", "ecommerce.keys.manage", "ecommerce.tracking.retry", "ecommerce.attribution.correct",
]);

export function isPermissionKey(value: string): value is PermissionKey {
  return (PERMISSIONS as readonly string[]).includes(value);
}

export function validateRolePermissionAssignment(isAdministrator: boolean, permissions: readonly PermissionKey[]): void {
  if (isAdministrator) return;
  const forbidden = permissions.find((permission) => ADMIN_ONLY_PERMISSIONS.has(permission));
  if (forbidden) throw new RangeError(`The administrator-only permission ${forbidden} cannot be assigned to a regular role.`);
}
