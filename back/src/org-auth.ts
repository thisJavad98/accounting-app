import type { Request, Response } from "express";
import { hashToken, newToken, clearSessionCookie } from "./auth.js";
import { query } from "./db.js";
import { env } from "./env.js";
import { ACCESS_SECONDS, REFRESH_SECONDS, signJwt, verifyJwt } from "./jwt.js";

export const ORG_ACCESS_COOKIE = "dk_org_access";
export const ORG_REFRESH_COOKIE = "dk_org_refresh";

export const ORG_COLUMNS = "id, cafe_name, phone, card_number, plan, plan_note, plan_started_at, plan_expires_at, blocked_at, created_at, updated_at";

export type OrgAccount = {
  id: string;
  cafe_name: string;
  phone: string;
  card_number: string | null;
  plan: "free" | "pro" | "max";
  plan_note: string | null;
  plan_started_at: Date | string | null;
  plan_expires_at: Date | string | null;
  blocked_at: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;
};

function cookieBase() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
  };
}

function setOrgCookie(res: Response, name: string, token: string, maxAgeSeconds: number) {
  res.cookie(name, token, { ...cookieBase(), maxAge: maxAgeSeconds * 1000 });
}

export async function issueOrgTokens(res: Response, accountId: string) {
  const accessJti = newToken();
  const refreshJti = newToken();
  const access = signJwt({ sub: accountId, role: "org", typ: "access", jti: accessJti }, env.sessionSecret, ACCESS_SECONDS);
  const refresh = signJwt({ sub: accountId, role: "org", typ: "refresh", jti: refreshJti }, env.sessionSecret, REFRESH_SECONDS);
  await query(
    `INSERT INTO org_refresh_tokens (account_id, token_hash, expires_at)
     VALUES ($1, $2, now() + interval '30 days')`,
    [accountId, hashToken(refreshJti)],
  );
  setOrgCookie(res, ORG_ACCESS_COOKIE, access, ACCESS_SECONDS);
  setOrgCookie(res, ORG_REFRESH_COOKIE, refresh, REFRESH_SECONDS);
}

function accessClaims(req: Request) {
  const token = req.cookies?.[ORG_ACCESS_COOKIE];
  if (!token || typeof token !== "string") return null;
  const claims = verifyJwt(token, env.sessionSecret);
  if (!claims || claims.typ !== "access" || claims.role !== "org") return null;
  return claims;
}

export async function orgAccountById(id: string) {
  const found = await query<OrgAccount>(`SELECT ${ORG_COLUMNS} FROM org_accounts WHERE id = $1`, [id]);
  return found.rows[0] ?? null;
}

export async function orgFromRequest(req: Request): Promise<OrgAccount | null> {
  const claims = accessClaims(req);
  if (!claims) return null;
  return orgAccountById(claims.sub);
}

async function refreshIsActive(accountId: string, jti: string) {
  const found = await query(
    `SELECT 1 FROM org_refresh_tokens
     WHERE token_hash = $1 AND account_id = $2 AND revoked_at IS NULL AND expires_at > now()`,
    [hashToken(jti), accountId],
  );
  return (found.rowCount ?? 0) > 0;
}

export async function refreshOrgAccess(req: Request, res: Response) {
  const token = req.cookies?.[ORG_REFRESH_COOKIE];
  if (!token || typeof token !== "string") return null;
  const claims = verifyJwt(token, env.sessionSecret);
  if (!claims || claims.typ !== "refresh" || claims.role !== "org") return null;
  if (!(await refreshIsActive(claims.sub, claims.jti))) return null;
  const account = await orgAccountById(claims.sub);
  if (!account) return null;
  const access = signJwt({ sub: account.id, role: "org", typ: "access", jti: newToken() }, env.sessionSecret, ACCESS_SECONDS);
  setOrgCookie(res, ORG_ACCESS_COOKIE, access, ACCESS_SECONDS);
  return account;
}

export async function destroyOrgSession(req: Request, res: Response) {
  const token = req.cookies?.[ORG_REFRESH_COOKIE];
  if (token && typeof token === "string") {
    const claims = verifyJwt(token, env.sessionSecret);
    if (claims && claims.role === "org" && claims.typ === "refresh") {
      await query(
        `UPDATE org_refresh_tokens SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL`,
        [hashToken(claims.jti)],
      );
    }
  }
  clearSessionCookie(res, ORG_ACCESS_COOKIE);
  clearSessionCookie(res, ORG_REFRESH_COOKIE);
}

export async function revokeAllOrgSessions(accountId: string) {
  await query(`UPDATE org_refresh_tokens SET revoked_at = now() WHERE account_id = $1 AND revoked_at IS NULL`, [accountId]);
}
