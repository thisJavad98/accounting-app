import { createHmac, timingSafeEqual } from "node:crypto";

export const ACCESS_SECONDS = 24 * 60 * 60;
export const REFRESH_SECONDS = 30 * 24 * 60 * 60;

export type TokenRole = "user" | "admin" | "org";
export type TokenKind = "access" | "refresh";

export type JwtClaims = {
  sub: string;
  role: TokenRole;
  typ: TokenKind;
  jti: string;
  iat: number;
  exp: number;
};

function encode(value: string) {
  return Buffer.from(value).toString("base64url");
}

function signPart(input: string, secret: string) {
  return createHmac("sha256", secret).update(input).digest("base64url");
}

export function signJwt(claims: Omit<JwtClaims, "iat" | "exp">, secret: string, ttlSeconds: number, now = Math.floor(Date.now() / 1000)) {
  const payload: JwtClaims = { ...claims, iat: now, exp: now + ttlSeconds };
  const header = encode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = encode(JSON.stringify(payload));
  const input = `${header}.${body}`;
  return `${input}.${signPart(input, secret)}`;
}

export function verifyJwt(token: string, secret: string, now = Math.floor(Date.now() / 1000)): JwtClaims | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [header, body, signature] = parts;
  if (!header || !body || !signature) return null;
  const expected = signPart(`${header}.${body}`, secret);
  const left = Buffer.from(signature);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  try {
    const parsedHeader = JSON.parse(Buffer.from(header, "base64url").toString()) as { alg?: string; typ?: string };
    if (parsedHeader.alg !== "HS256" || parsedHeader.typ !== "JWT") return null;
    const claims = JSON.parse(Buffer.from(body, "base64url").toString()) as JwtClaims;
    if (!claims.sub || !claims.jti || (claims.role !== "user" && claims.role !== "admin" && claims.role !== "org") || (claims.typ !== "access" && claims.typ !== "refresh")) {
      return null;
    }
    if (!Number.isFinite(claims.exp) || claims.exp <= now) return null;
    return claims;
  } catch {
    return null;
  }
}
