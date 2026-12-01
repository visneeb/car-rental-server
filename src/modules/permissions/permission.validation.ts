import { z } from "zod";
import { PERMISSION_KEYS } from "./permission.types";

export const roleParamsSchema = z.strictObject({
  roleName: z.string().trim().min(1).max(50),
});

export const setRolePermissionsSchema = z.strictObject({
  permissions: z.array(z.enum(PERMISSION_KEYS)),
});

export type SetRolePermissionsInput = z.infer<typeof setRolePermissionsSchema>;
