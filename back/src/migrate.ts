import { query } from "./db.js";

export async function migrate() {
  await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_path text`);
  await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS terms_accepted_at timestamptz`);
  await query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS terms_version text`);
  await query(`ALTER TABLE dong_members ADD COLUMN IF NOT EXISTS last_read_at timestamptz`);
  await query(`ALTER TABLE dong_members ADD COLUMN IF NOT EXISTS payment_cards jsonb CHECK (jsonb_array_length(payment_cards) <= 2)`);
  await query(`UPDATE dong_members SET last_read_at = now() WHERE last_read_at IS NULL`);
  await query(`ALTER TABLE dong_rooms ADD COLUMN IF NOT EXISTS deleted_at timestamptz`);
  await query(`ALTER TABLE dong_messages ADD COLUMN IF NOT EXISTS reply_to uuid REFERENCES dong_messages(id)`);
  await query(`ALTER TABLE dong_messages ADD COLUMN IF NOT EXISTS deleted_at timestamptz`);
  await query(`ALTER TABLE dong_expenses ADD COLUMN IF NOT EXISTS payer_id uuid REFERENCES users(id)`);
  await query(
    `UPDATE dong_expenses e
     SET payer_id = r.owner_id
     FROM dong_rooms r
     WHERE e.room_id = r.id AND e.payer_id IS NULL`,
  );
  await query(`ALTER TABLE dong_expenses ALTER COLUMN payer_id SET NOT NULL`);
  await query(`ALTER TABLE org_accounts ADD COLUMN IF NOT EXISTS card_number text`);
}
