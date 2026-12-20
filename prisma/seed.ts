import "dotenv/config";
import { hashPassword } from "better-auth/crypto";
import { closeDatabaseConnections, getPrisma } from "@/shared/infrastructure/database";
import {
  ADMIN_ONLY_PERMISSIONS,
  PERMISSIONS,
  type PermissionKey,
} from "@/modules/identity-access/domain/policies/permission-catalog.policy";

const DEFAULT_STAFF_PERMISSIONS = [
  "products.view",
  "inventory.view",
  "inventory.movements.view",
  "orders.view",
  "orders.create",
  "orders.confirm",
  "customers.view",
  "customers.create",
  "customers.edit",
  "reports.view",
] as const satisfies readonly PermissionKey[];

function permissionDescription(key: PermissionKey) {
  const [, action = "manage"] = key.split(".");
  return action.replaceAll("_", " ").replace(/^./, (letter) => letter.toUpperCase());
}

type AdminBootstrapConfig = { email: string; name: string; password: string };

function readAdminBootstrapConfig(): AdminBootstrapConfig {
  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;
  const name = process.env.SEED_ADMIN_NAME?.trim();
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Set SEED_ADMIN_EMAIL to a valid email address of 254 characters or fewer.");
  }
  if (!name || name.length > 120)
    throw new Error("Set SEED_ADMIN_NAME to a name of 1 to 120 characters.");
  if (
    !password ||
    password.length < 12 ||
    password.length > 128 ||
    password.trim().length === 0 ||
    password.trim() === "change-this-local-password"
  ) {
    throw new Error(
      "Set SEED_ADMIN_PASSWORD to a unique password between 12 and 128 characters; do not use the example value.",
    );
  }
  return { email, name, password };
}

async function seedPermissions() {
  const prisma = getPrisma();
  for (const key of PERMISSIONS) {
    const [category] = key.split(".");
    const description = permissionDescription(key);
    const adminOnly = ADMIN_ONLY_PERMISSIONS.has(key);
    await prisma.permission.upsert({
      where: { key },
      update: { description, category: category!.replaceAll("_", " "), adminOnly },
      create: { key, description, category: category!.replaceAll("_", " "), adminOnly },
    });
  }

  const existingAdminRole = await prisma.role.findUnique({
    where: { name: "Administrator" },
    select: { isAdmin: true },
  });
  if (existingAdminRole && !existingAdminRole.isAdmin) {
    throw new Error(
      'A non-administrator role named "Administrator" already exists. Rename or review it before running the bootstrap.',
    );
  }

  const adminRole = await prisma.role.upsert({
    where: { name: "Administrator" },
    update: {
      description: "Full access to the business workspace.",
      protected: true,
    },
    create: {
      name: "Administrator",
      description: "Full access to the business workspace.",
      isAdmin: true,
      protected: true,
    },
  });

  const existingStaffRole = await prisma.role.findUnique({
    where: { name: "Staff" },
    select: { id: true },
  });
  if (!existingStaffRole) {
    const staffRole = await prisma.role.create({
      data: {
        name: "Staff",
        description: "A starting role for day-to-day order and stock visibility.",
      },
    });
    const permissionRows = await prisma.permission.findMany({
      where: { key: { in: [...DEFAULT_STAFF_PERMISSIONS] } },
      select: { id: true },
    });
    await prisma.rolePermission.createMany({
      data: permissionRows.map((permission) => ({
        roleId: staffRole.id,
        permissionId: permission.id,
      })),
    });
  }

  return adminRole;
}

async function seedAdministrator(adminRoleId: string, config: AdminBootstrapConfig) {
  const { email, name, password } = config;
  const prisma = getPrisma();
  const existing = await prisma.user.findUnique({
    where: { email },
    select: { id: true, role: { select: { isAdmin: true } } },
  });
  if (existing) {
    console.log(
      existing.role?.isAdmin
        ? `Administrator ${email} already exists; credentials and account status were left unchanged.`
        : `Account ${email} already exists; no administrator was created or elevated.`,
    );
    return;
  }

  const passwordHash = await hashPassword(password);
  await prisma.$transaction(async (transaction) => {
    const user = await transaction.user.create({
      data: { name, email, roleId: adminRoleId, active: true },
      select: { id: true },
    });
    await transaction.account.create({
      data: {
        userId: user.id,
        providerId: "credential",
        accountId: user.id,
        password: passwordHash,
      },
    });
  });
  console.log(`Bootstrap administrator created: ${email}. The initial password was not logged.`);
}

async function main() {
  const adminConfig = readAdminBootstrapConfig();
  const adminRole = await seedPermissions();
  await seedAdministrator(adminRole.id, adminConfig);
  console.log(
    `Identity bootstrap ready: ${PERMISSIONS.length} permissions, Administrator and Staff roles.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error("Identity bootstrap failed.", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDatabaseConnections();
  });
