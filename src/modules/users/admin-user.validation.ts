import { z } from "zod";
import { paginationSchema } from "../../utils/schemas";
import { ROLES } from "../auth/auth.types";

const status = z.enum(["ACTIVE", "INACTIVE", "SUSPENDED"]);

export const adminUserQuerySchema = paginationSchema
  .extend({
    status: status.optional(),
    role: z.enum(ROLES).optional(),
    // Name or email, partial match.
    q: z.string().trim().min(2).max(100).optional(),
  })
  .strict();

export const userStatusSchema = z.strictObject({ status });

export const userAdminSchema = z.strictObject({ isAdmin: z.boolean() });

export type AdminUserQuery = z.infer<typeof adminUserQuerySchema>;
export type UserStatusInput = z.infer<typeof userStatusSchema>;
export type UserAdminInput = z.infer<typeof userAdminSchema>;
