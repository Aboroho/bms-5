import { ApplicationError, toApiErrorResponse } from "@/shared/application/application-error";
import { deleteRole, updateRole } from "@/modules/identity-access/application/manage-roles";
import { getRequestActor } from "@/modules/identity-access/infrastructure/request-actor";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ roleId: string }> };

async function readBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new ApplicationError("VALIDATION_ERROR", "The request body must contain valid JSON.");
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const actor = await getRequestActor();
    const { roleId } = await context.params;
    const role = await updateRole(actor, roleId, await readBody(request));
    return Response.json({ data: role });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const actor = await getRequestActor();
    const { roleId } = await context.params;
    return Response.json({ data: await deleteRole(actor, roleId) });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
