import type { RoleName } from "../auth/auth.types";

/** What the API returns for a user. Never includes credentials. */
export interface PublicUser {
  id: string;
  email: string;
  status: "ACTIVE" | "INACTIVE" | "SUSPENDED";
  roles: RoleName[];
  profile: {
    firstName: string;
    lastName: string;
    phone: string | null;
    dateOfBirth: string | null;
    address: string | null;
    profileImage: string | null;
  } | null;
  createdAt: Date;
}
