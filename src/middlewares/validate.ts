import type { RequestHandler } from "express";
import type { ZodType } from "zod";
import { ApiError } from "../utils/api-error";

interface RequestSchemas {
  params?: ZodType;
  query?: ZodType;
  body?: ZodType;
}

// PostgreSQL text cannot hold NUL, so it would surface as a 500. A loop, so deep JSON can't overflow the stack.
function nulPaths(input: unknown) {
  const found: string[] = [];
  const pending: [unknown, string][] = [[input, ""]];
  for (let next = pending.pop(); next; next = pending.pop()) {
    const [value, path] = next;
    if (typeof value === "string") {
      if (value.includes("\u0000")) found.push(path);
    } else if (value && typeof value === "object")
      for (const [key, child] of Object.entries(value))
        pending.push([child, path ? `${path}.${key}` : key]);
  }
  return found;
}

export const validate =
  (schemas: RequestSchemas): RequestHandler =>
  (req, _res, next) => {
    const details: { location: string; path: string; message: string }[] = [];

    for (const location of ["params", "query", "body"] as const) {
      const schema = schemas[location];
      if (!schema) continue;

      const nul = nulPaths(req[location]);
      if (nul.length > 0) {
        for (const path of nul)
          details.push({
            location,
            path,
            message: "Remove the null character",
          });
        continue;
      }

      const result = schema.safeParse(req[location] ?? {});
      if (!result.success) {
        for (const issue of result.error.issues) {
          details.push({
            location,
            path: issue.path.join("."),
            message: issue.message,
          });
        }
        continue;
      }

      Object.defineProperty(req, location, {
        value: result.data,
        writable: true,
        configurable: true,
        enumerable: true,
      });
    }

    if (details.length > 0) {
      next(
        ApiError.badRequest(
          "Request validation failed",
          details,
          "VALIDATION_ERROR",
        ),
      );
      return;
    }
    next();
  };
