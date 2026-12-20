import { Prisma } from "@prisma/client";
import { hashPassword } from "better-auth/crypto";
import { z } from "zod";
import { ApplicationError } from "@/shared/application/application-error";
import { getPrisma } from "@/shared/infrastructure/database";
import type { RequestActor } from "@/modules/identity-access/infrastructure/request-actor";

const storeIdList = z
  .array(z.string().trim().min(1).max(128))
  .max(100)
  .refine(
    (storeIds) => new Set(storeIds).size === storeIds.length,
    "Store assignments must not contain duplicates.",
  );

const nameSchema = z.string().trim().min(1).max(120);
const roleIdSchema = z.string().trim().min(1).max(128);
const primaryStoreSchema = z.string().trim().min(1).max(128).nullable();
const passwordSchema = z
  .string()
  .min(12, "Use an initial password with at least 12 characters.")
  .max(128, "Password must be 128 characters or fewer.")
  .refine(
    (password) => password.trim().length > 0,
    "Password must contain a non-whitespace character.",
  );

const createUserSchema = z
  .object({
    name: nameSchema,
    email: z
      .string()
      .trim()
      .email()
      .max(254)
      .transform((email) => email.toLowerCase()),
    password: passwordSchema,
    roleId: roleIdSchema,
    storeIds: storeIdList.default([]),
    primaryStoreId: primaryStoreSchema.optional(),
  })
  .strict();

const updateUserSchema = z
  .object({
    name: nameSchema.optional(),
    roleId: roleIdSchema.optional(),
    storeIds: storeIdList.optional(),
    primaryStoreId: primaryStoreSchema.optional(),
    active: z.boolean().optional(),
  })
  .strict()
  .refine((input) => Object.keys(input).length > 0, "Provide at least one user field to update.");

function assertCanManageUsers(actor: RequestActor) {
  if (!actor.isAdministrator && !actor.permissions.has("users.manage")) {
    throw new ApplicationError("FORBIDDEN", "You do not have permission to manage users.");
  }
}

function assertCanManageAssignedStores(actor: RequestActor, storeIds: readonly string[]) {
  const distinctIds = [...new Set(storeIds)];
  if (distinctIds.some((id) => !actor.activeStoreIds.has(id))) {
    throw new ApplicationError(
      "FORBIDDEN",
      "One or more selected stores are inactive or unavailable.",
    );
  }
  if (!actor.isAdministrator && distinctIds.some((id) => !actor.accessibleStoreIds.has(id))) {
    throw new ApplicationError(
      "FORBIDDEN",
      "You cannot assign users to a store outside your access scope.",
    );
  }
}

function assertPrimaryStore(primaryStoreId: string | null, storeIds: readonly string[]) {
  if (primaryStoreId && !storeIds.includes(primaryStoreId)) {
    throw new ApplicationError(
      "VALIDATION_ERROR",
      "The primary store must also be included in the user's store access.",
    );
  }
}

function assertCanAssignRole(actor: RequestActor, role: { isAdmin: boolean }) {
  if (role.isAdmin && !actor.isAdministrator) {
    throw new ApplicationError(
      "FORBIDDEN",
      "Only an administrator can assign the administrator role.",
    );
  }
}

function assertRoleStoreScope(role: { isAdmin: boolean }, storeIds: readonly string[]) {
  if (!role.isAdmin && storeIds.length === 0) {
    throw new ApplicationError(
      "VALIDATION_ERROR",
      "Assign at least one active store to every non-administrator account.",
    );
  }
}

function mapUserConflict(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    throw new ApplicationError("CONFLICT", "An account with this email address already exists.");
  }
  throw error;
}

function actorStoreFilter(actor: RequestActor) {
  return actor.isAdministrator ? undefined : { storeId: { in: [...actor.accessibleStoreIds] } };
}

export async function listManagedUsers(actor: RequestActor) {
  assertCanManageUsers(actor);
  const prisma = getPrisma();
  const storeFilter = actorStoreFilter(actor);
  const [users, roles, stores] = await Promise.all([
    prisma.user.findMany({
      ...(storeFilter ? { where: { stores: { some: storeFilter } } } : {}),
      orderBy: [{ active: "desc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        email: true,
        active: true,
        roleId: true,
        primaryStoreId: true,
        createdAt: true,
        role: { select: { id: true, name: true, isAdmin: true } },
        stores: {
          where: { store: { active: true } },
          orderBy: { storeId: "asc" },
          select: {
            storeId: true,
            store: { select: { id: true, name: true, code: true, type: true } },
          },
        },
      },
    }),
    prisma.role.findMany({
      orderBy: [{ isAdmin: "desc" }, { name: "asc" }],
      select: { id: true, name: true, isAdmin: true },
    }),
    prisma.store.findMany({
      where: {
        active: true,
        ...(actor.isAdministrator ? {} : { id: { in: [...actor.accessibleStoreIds] } }),
      },
      orderBy: { name: "asc" },
      select: { id: true, name: true, code: true, type: true },
    }),
  ]);

  return {
    data: users.map((user) => ({
      id: user.id,
      name: user.name,
      email: user.email,
      active: user.active,
      roleId: user.roleId,
      role: user.role
        ? { id: user.role.id, name: user.role.name, isAdministrator: user.role.isAdmin }
        : null,
      primaryStoreId: user.primaryStoreId,
      stores: user.stores.map(({ store }) => store),
      createdAt: user.createdAt.toISOString(),
    })),
    roles: roles.map((role) => ({ id: role.id, name: role.name, isAdministrator: role.isAdmin })),
    stores,
  };
}

function activitySnapshot(input: {
  name: string;
  email: string;
  roleId: string | null;
  primaryStoreId: string | null;
  active: boolean;
  storeIds: readonly string[];
}): Prisma.InputJsonValue {
  return {
    name: input.name,
    email: input.email,
    roleId: input.roleId,
    primaryStoreId: input.primaryStoreId,
    active: input.active,
    storeIds: [...input.storeIds],
  };
}

export async function createManagedUser(actor: RequestActor, rawInput: unknown) {
  assertCanManageUsers(actor);
  const input = createUserSchema.parse(rawInput);
  const primaryStoreId = input.primaryStoreId ?? input.storeIds[0] ?? null;
  assertCanManageAssignedStores(actor, input.storeIds);
  assertPrimaryStore(primaryStoreId, input.storeIds);

  const prisma = getPrisma();
  const role = await prisma.role.findUnique({
    where: { id: input.roleId },
    select: { id: true, isAdmin: true },
  });
  if (!role) throw new ApplicationError("VALIDATION_ERROR", "Select an existing role.");
  assertCanAssignRole(actor, role);
  assertRoleStoreScope(role, input.storeIds);

  const passwordHash = await hashPassword(input.password);
  try {
    return await prisma.$transaction(async (transaction) => {
      const user = await transaction.user.create({
        data: {
          name: input.name,
          email: input.email,
          active: true,
          roleId: role.id,
          primaryStoreId,
        },
        select: {
          id: true,
          name: true,
          email: true,
          active: true,
          roleId: true,
          primaryStoreId: true,
          createdAt: true,
        },
      });
      if (input.storeIds.length > 0) {
        await transaction.userStore.createMany({
          data: input.storeIds.map((storeId) => ({ userId: user.id, storeId })),
        });
      }
      await transaction.account.create({
        data: {
          userId: user.id,
          providerId: "credential",
          accountId: user.id,
          password: passwordHash,
        },
      });
      await transaction.activityLog.create({
        data: {
          userId: actor.userId,
          actorName: actor.name,
          action: "USER_CREATED",
          entityType: "USER",
          entityId: user.id,
          after: activitySnapshot({
            name: user.name,
            email: user.email,
            roleId: user.roleId,
            primaryStoreId: user.primaryStoreId,
            active: user.active,
            storeIds: input.storeIds,
          }),
        },
      });
      return {
        ...user,
        role: { id: role.id, isAdministrator: role.isAdmin },
        stores: input.storeIds,
      };
    });
  } catch (error) {
    return mapUserConflict(error);
  }
}

export async function updateManagedUser(actor: RequestActor, userId: string, rawInput: unknown) {
  assertCanManageUsers(actor);
  const input = updateUserSchema.parse(rawInput);
  const prisma = getPrisma();
  const existing = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      active: true,
      roleId: true,
      primaryStoreId: true,
      role: { select: { isAdmin: true } },
      stores: { select: { storeId: true } },
    },
  });
  if (!existing) throw new ApplicationError("NOT_FOUND", "User not found.");
  const existingStoreIds = existing.stores.map((store) => store.storeId);
  if (
    !actor.isAdministrator &&
    (existing.role?.isAdmin ||
      !existingStoreIds.some((storeId) => actor.accessibleStoreIds.has(storeId)))
  ) {
    throw new ApplicationError("FORBIDDEN", "You cannot manage this user account.");
  }

  const storeIds = input.storeIds ?? existingStoreIds;
  const primaryStoreId =
    input.primaryStoreId !== undefined
      ? input.primaryStoreId
      : existing.primaryStoreId && storeIds.includes(existing.primaryStoreId)
        ? existing.primaryStoreId
        : (storeIds[0] ?? null);
  const roleId = input.roleId ?? existing.roleId;
  if (!roleId)
    throw new ApplicationError(
      "PRECONDITION_FAILED",
      "Assign a role to this user before saving changes.",
    );
  assertCanManageAssignedStores(actor, storeIds);
  assertPrimaryStore(primaryStoreId, storeIds);

  const role = await prisma.role.findUnique({
    where: { id: roleId },
    select: { id: true, isAdmin: true },
  });
  if (!role) throw new ApplicationError("VALIDATION_ERROR", "Select an existing role.");
  assertCanAssignRole(actor, role);
  assertRoleStoreScope(role, storeIds);

  const nextActive = input.active ?? existing.active;
  const removesAdminAccess =
    existing.active && existing.role?.isAdmin && (!nextActive || !role.isAdmin);
  try {
    return await prisma.$transaction(async (transaction) => {
      if (removesAdminAccess) {
        await transaction.$executeRaw(
          Prisma.sql`SELECT pg_advisory_xact_lock(hashtextextended('identity:active-administrators', 0))`,
        );
        const activeAdministrators = await transaction.user.count({
          where: { active: true, role: { isAdmin: true } },
        });
        if (activeAdministrators <= 1) {
          throw new ApplicationError(
            "CONFLICT",
            "The last active administrator cannot be deactivated or demoted.",
          );
        }
      }

      const user = await transaction.user.update({
        where: { id: userId },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          roleId: role.id,
          primaryStoreId,
          active: nextActive,
        },
        select: {
          id: true,
          name: true,
          email: true,
          active: true,
          roleId: true,
          primaryStoreId: true,
          createdAt: true,
        },
      });
      if (input.storeIds !== undefined) {
        await transaction.userStore.deleteMany({ where: { userId } });
        if (storeIds.length > 0) {
          await transaction.userStore.createMany({
            data: storeIds.map((storeId) => ({ userId, storeId })),
          });
        }
      }
      if (existing.active && !nextActive) {
        await transaction.session.deleteMany({ where: { userId } });
      }

      await transaction.activityLog.create({
        data: {
          userId: actor.userId,
          actorName: actor.name,
          action: "USER_UPDATED",
          entityType: "USER",
          entityId: user.id,
          before: activitySnapshot({
            name: existing.name,
            email: existing.email,
            roleId: existing.roleId,
            primaryStoreId: existing.primaryStoreId,
            active: existing.active,
            storeIds: existingStoreIds,
          }),
          after: activitySnapshot({
            name: user.name,
            email: user.email,
            roleId: user.roleId,
            primaryStoreId: user.primaryStoreId,
            active: user.active,
            storeIds,
          }),
        },
      });
      return { ...user, role: { id: role.id, isAdministrator: role.isAdmin }, stores: storeIds };
    });
  } catch (error) {
    return mapUserConflict(error);
  }
}
