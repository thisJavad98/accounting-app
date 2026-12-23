import { pool } from "./db.js";
import { ensureSchema } from "./schema-ready.js";

await ensureSchema();
await pool.end();
console.log("dakhl schema is ready");
