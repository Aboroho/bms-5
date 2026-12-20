import { toApiErrorResponse } from "@/shared/application/application-error";
import { getRequestActor, getActorStoreScope } from "@/modules/identity-access/infrastructure/request-actor";
import { getPrisma } from "@/shared/infrastructure/database";
import { createStoreCommand } from "@/modules/workspace/application/business-workflows";

export const runtime = "nodejs";

export async function GET() {
  try {
    const actor = await getRequestActor();
    const storeIds = getActorStoreScope(actor);
    const stores = storeIds.length
      ? await getPrisma().store.findMany({ where: { id: { in: storeIds }, active: true }, orderBy: { name: "asc" }, select: { id: true, code: true, name: true, type: true } })
      : [];
    return Response.json({ data: stores });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const actor = await getRequestActor();
    let body: unknown;
    try { body = await request.json(); }
    catch { return Response.json({ error: { code: "VALIDATION_ERROR", message: "The request body must contain valid JSON." } }, { status: 400 }); }
    const store = await createStoreCommand(actor, body);
    return Response.json({ data: store }, { status: 201 });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
