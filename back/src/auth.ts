import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import type { Request, Response } from "express";
import { query } from "./db.js";

export const SESSION_COOKIE = "dk_session";
export const ADMIN_COOKIE = "dk_admin";
const SESSION_DAYS = 30;

export type AuthUser = { id: string; phone: string; nickname: string; avatar_path: string | null };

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

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000,
  };
}

export function setSessionCookie(res: Response, name: string, token: string) {
  res.cookie(name, token, cookieOptions());
}

export function clearSessionCookie(res: Response, name: string) {
  res.clearCookie(name, { path: "/" });
}

export async function createUserSession(userId: string) {
  const token = newToken();
  await query(
    `INSERT INTO sessions (user_id, token_hash, expires_at)
     VALUES ($1, $2, now() + interval '30 days')`,
    [userId, hashToken(token)],
  );
  return token;
}

export async function createAdminSession() {
  const token = newToken();
  await query(
    `INSERT INTO admin_sessions (token_hash, expires_at)
     VALUES ($1, now() + interval '7 days')`,
    [hashToken(token)],
  );
  return token;
}

export async function userFromRequest(req: Request): Promise<AuthUser | null> {
  const token = req.cookies?.[SESSION_COOKIE];
  if (!token || typeof token !== "string") return null;
  const result = await query<AuthUser>(
    `SELECT u.id, u.phone, u.nickname, u.avatar_path
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [hashToken(token)],
  );
  return result.rows[0] ?? null;
}

export async function adminFromRequest(req: Request) {
  const token = req.cookies?.[ADMIN_COOKIE];
  if (!token || typeof token !== "string") return false;
  const result = await query(
    `SELECT 1 FROM admin_sessions WHERE token_hash = $1 AND expires_at > now()`,
    [hashToken(token)],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function destroyUserSession(req: Request) {
  const token = req.cookies?.[SESSION_COOKIE];
  if (!token || typeof token !== "string") return;
  await query(`DELETE FROM sessions WHERE token_hash = $1`, [hashToken(token)]);
}

export async function destroyAdminSession(req: Request) {
  const token = req.cookies?.[ADMIN_COOKIE];
  if (!token || typeof token !== "string") return;
  await query(`DELETE FROM admin_sessions WHERE token_hash = $1`, [hashToken(token)]);
}
