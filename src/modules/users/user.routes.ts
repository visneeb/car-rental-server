import { Router } from "express";
import { validate } from "../../middlewares/validate";
import * as userController from "./user.controller";
import { updateMeSchema } from "./user.validation";

export const userRoutes = Router();

userRoutes.get("/me", userController.getMe);
userRoutes.patch(
  "/me",
  validate({ body: updateMeSchema }),
  userController.updateMe,
);
