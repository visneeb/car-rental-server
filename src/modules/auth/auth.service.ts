import { createHash, randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";
import { db, type Orm } from "../../config/database";
import { env } from "../../config/env";
import { ApiError, isUniqueViolation } from "../../utils/api-error";
import { hashPassword, verifyPassword } from "../../utils/password";
import { audit, type Actor } from "../audit/audit.service";
import { findPublicUser } from "../users/user.service";
import {
  isRoleName,
  ROLES,
  type AuthSessionResult,
  type AuthUser,
} from "./auth.types";
import type {
  ChangePasswordInput,
  LoginInput,
  RegisterInput,
} from "./auth.validation";

const JWT_ALGORITHM = "HS256";
const DAY_MS = 24 * 60 * 60 * 1000;
const ROTATION_GRACE_MS = 10_000;

//  access tokens

function signAccessToken(user: AuthUser): string {
  return jwt.sign({ roles: user.roles }, env.JWT_ACCESS_SECRET, {
    algorithm: JWT_ALGORITHM,
    subject: user.id,
    expiresIn: env.JWT_ACCESS_TTL_SECONDS,
  });
}

/*Returns the user in a valid access token, or null if it is invalid or expired. */
export function verifyAccessToken(token: string): AuthUser | null {
  try {
    const payload = jwt.verify(token, env.JWT_ACCESS_SECRET, {
      algorithms: [JWT_ALGORITHM],
    });
    if (
      typeof payload === "string" ||
      !payload.sub ||
      !Array.isArray(payload["roles"])
    )
      return null;
    return {
      id: payload.sub,
      roles: (payload["roles"] as unknown[])
        .filter((r): r is string => typeof r === "string")
        .filter(isRoleName),
    };
  } catch {
    return null;
  }
}

// refresh tokens / sessions

// Only a hash of the refresh token is stored, so a database leak does not leak usable tokens.
const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

export async function startSession(
  userId: string,
  t: Orm = db.orm.public,
  expiresAt?: Date,
): Promise<AuthSessionResult> {
  const user = await findPublicUser(userId, t);
  if (!user) throw ApiError.unauthorized();

  const refreshToken = randomBytes(32).toString("base64url");
  const refreshTokenExpiresAt =
    expiresAt ?? new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * DAY_MS);
  await t.AuthSession.create({
    userId,
    refreshTokenHash: hashToken(refreshToken),
    expiresAt: refreshTokenExpiresAt,
  });

  return {
    accessToken: signAccessToken({ id: user.id, roles: user.roles }),
    refreshToken,
    refreshTokenExpiresAt,
    user,
  };
}

export function assertCanSignIn(user: {
  status: string;
  deletedAt: Date | null;
}) {
  if (user.deletedAt !== null || user.status !== "ACTIVE") {
    throw ApiError.forbidden(
      "This account is disabled. Please contact support.",
      "ACCOUNT_DISABLED",
    );
  }
}

// use cases

/* Creates the rows of a customer account; the caller owns the transaction. */
export async function createCustomer(
  t: Orm,
  input: RegisterInput,
  passwordHash: string,
) {
  const role = await t.Role.where({ name: ROLES.CUSTOMER }).first();
  if (!role)
    throw new Error(`Role ${ROLES.CUSTOMER} is missing; run the database seed`);

  const user = await t.User.create({ email: input.email });
  await t.UserCredential.create({ userId: user.id, passwordHash });
  await t.UserProfile.create({
    userId: user.id,
    firstName: input.firstName,
    lastName: input.lastName,
    phone: input.phone ?? null,
  });
  await t.UserRole.create({ userId: user.id, roleId: role.id });
  return user.id;
}

export const asEmailTaken = (err: unknown) =>
  isUniqueViolation(err, "users_email_key")
    ? ApiError.conflict(
        "An account with this email already exists",
        "EMAIL_TAKEN",
      )
    : err;

/* Creates a customer account and signs it in. */
export async function register(
  input: RegisterInput,
): Promise<AuthSessionResult> {
  const passwordHash = await hashPassword(input.password);
  const userId = await db
    .transaction((tx) => createCustomer(tx.orm.public, input, passwordHash))
    .catch((err: unknown) => {
      throw asEmailTaken(err);
    });
  return startSession(userId);
}

// Compared against when the email is unknown, so response time does not reveal which emails exist.
let dummyPasswordHash: Promise<string> | undefined;

export async function login(
  input: LoginInput,
  client: Omit<Actor, "id">,
): Promise<AuthSessionResult> {
  const user = await db.orm.public.User.where({ email: input.email })
    .include("credential")
    .first();

  dummyPasswordHash ??= hashPassword(randomBytes(16).toString("hex"));
  const storedHash =
    user?.credential?.passwordHash ?? (await dummyPasswordHash);
  const passwordOk = await verifyPassword(input.password, storedHash);

  if (!user || !user.credential || !passwordOk) {
    // The account id, not the typed email, keeps personal data out of the log.
    console.warn(
      `Failed login from ${client.ipAddress} user=${user?.id ?? "unknown"}`,
    );
    throw ApiError.unauthorized(
      "Invalid email or password",
      "INVALID_CREDENTIALS",
    );
  }
  assertCanSignIn(user);

  await db.orm.public.User.where({ id: user.id }).update({
    lastLoginAt: new Date(),
  });
  await audit(
    db.orm.public,
    { id: user.id, ...client },
    { action: "LOGIN", entityType: "User", entityId: user.id },
  );
  return startSession(user.id);
}

/** Sets a new password, signs out every session and starts a fresh one for the caller. */
export async function changePassword(
  actor: Actor,
  { currentPassword, newPassword }: ChangePasswordInput,
): Promise<AuthSessionResult> {
  const user = await db.orm.public.User.where({ id: actor.id })
    .include("credential")
    .first();
  if (!user || !user.credential) throw ApiError.unauthorized();
  assertCanSignIn(user);
  // 400, not 401: the caller is signed in, and a 401 would make clients refresh and retry.
  if (!(await verifyPassword(currentPassword, user.credential.passwordHash)))
    throw ApiError.invalidField(
      "body",
      "currentPassword",
      "Current password is incorrect",
    );

  const passwordHash = await hashPassword(newPassword);
  await db.transaction(async (tx) => {
    const t = tx.orm.public;
    await t.UserCredential.where({ userId: actor.id }).update({ passwordHash });
    await t.AuthSession.where({ userId: actor.id }).deleteAll();
    await audit(t, actor, {
      action: "UPDATE",
      entityType: "User",
      entityId: actor.id,
      after: { passwordChanged: true },
    });
  });
  return startSession(actor.id);
}

/** Exchanges a refresh token for a new access token and a new refresh token (rotation). */
export async function refresh(
  refreshToken: string | undefined,
): Promise<AuthSessionResult> {
  const invalid = () =>
    ApiError.unauthorized(
      "Session is invalid or expired. Please sign in again.",
      "INVALID_SESSION",
    );
  if (!refreshToken) throw invalid();

  const sessions = db.orm.public.AuthSession;
  const session = await sessions
    .where({ refreshTokenHash: hashToken(refreshToken) })
    .include("user")
    .first();
  if (!session) throw invalid();

  const now = new Date();
  const rotatedAt = session.revokedAt;
  if (
    rotatedAt !== null &&
    now.getTime() - rotatedAt.getTime() > ROTATION_GRACE_MS
  ) {
    // An already-rotated token was used again: it was probably stolen. End every session of this user.
    await sessions
      .where({ userId: session.userId })
      .where((s) => s.revokedAt.isNull())
      .updateAll({ revokedAt: now });
    throw invalid();
  }
  if (session.expiresAt <= now) throw invalid();
  assertCanSignIn(session.user);

  // Within the grace window the token is already revoked; the caller just gets its own new session.
  if (rotatedAt === null) {
    // Conditional revoke: if two requests race with the same token, only one wins.
    // Losing the race is fine: the winner just rotated it, so this caller is in the grace case.
    await sessions
      .where({ id: session.id })
      .where((s) => s.revokedAt.isNull())
      .updateAll({ revokedAt: now });
  }

  // Same expiry as the first sign-in, so rotation cannot keep a session alive forever.
  return startSession(session.userId, db.orm.public, session.expiresAt);
}

export async function logout(refreshToken: string | undefined): Promise<void> {
  if (!refreshToken) return;
  await db.orm.public.AuthSession.where({
    refreshTokenHash: hashToken(refreshToken),
  })
    .where((s) => s.revokedAt.isNull())
    .deleteAll(); // deleted, not revoked: the rotation grace period must not revive it
}
