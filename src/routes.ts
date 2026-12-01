import { Router } from "express";
import { authenticate } from "./middlewares/authenticate";
import { authRoutes } from "./modules/auth/auth.routes";
import { permissionRoutes } from "./modules/permissions/permission.routes";
import { userRoutes } from "./modules/users/user.routes";

// No login needed.
export const publicRoutes = Router();
publicRoutes.use("/auth", authRoutes);

// Everything here requires a valid access token (req.user is set).
export const privateRoutes = Router();
privateRoutes.use(authenticate);
privateRoutes.use("/users", userRoutes);
privateRoutes.use("/permissions", permissionRoutes);
