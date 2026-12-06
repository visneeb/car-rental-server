/** An error that is safe to show to the client: it carries an HTTP status and a stable code. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }

  static badRequest(message: string, details?: unknown, code = "BAD_REQUEST") {
    return new ApiError(400, code, message, details);
  }

  /** Same shape as request validation, for rules only a service can check. */
  static invalidField(
    location: "params" | "query" | "body",
    path: string,
    message: string,
  ) {
    return new ApiError(400, "VALIDATION_ERROR", message, [
      { location, path, message },
    ]);
  }

  static unauthorized(
    message = "Authentication required",
    code = "UNAUTHORIZED",
  ) {
    return new ApiError(401, code, message);
  }

  static forbidden(
    message = "You do not have permission to perform this action",
    code = "FORBIDDEN",
  ) {
    return new ApiError(403, code, message);
  }

  static notFound(message = "Resource not found", code = "NOT_FOUND") {
    return new ApiError(404, code, message);
  }

  static conflict(message: string, code = "CONFLICT") {
    return new ApiError(409, code, message);
  }
}

function isConstraintError(
  sqlState: string,
  err: unknown,
  constraint?: string,
) {
  if (typeof err !== "object" || err === null) return false;
  const e = err as { sqlState?: unknown; constraint?: unknown };
  return (
    e.sqlState === sqlState &&
    (constraint === undefined || e.constraint === constraint)
  );
}

/** True when a database write failed on a unique constraint (Postgres SQLSTATE 23505). */
export const isUniqueViolation = (err: unknown, constraint?: string) =>
  isConstraintError("23505", err, constraint);

/** True when a database write failed on an exclusion constraint (Postgres SQLSTATE 23P01). */
export const isExclusionViolation = (err: unknown, constraint?: string) =>
  isConstraintError("23P01", err, constraint);
