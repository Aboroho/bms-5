import { toApiErrorResponse } from "@/shared/application/application-error";
import { getRequestActor } from "@/modules/identity-access/infrastructure/request-actor";
import { executeWorkspaceAction } from "@/modules/workspace/application/business-workflows";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const actor = await getRequestActor();
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json({ error: { code: "VALIDATION_ERROR", message: "The request body must contain valid JSON." } }, { status: 400 });
    }
    const result = await executeWorkspaceAction(actor, body);
    return Response.json({ data: result }, { status: 200 });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
