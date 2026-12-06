import { Router } from "express";
import { authorize } from "../../middlewares/authorize";
import { validate } from "../../middlewares/validate";
import { idParamsSchema } from "../../utils/schemas";
import { PERMISSIONS } from "../roles/role.types";
import * as adminUserController from "./admin-user.controller";
import {
  adminUserQuerySchema,
  userAdminSchema,
  userStatusSchema,
} from "./admin-user.validation";

// Mounted at /admin/users; every route needs users.manage.
export const adminUserRoutes = Router();

adminUserRoutes.use(authorize(PERMISSIONS.USERS_MANAGE));

adminUserRoutes.get(
  "/",
  validate({ query: adminUserQuerySchema }),
  adminUserController.listUsers,
);
adminUserRoutes.get(
  "/:id",
  validate({ params: idParamsSchema }),
  adminUserController.getUser,
);
adminUserRoutes.patch(
  "/:id/status",
  validate({ params: idParamsSchema, body: userStatusSchema }),
  adminUserController.setStatus,
);
// authorize() with no permissions: only the super admin decides who is an admin.
adminUserRoutes.put(
  "/:id/admin",
  authorize(),
  validate({ params: idParamsSchema, body: userAdminSchema }),
  adminUserController.setAdmin,
);
adminUserRoutes.delete(
  "/:id",
  authorize(),
  validate({ params: idParamsSchema }),
  adminUserController.deleteUser,
);
