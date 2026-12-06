import { Router } from "express";
import { authorize } from "../../middlewares/authorize";
import { validate } from "../../middlewares/validate";
import * as roleController from "./role.controller";
import { roleParamsSchema, setRolePermissionsSchema } from "./role.validation";

// Mounted at /admin. authorize() with no permissions: SUPER_ADMIN only.
export const roleRoutes = Router();

roleRoutes.get("/permissions", authorize(), roleController.listPermissions);
roleRoutes.get("/roles", authorize(), roleController.listRoles);
roleRoutes.put(
  "/roles/:name/permissions",
  authorize(),
  validate({ params: roleParamsSchema, body: setRolePermissionsSchema }),
  roleController.setRolePermissions,
);
