import { query } from "./db.js";

export async function migrate() {
  await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_path text`);
  await query(`ALTER TABLE dong_members ADD COLUMN IF NOT EXISTS last_read_at timestamptz`);
  await query(`UPDATE dong_members SET last_read_at = now() WHERE last_read_at IS NULL`);
  await query(`ALTER TABLE dong_rooms ADD COLUMN IF NOT EXISTS deleted_at timestamptz`);
  await query(`ALTER TABLE dong_messages ADD COLUMN IF NOT EXISTS reply_to uuid REFERENCES dong_messages(id)`);
  await query(`ALTER TABLE dong_messages ADD COLUMN IF NOT EXISTS deleted_at timestamptz`);
}
