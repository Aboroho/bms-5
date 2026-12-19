import { ApplicationError, toApiErrorResponse } from "@/shared/application/application-error";
import { getRequestActor } from "@/modules/identity-access/infrastructure/request-actor";
import { verifyCourierPaymentCommand } from "@/modules/courier-payments/application/verify-courier-payment";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ paymentId: string }> }) {
  try {
    const actor = await getRequestActor();
    const { paymentId } = await context.params;
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      throw new ApplicationError("VALIDATION_ERROR", "The request body must contain valid JSON.");
    }
    const payment = await verifyCourierPaymentCommand(actor, paymentId, body);
    return Response.json({ data: payment });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
