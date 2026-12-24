export const SCHEMA_SQL = `
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone text NOT NULL UNIQUE,
  nickname text NOT NULL,
  password_hash text NOT NULL,
  avatar_path text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS admin_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS dong_rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  image_path text,
  invite_token text NOT NULL UNIQUE,
  card_number text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE IF NOT EXISTS dong_members (
  room_id uuid NOT NULL REFERENCES dong_rooms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('owner', 'member')),
  joined_at timestamptz NOT NULL DEFAULT now(),
  last_read_at timestamptz,
  payment_cards jsonb CHECK (jsonb_array_length(payment_cards) <= 2),
  PRIMARY KEY (room_id, user_id)
);

CREATE TABLE IF NOT EXISTS dong_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES dong_rooms(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body text NOT NULL,
  reply_to uuid REFERENCES dong_messages(id),
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS dong_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES dong_rooms(id) ON DELETE CASCADE,
  title text NOT NULL,
  amount_rial bigint NOT NULL CHECK (amount_rial > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS dong_shares (
  expense_id uuid NOT NULL REFERENCES dong_expenses(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount_rial bigint NOT NULL CHECK (amount_rial >= 0),
  paid boolean NOT NULL DEFAULT false,
  paid_at timestamptz,
  PRIMARY KEY (expense_id, user_id)
);

CREATE TABLE IF NOT EXISTS dong_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id uuid NOT NULL REFERENCES dong_rooms(id) ON DELETE CASCADE,
  image_path text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS dong_files (
  id text PRIMARY KEY,
  mime text NOT NULL,
  bytes bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS users_phone_idx ON users (phone);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions (user_id);
CREATE INDEX IF NOT EXISTS dong_rooms_owner_idx ON dong_rooms (owner_id);
CREATE INDEX IF NOT EXISTS dong_rooms_invite_idx ON dong_rooms (invite_token);
CREATE INDEX IF NOT EXISTS dong_members_user_idx ON dong_members (user_id);
CREATE INDEX IF NOT EXISTS dong_messages_room_idx ON dong_messages (room_id, created_at);
CREATE INDEX IF NOT EXISTS dong_expenses_room_idx ON dong_expenses (room_id, created_at);
CREATE INDEX IF NOT EXISTS dong_receipts_room_idx ON dong_receipts (room_id, created_at);
`;
