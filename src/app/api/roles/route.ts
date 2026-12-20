import { ApplicationError, toApiErrorResponse } from "@/shared/application/application-error";
import { createRole, listRoles } from "@/modules/identity-access/application/manage-roles";
import { getRequestActor } from "@/modules/identity-access/infrastructure/request-actor";

export const runtime = "nodejs";

async function readBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new ApplicationError("VALIDATION_ERROR", "The request body must contain valid JSON.");
  }
}

export async function GET() {
  try {
    const actor = await getRequestActor();
    return Response.json(await listRoles(actor));
  } catch (error) {
    return toApiErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await getRequestActor();
    const role = await createRole(actor, await readBody(request));
    return Response.json({ data: role }, { status: 201 });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
