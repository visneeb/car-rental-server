import assert from "node:assert/strict";
import { test } from "node:test";
import { changePasswordSchema } from "./auth.validation";

test("a new password must be strong and different", () => {
  const ok = (newPassword: string) =>
    changePasswordSchema.safeParse({
      currentPassword: "OldPassw0rd",
      newPassword,
    }).success;
  assert.equal(ok("NewPassw0rd"), true);
  assert.equal(ok("weak"), false);
  assert.equal(ok("OldPassw0rd"), false);
});
