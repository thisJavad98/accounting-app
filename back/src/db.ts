import pg from "pg";
import { env } from "./env.js";

const remote = /neon\.tech|sslmode=require/.test(env.databaseUrl);

export const pool = new pg.Pool({
  connectionString: env.databaseUrl,
  ssl: remote ? { rejectUnauthorized: false } : undefined,
  max: remote ? 5 : 10,
  idleTimeoutMillis: remote ? 10_000 : 30_000,
  connectionTimeoutMillis: 10_000,
});

export async function query<T extends pg.QueryResultRow = pg.QueryResultRow>(
  text: string,
  params: unknown[] = [],
) {
  return pool.query<T>(text, params);
}
