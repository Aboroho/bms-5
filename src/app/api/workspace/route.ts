import { toApiErrorResponse } from "@/shared/application/application-error";
import { getRequestActor } from "@/modules/identity-access/infrastructure/request-actor";
import { getWorkspaceData } from "@/modules/workspace/application/workspace.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const actor = await getRequestActor();
    const storeId = new URL(request.url).searchParams.get("storeId");
    const data = await getWorkspaceData(actor, storeId);
    return Response.json({ data }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
