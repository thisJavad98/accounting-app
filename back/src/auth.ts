import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import type { Request, Response } from "express";
import { query } from "./db.js";
import { env } from "./env.js";
import { ACCESS_SECONDS, REFRESH_SECONDS, signJwt, verifyJwt, type TokenRole } from "./jwt.js";

export const USER_COLUMNS = "id, phone, nickname, avatar_path, terms_accepted_at, terms_version";

export const SESSION_COOKIE = "dk_session";
export const ADMIN_COOKIE = "dk_admin";
export const ACCESS_COOKIE = "dk_access";
export const REFRESH_COOKIE = "dk_refresh";
export const ADMIN_ACCESS_COOKIE = "dk_admin_access";
export const ADMIN_REFRESH_COOKIE = "dk_admin_refresh";

export type AuthUser = {
  id: string;
  phone: string;
  nickname: string;
  avatar_path: string | null;
  terms_accepted_at: Date | string | null;
  terms_version: string | null;
};

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function newToken() {
  return randomBytes(32).toString("hex");
}

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

function cookieBase() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
  };
}

function setCookie(res: Response, name: string, token: string, maxAgeSeconds: number) {
  res.cookie(name, token, { ...cookieBase(), maxAge: maxAgeSeconds * 1000 });
}

export function clearSessionCookie(res: Response, name: string) {
  res.clearCookie(name, { path: "/" });
}

function clearCookies(res: Response, names: string[]) {
  for (const name of names) clearSessionCookie(res, name);
}

async function storeRefresh(role: TokenRole, userId: string | null, jti: string) {
  await query(
    `INSERT INTO refresh_tokens (token_hash, role, user_id, expires_at)
     VALUES ($1, $2, $3, now() + interval '30 days')`,
    [hashToken(jti), role, userId],
  );
}

async function refreshIsActive(role: TokenRole, jti: string, userId: string | null) {
  const found = await query(
    `SELECT 1 FROM refresh_tokens
     WHERE token_hash = $1 AND role = $2 AND revoked_at IS NULL AND expires_at > now()
       AND (($3::uuid IS NULL AND user_id IS NULL) OR user_id = $3::uuid)`,
    [hashToken(jti), role, userId],
  );
  return (found.rowCount ?? 0) > 0;
}

export async function issueUserTokens(res: Response, userId: string) {
  const accessJti = newToken();
  const refreshJti = newToken();
  const access = signJwt({ sub: userId, role: "user", typ: "access", jti: accessJti }, env.sessionSecret, ACCESS_SECONDS);
  const refresh = signJwt({ sub: userId, role: "user", typ: "refresh", jti: refreshJti }, env.sessionSecret, REFRESH_SECONDS);
  await storeRefresh("user", userId, refreshJti);
  setCookie(res, ACCESS_COOKIE, access, ACCESS_SECONDS);
  setCookie(res, REFRESH_COOKIE, refresh, REFRESH_SECONDS);
  clearSessionCookie(res, SESSION_COOKIE);
}

export async function issueAdminTokens(res: Response) {
  const accessJti = newToken();
  const refreshJti = newToken();
  const access = signJwt({ sub: "admin", role: "admin", typ: "access", jti: accessJti }, env.sessionSecret, ACCESS_SECONDS);
  const refresh = signJwt({ sub: "admin", role: "admin", typ: "refresh", jti: refreshJti }, env.sessionSecret, REFRESH_SECONDS);
  await storeRefresh("admin", null, refreshJti);
  setCookie(res, ADMIN_ACCESS_COOKIE, access, ACCESS_SECONDS);
  setCookie(res, ADMIN_REFRESH_COOKIE, refresh, REFRESH_SECONDS);
  clearSessionCookie(res, ADMIN_COOKIE);
}

async function userById(id: string) {
  const result = await query<AuthUser>(
    `SELECT ${USER_COLUMNS} FROM users WHERE id = $1`,
    [id],
  );
  return result.rows[0] ?? null;
}

async function legacyUser(req: Request) {
  const token = req.cookies?.[SESSION_COOKIE];
  if (!token || typeof token !== "string") return null;
  const result = await query<AuthUser>(
    `SELECT u.id, u.phone, u.nickname, u.avatar_path, u.terms_accepted_at, u.terms_version
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [hashToken(token)],
  );
  return result.rows[0] ?? null;
}

async function legacyAdmin(req: Request) {
  const token = req.cookies?.[ADMIN_COOKIE];
  if (!token || typeof token !== "string") return false;
  const result = await query(
    `SELECT 1 FROM admin_sessions WHERE token_hash = $1 AND expires_at > now()`,
    [hashToken(token)],
  );
  return (result.rowCount ?? 0) > 0;
}

function accessClaims(req: Request, cookie: string, role: TokenRole) {
  const token = req.cookies?.[cookie];
  if (!token || typeof token !== "string") return null;
  const claims = verifyJwt(token, env.sessionSecret);
  if (!claims || claims.typ !== "access" || claims.role !== role) return null;
  return claims;
}

export async function userFromRequest(req: Request): Promise<AuthUser | null> {
  const claims = accessClaims(req, ACCESS_COOKIE, "user");
  if (claims) return userById(claims.sub);
  if (req.cookies?.[ACCESS_COOKIE]) return null;
  return legacyUser(req);
}

export async function adminFromRequest(req: Request) {
  const claims = accessClaims(req, ADMIN_ACCESS_COOKIE, "admin");
  if (claims?.sub === "admin") return true;
  if (req.cookies?.[ADMIN_ACCESS_COOKIE]) return false;
  return legacyAdmin(req);
}

export async function userNeedsUpgrade(req: Request) {
  if (accessClaims(req, ACCESS_COOKIE, "user")) return false;
  return Boolean(await legacyUser(req));
}

export async function adminNeedsUpgrade(req: Request) {
  if (accessClaims(req, ADMIN_ACCESS_COOKIE, "admin")) return false;
  return legacyAdmin(req);
}

export async function refreshUserAccess(req: Request, res: Response) {
  const token = req.cookies?.[REFRESH_COOKIE];
  if (!token || typeof token !== "string") return null;
  const claims = verifyJwt(token, env.sessionSecret);
  if (!claims || claims.typ !== "refresh" || claims.role !== "user") return null;
  if (!(await refreshIsActive("user", claims.jti, claims.sub))) return null;
  const user = await userById(claims.sub);
  if (!user) return null;
  const access = signJwt({ sub: user.id, role: "user", typ: "access", jti: newToken() }, env.sessionSecret, ACCESS_SECONDS);
  setCookie(res, ACCESS_COOKIE, access, ACCESS_SECONDS);
  return user;
}

export async function refreshAdminAccess(req: Request, res: Response) {
  const token = req.cookies?.[ADMIN_REFRESH_COOKIE];
  if (!token || typeof token !== "string") return false;
  const claims = verifyJwt(token, env.sessionSecret);
  if (!claims || claims.typ !== "refresh" || claims.role !== "admin" || claims.sub !== "admin") return false;
  if (!(await refreshIsActive("admin", claims.jti, null))) return false;
  const access = signJwt({ sub: "admin", role: "admin", typ: "access", jti: newToken() }, env.sessionSecret, ACCESS_SECONDS);
  setCookie(res, ADMIN_ACCESS_COOKIE, access, ACCESS_SECONDS);
  return true;
}

async function revokeRefresh(cookie: unknown) {
  if (!cookie || typeof cookie !== "string") return;
  const claims = verifyJwt(cookie, env.sessionSecret);
  if (!claims || claims.typ !== "refresh") return;
  await query(`UPDATE refresh_tokens SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL`, [hashToken(claims.jti)]);
}

export async function destroyUserSession(req: Request, res: Response) {
  await revokeRefresh(req.cookies?.[REFRESH_COOKIE]);
  const token = req.cookies?.[SESSION_COOKIE];
  if (token && typeof token === "string") {
    await query(`DELETE FROM sessions WHERE token_hash = $1`, [hashToken(token)]);
  }
  clearCookies(res, [ACCESS_COOKIE, REFRESH_COOKIE, SESSION_COOKIE]);
}

export async function destroyAdminSession(req: Request, res: Response) {
  await revokeRefresh(req.cookies?.[ADMIN_REFRESH_COOKIE]);
  const token = req.cookies?.[ADMIN_COOKIE];
  if (token && typeof token === "string") {
    await query(`DELETE FROM admin_sessions WHERE token_hash = $1`, [hashToken(token)]);
  }
  clearCookies(res, [ADMIN_ACCESS_COOKIE, ADMIN_REFRESH_COOKIE, ADMIN_COOKIE]);
}
