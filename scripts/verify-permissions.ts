import assert from "node:assert/strict";
import {
  ADMIN_ONLY_PERMISSIONS,
  PERMISSIONS,
  validateRolePermissionAssignment,
} from "../src/modules/identity-access/domain/policies/permission-catalog.policy";

const uniquePermissions = new Set(PERMISSIONS);
assert.equal(uniquePermissions.size, PERMISSIONS.length, "Permission keys must be unique.");
for (const permission of ADMIN_ONLY_PERMISSIONS) {
  assert.ok(
    uniquePermissions.has(permission),
    `Admin-only permission is not registered: ${permission}`,
  );
  assert.throws(
    () => validateRolePermissionAssignment(false, [permission]),
    /administrator-only permission/i,
    `Regular roles must not receive ${permission}.`,
  );
  assert.doesNotThrow(() => validateRolePermissionAssignment(true, [permission]));
}

for (const required of [
  "orders.create",
  "inventory.view",
  "purchases.complete",
  "payments.match",
  "reports.view",
  "users.manage",
] as const) {
  assert.ok(
    uniquePermissions.has(required),
    `Required business permission is missing: ${required}`,
  );
}

console.log(
  `Permission catalog valid: ${PERMISSIONS.length} unique keys, ${ADMIN_ONLY_PERMISSIONS.size} administrator-only keys.`,
);
