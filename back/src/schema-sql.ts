export const SCHEMA_SQL = `CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone text NOT NULL UNIQUE,
  nickname text NOT NULL,
  password_hash text NOT NULL,
  avatar_path text,
  terms_accepted_at timestamptz,
  terms_version text,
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

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash text NOT NULL UNIQUE,
  role text NOT NULL CHECK (role IN ('user', 'admin')),
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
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
  payer_id uuid NOT NULL REFERENCES users(id),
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
CREATE INDEX IF NOT EXISTS refresh_tokens_user_idx ON refresh_tokens (user_id);
CREATE INDEX IF NOT EXISTS dong_rooms_owner_idx ON dong_rooms (owner_id);
CREATE INDEX IF NOT EXISTS dong_rooms_invite_idx ON dong_rooms (invite_token);
CREATE INDEX IF NOT EXISTS dong_members_user_idx ON dong_members (user_id);
CREATE INDEX IF NOT EXISTS dong_messages_room_idx ON dong_messages (room_id, created_at);
CREATE INDEX IF NOT EXISTS dong_expenses_room_idx ON dong_expenses (room_id, created_at);
CREATE INDEX IF NOT EXISTS dong_receipts_room_idx ON dong_receipts (room_id, created_at);

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  device_token_hash text NOT NULL UNIQUE,
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  locale text NOT NULL DEFAULT 'fa' CHECK (locale IN ('fa', 'en')),
  preferences jsonb NOT NULL,
  last_expense_day date,
  release_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS push_subscriptions_user_idx ON push_subscriptions(user_id);

CREATE TABLE IF NOT EXISTS push_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id uuid NOT NULL REFERENCES push_subscriptions(id) ON DELETE CASCADE,
  recipient_user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('chat', 'debt', 'daily', 'release', 'test')),
  room_id uuid REFERENCES dong_rooms(id) ON DELETE CASCADE,
  event_key text NOT NULL,
  payload jsonb NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  locked_until timestamptz,
  lease_token uuid,
  sent_at timestamptz,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '1 day'),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(subscription_id, event_key)
);
CREATE INDEX IF NOT EXISTS push_deliveries_pending_idx ON push_deliveries(next_attempt_at) WHERE sent_at IS NULL;

-- DakhlPlus (business accounts for cafes and restaurants).
-- These tables are independent from personal Dongi Dongi rooms.
CREATE TABLE IF NOT EXISTS org_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cafe_name text NOT NULL,
  phone text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  card_number text,
  plan text NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'pro', 'max')),
  plan_note text,
  plan_started_at timestamptz,
  plan_expires_at timestamptz,
  blocked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS org_refresh_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES org_accounts(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS org_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES org_accounts(id) ON DELETE CASCADE,
  name text NOT NULL,
  total_rial bigint NOT NULL DEFAULT 0 CHECK (total_rial >= 0),
  invite_token text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE TABLE IF NOT EXISTS org_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES org_groups(id) ON DELETE CASCADE,
  image_path text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS org_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES org_groups(id) ON DELETE CASCADE,
  display_name text NOT NULL,
  member_token text NOT NULL UNIQUE,
  joined_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS org_shares (
  group_id uuid NOT NULL REFERENCES org_groups(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES org_members(id) ON DELETE CASCADE,
  amount_rial bigint NOT NULL CHECK (amount_rial >= 0),
  paid boolean NOT NULL DEFAULT false,
  paid_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, member_id)
);

CREATE TABLE IF NOT EXISTS org_payment_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES org_accounts(id) ON DELETE CASCADE,
  plan text NOT NULL CHECK (plan IN ('pro', 'max')),
  amount_toman integer NOT NULL,
  note text NOT NULL DEFAULT '',
  receipt_image_path text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  admin_note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz
);

CREATE TABLE IF NOT EXISTS org_group_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES org_groups(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES org_accounts(id) ON DELETE CASCADE,
  body text NOT NULL,
  discount_code text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS org_group_chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES org_groups(id) ON DELETE CASCADE,
  member_id uuid NOT NULL REFERENCES org_members(id) ON DELETE CASCADE,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS org_refresh_tokens_account_idx ON org_refresh_tokens (account_id);
CREATE INDEX IF NOT EXISTS org_groups_account_idx ON org_groups (account_id, created_at);
CREATE INDEX IF NOT EXISTS org_groups_invite_idx ON org_groups (invite_token);
CREATE INDEX IF NOT EXISTS org_receipts_group_idx ON org_receipts (group_id, created_at);
CREATE INDEX IF NOT EXISTS org_members_group_idx ON org_members (group_id, joined_at);
CREATE INDEX IF NOT EXISTS org_members_token_idx ON org_members (member_token);
CREATE INDEX IF NOT EXISTS org_payment_requests_account_idx ON org_payment_requests (account_id, created_at);
CREATE INDEX IF NOT EXISTS org_payment_requests_status_idx ON org_payment_requests (status, created_at);
CREATE INDEX IF NOT EXISTS org_group_messages_group_idx ON org_group_messages (group_id, created_at DESC);
CREATE INDEX IF NOT EXISTS org_group_chat_group_idx ON org_group_chat_messages (group_id, created_at DESC);
`;
