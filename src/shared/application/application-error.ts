export type ApplicationErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "VALIDATION_ERROR"
  | "PRECONDITION_FAILED"
  | "SERVICE_UNAVAILABLE"
  | "INTERNAL_ERROR";

const httpStatus: Record<ApplicationErrorCode, number> = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  VALIDATION_ERROR: 400,
  PRECONDITION_FAILED: 422,
  SERVICE_UNAVAILABLE: 503,
  INTERNAL_ERROR: 500,
};

export class ApplicationError extends Error {
  readonly status: number;

  constructor(
    readonly code: ApplicationErrorCode,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApplicationError";
    this.status = httpStatus[code];
  }
}

export function toApiErrorResponse(error: unknown): Response {
  if (error instanceof ApplicationError) {
    return Response.json(
      {
        error: {
          code: error.code,
          message: error.message,
          ...(error.details ? { details: error.details } : {}),
        },
      },
      { status: error.status },
    );
  }

  if (error instanceof Error && error.message.startsWith("FORBIDDEN")) {
    return Response.json(
      {
        error: { code: "FORBIDDEN", message: "You do not have permission to perform this action." },
      },
      { status: 403 },
    );
  }

  if (error instanceof RangeError) {
    return Response.json(
      { error: { code: "PRECONDITION_FAILED", message: error.message } },
      { status: 422 },
    );
  }

  if (error instanceof Error && error.name === "ZodError" && "issues" in error) {
    const issues = (error as Error & { issues: { path: PropertyKey[]; message: string }[] }).issues;
    return Response.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "The request did not pass validation.",
          details: issues.map((issue) => ({
            path: issue.path.map(String),
            message: issue.message,
          })),
        },
      },
      { status: 400 },
    );
  }

  const requestId = crypto.randomUUID();
  console.error(`[api:${requestId}] Unhandled request failure.`, error);
  return Response.json(
    {
      error: { code: "INTERNAL_ERROR", message: "The request could not be completed.", requestId },
    },
    { status: 500 },
  );
}
