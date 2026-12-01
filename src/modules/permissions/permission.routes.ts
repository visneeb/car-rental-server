import { Router } from "express";
import { authorize } from "../../middlewares/authorize";
import { validate } from "../../middlewares/validate";
import * as permissionController from "./permission.controller";
import {
  roleParamsSchema,
  setRolePermissionsSchema,
} from "./permission.validation";

export const permissionRoutes = Router();

// authorize() with no permissions: SUPER_ADMIN only.
permissionRoutes.use(authorize());

permissionRoutes.get("/", permissionController.listPermissions);
permissionRoutes.get("/roles", permissionController.listRoles);
permissionRoutes.put(
  "/roles/:roleName",
  validate({ params: roleParamsSchema, body: setRolePermissionsSchema }),
  permissionController.setRolePermissions,
);
