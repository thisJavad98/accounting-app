import assert from "node:assert/strict";
import test from "node:test";
import { ACCESS_SECONDS, REFRESH_SECONDS, signJwt, verifyJwt } from "./jwt.js";

const secret = "test-secret";

test("access token lasts one day and refresh token lasts thirty days", () => {
  assert.equal(ACCESS_SECONDS, 86400);
  assert.equal(REFRESH_SECONDS, 30 * 86400);
  const now = 1_700_000_000;
  const access = signJwt({ sub: "user-1", role: "user", typ: "access", jti: "a1" }, secret, ACCESS_SECONDS, now);
  const refresh = signJwt({ sub: "user-1", role: "user", typ: "refresh", jti: "r1" }, secret, REFRESH_SECONDS, now);
  assert.equal(verifyJwt(access, secret, now + ACCESS_SECONDS - 1)?.typ, "access");
  assert.equal(verifyJwt(access, secret, now + ACCESS_SECONDS), null);
  assert.equal(verifyJwt(refresh, secret, now + REFRESH_SECONDS - 1)?.typ, "refresh");
  assert.equal(verifyJwt(refresh, secret, now + REFRESH_SECONDS), null);
});

test("rejects a token signed with another secret or a broken payload", () => {
  const token = signJwt({ sub: "admin", role: "admin", typ: "access", jti: "adm" }, secret, ACCESS_SECONDS);
  assert.equal(verifyJwt(token, "other-secret"), null);
  assert.equal(verifyJwt(`${token}x`, secret), null);
  assert.equal(verifyJwt("not-a-jwt", secret), null);
});
