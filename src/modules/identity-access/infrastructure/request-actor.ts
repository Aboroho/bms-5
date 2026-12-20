import { headers } from "next/headers";
import { ApplicationError } from "@/shared/application/application-error";
import { getPrisma } from "@/shared/infrastructure/database";
import {
  assertAuthorized,
  type ActorAccess,
} from "@/modules/identity-access/domain/policies/authorization.policy";
import { getAuth } from "@/modules/identity-access/infrastructure/auth";
import {
  isPermissionKey,
  type PermissionKey,
} from "@/modules/identity-access/domain/policies/permission-catalog.policy";

export interface RequestActor extends ActorAccess {
  userId: string;
  name: string;
  email: string;
  primaryStoreId: string | null;
  roleName: string | null;
}

export async function getRequestActor(): Promise<RequestActor> {
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session) {
    throw new ApplicationError("UNAUTHENTICATED", "Sign in to continue.");
  }

  const prisma = getPrisma();
  const [user, activeStores] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        id: true,
        name: true,
        email: true,
        active: true,
        primaryStoreId: true,
        role: {
          select: {
            name: true,
            isAdmin: true,
            permissions: {
              select: { permission: { select: { key: true } } },
            },
          },
        },
        stores: {
          where: { store: { active: true } },
          select: { storeId: true },
        },
      },
    }),
    prisma.store.findMany({ where: { active: true }, select: { id: true } }),
  ]);

  if (!user || !user.active) {
    throw new ApplicationError(
      "UNAUTHENTICATED",
      "This account is inactive or no longer available.",
    );
  }

  const permissions = new Set<PermissionKey>();
  for (const assignment of user.role?.permissions ?? []) {
    const permission = assignment.permission.key;
    if (isPermissionKey(permission)) permissions.add(permission);
  }

  return {
    userId: user.id,
    name: user.name,
    email: user.email,
    primaryStoreId: user.primaryStoreId,
    roleName: user.role?.name ?? null,
    isAdministrator: user.role?.isAdmin ?? false,
    permissions,
    accessibleStoreIds: new Set(user.stores.map((store) => store.storeId)),
    activeStoreIds: new Set(activeStores.map((store) => store.id)),
  };
}

export async function requireActor(
  requiredPermissions: readonly PermissionKey[] = [],
  storeIds: readonly string[] = [],
): Promise<RequestActor> {
  const actor = await getRequestActor();
  try {
    assertAuthorized(actor, requiredPermissions, storeIds);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "You are not allowed to perform this action.";
    throw new ApplicationError(
      "FORBIDDEN",
      message.startsWith("FORBIDDEN_STORE:")
        ? "You do not have access to the requested store."
        : "You do not have permission to perform this action.",
    );
  }
  return actor;
}

export function getActorStoreScope(actor: RequestActor): string[] {
  return actor.isAdministrator ? [...actor.activeStoreIds] : [...actor.accessibleStoreIds];
}
