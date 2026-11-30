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

/** True when a database write failed on a unique constraint (Postgres SQLSTATE 23505). */
export function isUniqueViolation(err: unknown, constraint?: string): boolean {
  if (typeof err !== "object" || err === null) return false;
  const e = err as { sqlState?: unknown; constraint?: unknown };
  return (
    e.sqlState === "23505" &&
    (constraint === undefined || e.constraint === constraint)
  );
}
