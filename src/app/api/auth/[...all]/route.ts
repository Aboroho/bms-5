import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/modules/identity-access/infrastructure/auth";
import { toApiErrorResponse } from "@/shared/application/application-error";

export const runtime = "nodejs";

async function handle(method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE", request: Request) {
  try {
    return await toNextJsHandler(getAuth())[method](request);
  } catch (error) {
    return toApiErrorResponse(error);
  }
}

export const GET = (request: Request) => handle("GET", request);
export const POST = (request: Request) => handle("POST", request);
export const PATCH = (request: Request) => handle("PATCH", request);
export const PUT = (request: Request) => handle("PUT", request);
export const DELETE = (request: Request) => handle("DELETE", request);
