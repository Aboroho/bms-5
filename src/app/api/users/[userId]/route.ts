import { ApplicationError, toApiErrorResponse } from "@/shared/application/application-error";
import { updateManagedUser } from "@/modules/identity-access/application/manage-users";
import { getRequestActor } from "@/modules/identity-access/infrastructure/request-actor";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ userId: string }> };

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
    const { userId } = await context.params;
    const user = await updateManagedUser(actor, userId, await readBody(request));
    return Response.json({ data: user });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
