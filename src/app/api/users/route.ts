import { ApplicationError, toApiErrorResponse } from "@/shared/application/application-error";
import {
  createManagedUser,
  listManagedUsers,
} from "@/modules/identity-access/application/manage-users";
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
    return Response.json(await listManagedUsers(actor));
  } catch (error) {
    return toApiErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await getRequestActor();
    const user = await createManagedUser(actor, await readBody(request));
    return Response.json({ data: user }, { status: 201 });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
