import { Prisma } from "@prisma/client";
import { z } from "zod";
import { ApplicationError } from "@/shared/application/application-error";
import { getPrisma } from "@/shared/infrastructure/database";
import type { RequestActor } from "@/modules/identity-access/infrastructure/request-actor";
import {
  ADMIN_ONLY_PERMISSIONS,
  PERMISSIONS,
  validateRolePermissionAssignment,
  type PermissionKey,
} from "@/modules/identity-access/domain/policies/permission-catalog.policy";

const permissionList = z
  .array(z.enum(PERMISSIONS))
  .max(PERMISSIONS.length)
  .refine(
    (permissions) => new Set(permissions).size === permissions.length,
    "Permissions must not contain duplicates.",
  );

const createRoleSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    description: z.string().trim().max(500).nullable().optional(),
    permissions: permissionList.default([]),
  })
  .strict();

const updateRoleSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    description: z.string().trim().max(500).nullable().optional(),
    permissions: permissionList.optional(),
  })
  .strict()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one role field to update.");

function assertCanViewAccess(actor: RequestActor) {
  if (
    !actor.isAdministrator &&
    !actor.permissions.has("roles.manage") &&
    !actor.permissions.has("users.manage")
  ) {
    throw new ApplicationError("FORBIDDEN", "You do not have permission to view roles.");
  }
}

function assertCanManageRoles(actor: RequestActor) {
  if (!actor.isAdministrator && !actor.permissions.has("roles.manage")) {
    throw new ApplicationError("FORBIDDEN", "You do not have permission to manage roles.");
  }
}

function assertRegularRolePermissions(permissions: readonly PermissionKey[]) {
  try {
    validateRolePermissionAssignment(false, permissions);
  } catch (error) {
    throw new ApplicationError(
      "VALIDATION_ERROR",
      error instanceof Error
        ? error.message
        : "Administrator-only permissions cannot be assigned to this role.",
    );
  }
}

async function getPermissionRows(permissions: readonly PermissionKey[]) {
  if (permissions.length === 0) return [];
  const rows = await getPrisma().permission.findMany({ where: { key: { in: [...permissions] } } });
  if (rows.length !== permissions.length) {
    throw new ApplicationError(
      "SERVICE_UNAVAILABLE",
      "The permission catalog is not initialized. Run the database bootstrap command.",
    );
  }
  return rows;
}

function mapUniqueConstraint(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    throw new ApplicationError("CONFLICT", "A role with that name already exists.");
  }
  throw error;
}

function permissionCatalog() {
  return PERMISSIONS.map((key) => {
    const [category, action = "manage"] = key.split(".");
    return {
      key,
      category: category!.replaceAll("_", " "),
      label: action.replaceAll("_", " "),
      adminOnly: ADMIN_ONLY_PERMISSIONS.has(key),
    };
  });
}

export async function listRoles(actor: RequestActor) {
  assertCanViewAccess(actor);
  const roles = await getPrisma().role.findMany({
    orderBy: [{ isAdmin: "desc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      description: true,
      isAdmin: true,
      protected: true,
      createdAt: true,
      permissions: { select: { permission: { select: { key: true } } } },
      _count: { select: { users: true } },
    },
  });
  return {
    data: roles.map((role) => ({
      id: role.id,
      name: role.name,
      description: role.description,
      isAdministrator: role.isAdmin,
      protected: role.protected,
      userCount: role._count.users,
      permissions: role.permissions.map(({ permission }) => permission.key),
      createdAt: role.createdAt.toISOString(),
    })),
    catalog: permissionCatalog(),
  };
}

export async function createRole(actor: RequestActor, rawInput: unknown) {
  assertCanManageRoles(actor);
  const input = createRoleSchema.parse(rawInput);
  assertRegularRolePermissions(input.permissions);
  const permissionRows = await getPermissionRows(input.permissions);
  const prisma = getPrisma();

  try {
    return await prisma.$transaction(async (transaction) => {
      const role = await transaction.role.create({
        data: {
          name: input.name,
          description: input.description || null,
          isAdmin: false,
          protected: false,
        },
      });
      if (permissionRows.length > 0) {
        await transaction.rolePermission.createMany({
          data: permissionRows.map((permission) => ({
            roleId: role.id,
            permissionId: permission.id,
          })),
        });
      }
      await transaction.activityLog.create({
        data: {
          userId: actor.userId,
          actorName: actor.name,
          action: "ROLE_CREATED",
          entityType: "ROLE",
          entityId: role.id,
          after: {
            name: role.name,
            description: role.description,
            permissions: input.permissions,
          } as Prisma.InputJsonValue,
        },
      });
      return {
        id: role.id,
        name: role.name,
        description: role.description,
        isAdministrator: false,
        protected: false,
        userCount: 0,
        permissions: input.permissions,
        createdAt: role.createdAt.toISOString(),
      };
    });
  } catch (error) {
    return mapUniqueConstraint(error);
  }
}

export async function updateRole(actor: RequestActor, roleId: string, rawInput: unknown) {
  assertCanManageRoles(actor);
  const input = updateRoleSchema.parse(rawInput);
  const prisma = getPrisma();
  const existing = await prisma.role.findUnique({
    where: { id: roleId },
    select: {
      id: true,
      name: true,
      description: true,
      isAdmin: true,
      protected: true,
      permissions: { select: { permission: { select: { key: true } } } },
    },
  });
  if (!existing) throw new ApplicationError("NOT_FOUND", "Role not found.");
  if (existing.isAdmin || existing.protected) {
    throw new ApplicationError(
      "PRECONDITION_FAILED",
      "The protected administrator role cannot be changed.",
    );
  }

  if (input.permissions) assertRegularRolePermissions(input.permissions);
  const permissionRows = input.permissions ? await getPermissionRows(input.permissions) : null;
  const beforePermissions = existing.permissions.map(({ permission }) => permission.key);

  try {
    return await prisma.$transaction(async (transaction) => {
      const role = await transaction.role.update({
        where: { id: roleId },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.description !== undefined ? { description: input.description || null } : {}),
        },
      });
      if (permissionRows) {
        await transaction.rolePermission.deleteMany({ where: { roleId } });
        if (permissionRows.length > 0) {
          await transaction.rolePermission.createMany({
            data: permissionRows.map((permission) => ({ roleId, permissionId: permission.id })),
          });
        }
      }
      const nextPermissions = input.permissions ?? beforePermissions;
      await transaction.activityLog.create({
        data: {
          userId: actor.userId,
          actorName: actor.name,
          action: "ROLE_UPDATED",
          entityType: "ROLE",
          entityId: role.id,
          before: {
            name: existing.name,
            description: existing.description,
            permissions: beforePermissions,
          } as Prisma.InputJsonValue,
          after: {
            name: role.name,
            description: role.description,
            permissions: nextPermissions,
          } as Prisma.InputJsonValue,
        },
      });
      return {
        id: role.id,
        name: role.name,
        description: role.description,
        isAdministrator: false,
        protected: false,
        permissions: nextPermissions,
        createdAt: role.createdAt.toISOString(),
      };
    });
  } catch (error) {
    return mapUniqueConstraint(error);
  }
}

export async function deleteRole(actor: RequestActor, roleId: string) {
  assertCanManageRoles(actor);
  const prisma = getPrisma();
  const existing = await prisma.role.findUnique({
    where: { id: roleId },
    select: {
      id: true,
      name: true,
      description: true,
      isAdmin: true,
      protected: true,
      permissions: { select: { permission: { select: { key: true } } } },
      _count: { select: { users: true } },
    },
  });
  if (!existing) throw new ApplicationError("NOT_FOUND", "Role not found.");
  if (existing.isAdmin || existing.protected) {
    throw new ApplicationError(
      "PRECONDITION_FAILED",
      "The protected administrator role cannot be deleted.",
    );
  }
  if (existing._count.users > 0) {
    throw new ApplicationError(
      "CONFLICT",
      "Reassign or deactivate every user with this role before deleting it.",
    );
  }

  await prisma.$transaction(async (transaction) => {
    await transaction.role.delete({ where: { id: roleId } });
    await transaction.activityLog.create({
      data: {
        userId: actor.userId,
        actorName: actor.name,
        action: "ROLE_DELETED",
        entityType: "ROLE",
        entityId: roleId,
        before: {
          name: existing.name,
          description: existing.description,
          permissions: existing.permissions.map(({ permission }) => permission.key),
        } as Prisma.InputJsonValue,
      },
    });
  });
  return { id: roleId, deleted: true };
}
