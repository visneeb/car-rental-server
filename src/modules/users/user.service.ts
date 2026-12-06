import { db, type Orm } from "../../config/database";
import { ApiError } from "../../utils/api-error";
import { isRoleName } from "../auth/auth.types";
import type { PublicUser } from "./user.types";
import type { UpdateMeInput } from "./user.validation";

/* Loads a non-deleted user with profile and roles, or null. */
export async function findPublicUser(
  userId: string,
  t: Orm = db.orm.public,
): Promise<PublicUser | null> {
  const user = await t.User.where({ id: userId })
    .where((u) => u.deletedAt.isNull())
    .include("profile")
    .include("userRoles", (userRoles) => userRoles.include("role"))
    .first();
  if (!user) return null;

  const { profile } = user;
  return {
    id: user.id,
    email: user.email,
    status: user.status,
    roles: user.userRoles.map((ur): string => ur.role.name).filter(isRoleName),
    profile: profile && {
      firstName: profile.firstName,
      lastName: profile.lastName,
      phone: profile.phone,
      dateOfBirth: profile.dateOfBirth,
      address: profile.address,
      profileImage: profile.profileImage,
    },
    createdAt: user.createdAt,
  };
}

export async function getPublicUser(userId: string): Promise<PublicUser> {
  const user = await findPublicUser(userId);
  if (!user) throw ApiError.notFound("User not found", "USER_NOT_FOUND");
  return user;
}

export async function updateProfile(
  userId: string,
  input: UpdateMeInput,
): Promise<PublicUser> {
  const updated = await db.orm.public.UserProfile.where({ userId }).update(
    input,
  );
  if (!updated)
    throw ApiError.notFound("User profile not found", "USER_NOT_FOUND");
  return getPublicUser(userId);
}
