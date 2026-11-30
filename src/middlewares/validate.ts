import type { RequestHandler } from "express";
import type { ZodType } from "zod";
import { ApiError } from "../utils/api-error";

interface RequestSchemas {
  params?: ZodType;
  query?: ZodType;
  body?: ZodType;
}

export const validate =
  (schemas: RequestSchemas): RequestHandler =>
  (req, _res, next) => {
    const details: { location: string; path: string; message: string }[] = [];

    for (const location of ["params", "query", "body"] as const) {
      const schema = schemas[location];
      if (!schema) continue;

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
      // Express 5 defines req.query as a getter, so a plain assignment would be ignored.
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
