import type { PublicUser } from "../users/user.types";

export const ROLES = {
  SUPER_ADMIN: "SUPER_ADMIN",
  ADMIN: "ADMIN",
  CUSTOMER: "CUSTOMER",
} as const;

export type RoleName = (typeof ROLES)[keyof typeof ROLES];

export const isRoleName = (value: string): value is RoleName =>
  Object.values<string>(ROLES).includes(value);

/* The signed-in user attached to `req.user` by the authenticate middleware. */
export interface AuthUser {
  id: string;
  roles: RoleName[];
}

export interface AuthSessionResult {
  accessToken: string;
  refreshToken: string;
  refreshTokenExpiresAt: Date;
  user: PublicUser;
}
