import { pool } from "./db.js";
import { migrate } from "./migrate.js";
import { SCHEMA_SQL } from "./schema-sql.js";

let ready: Promise<void> | null = null;

export function ensureSchema() {
  if (!ready) {
    ready = (async () => {
      await pool.query(SCHEMA_SQL);
      await migrate();
    })().catch((error) => {
      ready = null;
      throw error;
    });
  }
  return ready;
}
