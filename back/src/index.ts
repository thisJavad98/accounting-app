import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import cookieParser from "cookie-parser";
import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import { Server } from "socket.io";
import {
  adminFromRequest,
  adminNeedsUpgrade,
  destroyAdminSession,
  destroyUserSession,
  hashPassword,
  issueAdminTokens,
  issueUserTokens,
  refreshAdminAccess,
  refreshUserAccess,
  userFromRequest,
  userNeedsUpgrade,
  verifyPassword,
  USER_COLUMNS,
  type AuthUser,
} from "./auth.js";
import { pool, query } from "./db.js";
import { env } from "./env.js";
import { ensureUploadDir, removeUpload, saveUpload, sendStoredFile, upload } from "./files.js";
import { ensureSchema } from "./schema-ready.js";
import { normalizeCardNumber, normalizeNickname, normalizePassword, normalizePhone } from "./phone.js";
import { customSplit, equalSplit, type ShareInput } from "./split.js";
import { hashToken } from "./auth.js";
import { hasAcceptedTerms, TERMS_VERSION } from "./terms.js";
import { pushRouter } from "./push-routes.js";
import { deliverPushInBackground, queueGroupPush } from "./push.js";
import { orgFromRequest } from "./org-auth.js";
import orgRouter from "./org-routes.js";
import adminOrgRouter from "./admin-org-routes.js";

type AuthedRequest = Request & { user?: AuthUser };

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: env.corsOrigin, credentials: true },
});

app.set("trust proxy", 1);
app.use(cors({ origin: env.corsOrigin, credentials: true }));
app.use(cookieParser());
app.use(express.json({ limit: "1mb" }));
app.use(async (_req, _res, next) => {
  try {
    await ensureSchema();
    next();
  } catch (error) {
    next(error);
  }
});

const authLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 40, standardHeaders: true, legacyHeaders: false });
app.use("/push", pushRouter);
app.use("/org", orgRouter);
app.use("/admin/org", adminOrgRouter);

function sendError(res: Response, status: number, error: string) {
  res.status(status).json({ error });
}

function routeParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

async function requireUser(req: AuthedRequest, res: Response, next: NextFunction) {
  const user = await userFromRequest(req);
  if (!user) return sendError(res, 401, "unauthorized");
  req.user = user;
  next();
}

async function requireDongUser(req: AuthedRequest, res: Response, next: NextFunction) {
  const user = await userFromRequest(req);
  if (!user) return sendError(res, 401, "unauthorized");
  if (!hasAcceptedTerms(user)) return sendError(res, 403, "terms_required");
  req.user = user;
  next();
}

async function requireUserOrAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  const user = await userFromRequest(req);
  if (user) {
    req.user = user;
    next();
    return;
  }
  if (await adminFromRequest(req)) {
    next();
    return;
  }
  sendError(res, 401, "unauthorized");
}

async function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!(await adminFromRequest(req))) return sendError(res, 401, "unauthorized");
  next();
}

async function membership(roomId: string, userId: string) {
  const result = await query<{ role: string }>(
    `SELECT role FROM dong_members WHERE room_id = $1 AND user_id = $2`,
    [roomId, userId],
  );
  return result.rows[0] ?? null;
}

async function roomOr404(roomId: string) {
  const result = await query<{
    id: string;
    owner_id: string;
    name: string;
    image_path: string | null;
    invite_token: string;
    card_number: string | null;
    created_at: string;
    deleted_at: string | null;
  }>(
    `SELECT * FROM dong_rooms WHERE id = $1 AND deleted_at IS NULL`,
    [roomId],
  );
  return result.rows[0] ?? null;
}

async function roomRecord(roomId: string) {
  const result = await query<{
    id: string;
    owner_id: string;
    name: string;
    image_path: string | null;
    invite_token: string;
    card_number: string | null;
    created_at: string;
    deleted_at: string | null;
  }>(`SELECT * FROM dong_rooms WHERE id = $1`, [roomId]);
  return result.rows[0] ?? null;
}

function publicUser(user: AuthUser) {
  return {
    id: user.id,
    phone: user.phone,
    nickname: user.nickname,
    hasAvatar: Boolean(user.avatar_path),
    termsAccepted: hasAcceptedTerms(user),
  };
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

async function unreadCount(roomId: string, userId: string) {
  const result = await query<{ count: string }>(
    `SELECT count(*)::text AS count
     FROM dong_messages m
     JOIN dong_members mem ON mem.room_id = m.room_id AND mem.user_id = $2
     WHERE m.room_id = $1
       AND m.user_id <> $2
       AND m.deleted_at IS NULL
       AND m.created_at > coalesce(mem.last_read_at, mem.joined_at)`,
    [roomId, userId],
  );
  return Number(result.rows[0]?.count ?? 0);
}

async function markRoomRead(roomId: string, userId: string) {
  await query(
    `UPDATE dong_members SET last_read_at = now() WHERE room_id = $1 AND user_id = $2`,
    [roomId, userId],
  );
}

type MessageRow = {
  id: string;
  body: string;
  created_at: string;
  deleted: boolean;
  user_id: string;
  nickname: string;
  has_avatar: boolean;
  seen: boolean;
  reply_id: string | null;
  reply_nickname: string | null;
  reply_body: string | null;
  reply_deleted: boolean | null;
};

function publicMessage(row: MessageRow) {
  return {
    id: row.id,
    body: row.deleted ? "" : row.body,
    created_at: row.created_at,
    deleted: row.deleted,
    user_id: row.user_id,
    nickname: row.nickname,
    has_avatar: row.has_avatar,
    seen: row.seen,
    reply: row.reply_id
      ? {
          id: row.reply_id,
          nickname: row.reply_nickname ?? "",
          body: row.reply_deleted ? "" : (row.reply_body ?? ""),
          deleted: Boolean(row.reply_deleted),
        }
      : null,
  };
}

async function loadRoomDetail(room: {
  id: string;
  owner_id: string;
  name: string;
  image_path: string | null;
  invite_token: string;
  card_number: string | null;
  created_at: string;
  deleted_at: string | null;
}, viewerId: string | null) {
  const members = await query(
    `SELECT u.id, u.nickname, u.phone, m.role, (u.avatar_path IS NOT NULL) AS has_avatar,
            coalesce(m.payment_cards,
              CASE WHEN m.role = 'owner' AND $2::text IS NOT NULL
                   THEN jsonb_build_array(jsonb_build_object('number', $2::text, 'firstName', '', 'lastName', ''))
                   ELSE '[]'::jsonb END
            ) AS cards
     FROM dong_members m JOIN users u ON u.id = m.user_id
     WHERE m.room_id = $1 ORDER BY m.joined_at`,
    [room.id, room.card_number],
  );
  const expenses = await query(
    `SELECT e.id, e.title, e.amount_rial, e.created_at, e.payer_id, payer.nickname AS payer_nickname,
            coalesce(json_agg(json_build_object(
              'userId', s.user_id, 'amountRial', s.amount_rial, 'paid', s.paid, 'nickname', u.nickname
            ) ORDER BY u.nickname) FILTER (WHERE s.user_id IS NOT NULL), '[]') AS shares
     FROM dong_expenses e
     JOIN users payer ON payer.id = e.payer_id
     LEFT JOIN dong_shares s ON s.expense_id = e.id
     LEFT JOIN users u ON u.id = s.user_id
     WHERE e.room_id = $1
     GROUP BY e.id, payer.nickname
     ORDER BY e.created_at DESC`,
    [room.id],
  );
  const receipts = await query(`SELECT id, created_at FROM dong_receipts WHERE room_id = $1 ORDER BY created_at DESC`, [room.id]);
  const debts = await query(
    `SELECT s.user_id, u.nickname,
            coalesce(sum(CASE WHEN s.paid THEN 0 ELSE s.amount_rial END), 0) AS unpaid_rial,
            bool_and(s.paid) AS settled
     FROM dong_shares s
     JOIN dong_expenses e ON e.id = s.expense_id
     JOIN users u ON u.id = s.user_id
     WHERE e.room_id = $1
     GROUP BY s.user_id, u.nickname
     ORDER BY u.nickname`,
    [room.id],
  );
  const isOwner = Boolean(viewerId && room.owner_id === viewerId);
  const { invite_token: inviteToken, ...publicRoom } = room;
  return {
    room: {
      ...publicRoom,
      invitePath: isOwner ? `/app/dong/join/${inviteToken}` : null,
      isOwner,
    },
    members: members.rows,
    expenses: expenses.rows,
    receipts: receipts.rows,
    debts: debts.rows,
  };
}

async function loadMessages(roomId: string) {
  const messages = await query<MessageRow>(
    `SELECT m.id,
            CASE WHEN m.deleted_at IS NULL THEN m.body ELSE '' END AS body,
            m.created_at,
            (m.deleted_at IS NOT NULL) AS deleted,
            u.id AS user_id,
            u.nickname,
            (u.avatar_path IS NOT NULL) AS has_avatar,
            EXISTS (
              SELECT 1 FROM dong_members seen
              WHERE seen.room_id = m.room_id
                AND seen.user_id <> m.user_id
                AND seen.last_read_at IS NOT NULL
                AND seen.last_read_at >= m.created_at
            ) AS seen,
            reply.id AS reply_id,
            reply_user.nickname AS reply_nickname,
            CASE WHEN reply.deleted_at IS NULL THEN reply.body ELSE '' END AS reply_body,
            (reply.deleted_at IS NOT NULL) AS reply_deleted
     FROM (
       SELECT * FROM dong_messages
       WHERE room_id = $1
       ORDER BY created_at DESC
       LIMIT 200
     ) m
     JOIN users u ON u.id = m.user_id
     LEFT JOIN dong_messages reply ON reply.id = m.reply_to
     LEFT JOIN users reply_user ON reply_user.id = reply.user_id
     ORDER BY m.created_at ASC`,
    [roomId],
  );
  return messages.rows.map(publicMessage);
}

app.get("/health", async (_req, res) => {
  await query("select 1");
  res.json({ ok: true });
});

app.post("/auth/signup", authLimit, async (req, res) => {
  const phone = normalizePhone(String(req.body?.phone ?? ""));
  const nickname = normalizeNickname(String(req.body?.nickname ?? ""));
  const password = normalizePassword(String(req.body?.password ?? ""));
  if (!phone || !nickname || !password) return sendError(res, 400, "invalid_input");
  if (req.body?.acceptedTerms !== true || req.body?.termsVersion !== TERMS_VERSION) return sendError(res, 400, "terms_required");
  try {
    const created = await query<AuthUser>(
      `INSERT INTO users (phone, nickname, password_hash, terms_accepted_at, terms_version) VALUES ($1, $2, $3, now(), $4)
       RETURNING ${USER_COLUMNS}`,
      [phone, nickname, await hashPassword(password), TERMS_VERSION],
    );
    const user = created.rows[0];
    await issueUserTokens(res, user.id);
    res.status(201).json({ user: publicUser(user) });
  } catch (error) {
    if ((error as { code?: string }).code === "23505") return sendError(res, 409, "phone_taken");
    throw error;
  }
});

app.post("/auth/login", authLimit, async (req, res) => {
  const phone = normalizePhone(String(req.body?.phone ?? ""));
  const password = String(req.body?.password ?? "");
  if (!phone || !password) return sendError(res, 400, "invalid_input");
  const found = await query<AuthUser & { password_hash: string }>(
    `SELECT ${USER_COLUMNS}, password_hash FROM users WHERE phone = $1`,
    [phone],
  );
  const user = found.rows[0];
  if (!user || !(await verifyPassword(password, user.password_hash))) {
    return sendError(res, 401, "invalid_credentials");
  }
  await issueUserTokens(res, user.id);
  res.json({ user: publicUser(user) });
});

app.post("/auth/refresh", authLimit, async (req, res) => {
  const user = await refreshUserAccess(req, res);
  if (!user) return sendError(res, 401, "unauthorized");
  res.json({ user: publicUser(user) });
});

app.post("/auth/logout", async (req, res) => {
  const token: unknown = req.body?.pushDeviceToken;
  if (typeof token === "string" && /^[a-zA-Z0-9_-]{32,128}$/.test(token)) {
    await query("UPDATE push_subscriptions SET user_id = NULL WHERE device_token_hash = $1", [hashToken(token)]);
  }
  await destroyUserSession(req, res);
  res.json({ ok: true });
});

app.get("/auth/me", async (req, res) => {
  const user = await userFromRequest(req);
  if (!user) return sendError(res, 401, "unauthorized");
  if (await userNeedsUpgrade(req)) await issueUserTokens(res, user.id);
  res.json({ user: publicUser(user) });
});

app.post("/auth/me/terms", async (req, res) => {
  const user = await userFromRequest(req);
  if (!user) return sendError(res, 401, "unauthorized");
  if (req.body?.acceptedTerms !== true || req.body?.termsVersion !== TERMS_VERSION) return sendError(res, 400, "terms_required");
  const updated = await query<AuthUser>(
    `UPDATE users SET terms_accepted_at = now(), terms_version = $1 WHERE id = $2 RETURNING ${USER_COLUMNS}`,
    [TERMS_VERSION, user.id],
  );
  res.json({ user: publicUser(updated.rows[0]) });
});

app.patch("/auth/me", requireUser, async (req: AuthedRequest, res) => {
  const nickname = normalizeNickname(String(req.body?.nickname ?? ""));
  if (!nickname) return sendError(res, 400, "invalid_input");
  const updated = await query<AuthUser>(
    `UPDATE users SET nickname = $1 WHERE id = $2 RETURNING ${USER_COLUMNS}`,
    [nickname, req.user!.id],
  );
  res.json({ user: publicUser(updated.rows[0]) });
});

app.post("/auth/me/avatar", requireUser, upload.single("image"), async (req: AuthedRequest, res) => {
  if (!req.file) return sendError(res, 400, "invalid_input");
  const previous = req.user!.avatar_path;
  const filename = await saveUpload(req.file);
  const updated = await query<AuthUser>(
    `UPDATE users SET avatar_path = $1 WHERE id = $2 RETURNING ${USER_COLUMNS}`,
    [filename, req.user!.id],
  );
  if (previous && previous !== filename) await removeUpload(previous);
  res.json({ user: publicUser(updated.rows[0]) });
});

app.get("/rooms", requireDongUser, async (req: AuthedRequest, res) => {
  const rooms = await query(
    `SELECT r.id, r.name, r.image_path, r.owner_id, r.created_at,
            (r.owner_id = $1) AS owned,
            (SELECT count(*) FROM dong_members m WHERE m.room_id = r.id) AS member_count,
            (SELECT count(*) FROM dong_messages msg
              WHERE msg.room_id = r.id
                AND msg.user_id <> $1
                AND msg.deleted_at IS NULL
                AND msg.created_at > coalesce(mem.last_read_at, mem.joined_at)
            ) AS unread_count
     FROM dong_rooms r
     JOIN dong_members mem ON mem.room_id = r.id
     WHERE mem.user_id = $1 AND r.deleted_at IS NULL
     ORDER BY r.updated_at DESC`,
    [req.user!.id],
  );
  const owned = await query<{ count: string }>(
    `SELECT count(*)::text AS count FROM dong_rooms WHERE owner_id = $1 AND deleted_at IS NULL`,
    [req.user!.id],
  );
  const unreadTotal = rooms.rows.reduce((sum, room) => sum + Number(room.unread_count ?? 0), 0);
  res.json({
    rooms: rooms.rows,
    ownedCount: Number(owned.rows[0]?.count ?? 0),
    ownedLimit: 3,
    unreadTotal,
  });
});

app.post("/rooms", requireDongUser, async (req: AuthedRequest, res) => {
  const name = String(req.body?.name ?? "").trim();
  if (name.length < 2 || name.length > 40) return sendError(res, 400, "invalid_input");
  const owned = await query<{ count: string }>(
    `SELECT count(*)::text AS count FROM dong_rooms WHERE owner_id = $1 AND deleted_at IS NULL`,
    [req.user!.id],
  );
  if (Number(owned.rows[0]?.count ?? 0) >= 3) return sendError(res, 409, "room_limit");
  const invite = randomBytes(18).toString("hex");
  const created = await query(
    `INSERT INTO dong_rooms (owner_id, name, invite_token) VALUES ($1, $2, $3) RETURNING *`,
    [req.user!.id, name, invite],
  );
  const room = created.rows[0];
  await query(
    `INSERT INTO dong_members (room_id, user_id, role, last_read_at) VALUES ($1, $2, 'owner', now())`,
    [room.id, req.user!.id],
  );
  res.status(201).json({ room });
});

app.get("/invites/:token", async (req, res) => {
  const found = await query(
    `SELECT r.id, r.name, r.image_path, u.nickname AS owner_nickname
     FROM dong_rooms r JOIN users u ON u.id = r.owner_id
     WHERE r.invite_token = $1 AND r.deleted_at IS NULL`,
    [routeParam(req.params.token)],
  );
  if (!found.rows[0]) return sendError(res, 404, "not_found");
  const user = await userFromRequest(req);
  const isMember = Boolean(user && await membership(found.rows[0].id, user.id));
  res.set("Cache-Control", "private, no-store").json({ invite: { ...found.rows[0], isMember } });
});

app.post("/invites/:token/join", requireDongUser, async (req: AuthedRequest, res) => {
  const found = await query<{ id: string }>(
    `SELECT id FROM dong_rooms WHERE invite_token = $1 AND deleted_at IS NULL`,
    [routeParam(req.params.token)],
  );
  const room = found.rows[0];
  if (!room) return sendError(res, 404, "not_found");
  await query(
    `INSERT INTO dong_members (room_id, user_id, role, last_read_at) VALUES ($1, $2, 'member', now())
     ON CONFLICT DO NOTHING`,
    [room.id, req.user!.id],
  );
  res.json({ roomId: room.id });
});

app.get("/rooms/:id", requireDongUser, async (req: AuthedRequest, res) => {
  const room = await roomOr404(routeParam(req.params.id));
  if (!room) return sendError(res, 404, "not_found");
  if (!(await membership(room.id, req.user!.id))) return sendError(res, 403, "forbidden");
  res.set("Cache-Control", "private, no-store");
  res.json(await loadRoomDetail(room, req.user!.id));
});

app.patch("/rooms/:id/cards", requireDongUser, async (req: AuthedRequest, res) => {
  const roomId = routeParam(req.params.id);
  const userId = req.user!.id;
  if (!isUuid(roomId) || !(await roomOr404(roomId))) return sendError(res, 404, "not_found");
  if (!(await membership(roomId, userId))) return sendError(res, 403, "forbidden");

  const input: unknown = req.body?.cards;
  if (!Array.isArray(input) || input.length > 2) return sendError(res, 400, "invalid_card");
  const cards: { number: string; firstName: string; lastName: string }[] = [];
  for (const card of input) {
    if (typeof card?.number !== "string" || typeof card.firstName !== "string" || typeof card.lastName !== "string") {
      return sendError(res, 400, "invalid_card");
    }
    const number = normalizeCardNumber(card.number);
    const firstName = card.firstName.trim();
    const lastName = card.lastName.trim();
    if (!number || !firstName || !lastName || firstName.length > 60 || lastName.length > 60) {
      return sendError(res, 400, "invalid_card");
    }
    if (cards.some((saved) => saved.number === number)) return sendError(res, 400, "duplicate_card");
    cards.push({ number, firstName, lastName });
  }

  const updated = await query(
    `WITH saved AS (
       UPDATE dong_members m SET payment_cards = $1
       FROM dong_rooms r
       WHERE m.room_id = r.id AND r.id = $2 AND m.user_id = $3 AND r.deleted_at IS NULL
       RETURNING m.room_id
     ), cleared_legacy AS (
       UPDATE dong_rooms r SET card_number = NULL
       FROM saved
       WHERE r.id = saved.room_id AND r.owner_id = $3 AND r.card_number IS NOT NULL
     )
     SELECT room_id FROM saved`,
    [JSON.stringify(cards), roomId, userId],
  );
  if (!updated.rowCount) return sendError(res, 404, "not_found");
  res.sendStatus(204);
});

app.patch("/rooms/:id", requireDongUser, async (req: AuthedRequest, res) => {
  const room = await roomOr404(routeParam(req.params.id));
  if (!room) return sendError(res, 404, "not_found");
  if (room.owner_id !== req.user!.id) return sendError(res, 403, "forbidden");
  const name = req.body?.name !== undefined ? String(req.body.name).trim() : room.name;
  let card = room.card_number;
  if (req.body?.cardNumber !== undefined) {
    const raw = String(req.body.cardNumber ?? "");
    if (!raw.trim()) card = null;
    else {
      card = normalizeCardNumber(raw);
      if (!card) return sendError(res, 400, "invalid_card");
    }
  }
  if (name.length < 2 || name.length > 40) return sendError(res, 400, "invalid_input");
  const updated = await query(
    `UPDATE dong_rooms SET name = $1, card_number = $2, updated_at = now() WHERE id = $3 RETURNING *`,
    [name, card || null, room.id],
  );
  res.json({ room: updated.rows[0] });
});

app.delete("/rooms/:id", requireDongUser, async (req: AuthedRequest, res) => {
  const room = await roomOr404(routeParam(req.params.id));
  if (!room) return sendError(res, 404, "not_found");
  if (room.owner_id !== req.user!.id) return sendError(res, 403, "forbidden");
  await query(`UPDATE dong_rooms SET deleted_at = now(), updated_at = now() WHERE id = $1 AND deleted_at IS NULL`, [room.id]);
  res.json({ ok: true });
});

app.post("/rooms/:id/image", requireDongUser, upload.single("image"), async (req: AuthedRequest, res) => {
  const room = await roomOr404(routeParam(req.params.id));
  if (!room) return sendError(res, 404, "not_found");
  if (room.owner_id !== req.user!.id) return sendError(res, 403, "forbidden");
  if (!req.file) return sendError(res, 400, "invalid_input");
  const filename = await saveUpload(req.file);
  await query(`UPDATE dong_rooms SET image_path = $1, updated_at = now() WHERE id = $2`, [filename, room.id]);
  if (room.image_path && room.image_path !== filename) await removeUpload(room.image_path);
  res.json({ imagePath: filename });
});

app.post("/rooms/:id/receipts", requireDongUser, upload.single("image"), async (req: AuthedRequest, res) => {
  const room = await roomOr404(routeParam(req.params.id));
  if (!room) return sendError(res, 404, "not_found");
  if (room.owner_id !== req.user!.id) return sendError(res, 403, "forbidden");
  if (!req.file) return sendError(res, 400, "invalid_input");
  const filename = await saveUpload(req.file);
  const created = await query(
    `INSERT INTO dong_receipts (room_id, image_path) VALUES ($1, $2) RETURNING id, created_at`,
    [room.id, filename],
  );
  res.status(201).json({ receipt: created.rows[0] });
});

app.get("/rooms/:id/messages", requireDongUser, async (req: AuthedRequest, res) => {
  const room = await roomOr404(routeParam(req.params.id));
  if (!room) return sendError(res, 404, "not_found");
  if (!(await membership(room.id, req.user!.id))) return sendError(res, 403, "forbidden");
  res.json({ messages: await loadMessages(room.id), unreadCount: await unreadCount(room.id, req.user!.id) });
});

app.post("/rooms/:id/read", requireDongUser, async (req: AuthedRequest, res) => {
  const room = await roomOr404(routeParam(req.params.id));
  if (!room) return sendError(res, 404, "not_found");
  if (!(await membership(room.id, req.user!.id))) return sendError(res, 403, "forbidden");
  await markRoomRead(room.id, req.user!.id);
  res.json({ ok: true, unreadCount: 0 });
});

app.post("/rooms/:id/messages", requireDongUser, async (req: AuthedRequest, res) => {
  const room = await roomOr404(routeParam(req.params.id));
  if (!room) return sendError(res, 404, "not_found");
  if (!(await membership(room.id, req.user!.id))) return sendError(res, 403, "forbidden");
  const body = String(req.body?.body ?? "").trim();
  if (!body || body.length > 1000) return sendError(res, 400, "invalid_input");
  const replyTo = req.body?.replyTo == null || req.body?.replyTo === "" ? null : String(req.body.replyTo);
  if (replyTo && !isUuid(replyTo)) return sendError(res, 400, "invalid_input");
  if (replyTo) {
    const parent = await query<{ id: string }>(
      `SELECT id FROM dong_messages WHERE id = $1 AND room_id = $2`,
      [replyTo, room.id],
    );
    if (!parent.rows[0]) return sendError(res, 404, "not_found");
  }
  const client = await pool.connect();
  let messageId: string;
  try {
    await client.query("BEGIN");
    const created = await client.query<{ id: string }>(
      `INSERT INTO dong_messages (room_id, user_id, body, reply_to) VALUES ($1, $2, $3, $4) RETURNING id`,
      [room.id, req.user!.id, body, replyTo],
    );
    messageId = created.rows[0].id;
    await queueGroupPush(client, "chat", `chat:${messageId}`, room, req.user!.id);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  deliverPushInBackground();
  const messages = await loadMessages(room.id);
  const message = messages.find((item) => item.id === messageId);
  if (!message) return sendError(res, 500, "request_failed");
  io.to(room.id).emit("message", message);
  await query(`UPDATE dong_rooms SET updated_at = now() WHERE id = $1`, [room.id]);
  res.status(201).json({ message });
});

app.delete("/rooms/:id/messages/:messageId", requireDongUser, async (req: AuthedRequest, res) => {
  const room = await roomOr404(routeParam(req.params.id));
  if (!room) return sendError(res, 404, "not_found");
  if (!(await membership(room.id, req.user!.id))) return sendError(res, 403, "forbidden");
  const messageId = routeParam(req.params.messageId);
  if (!isUuid(messageId)) return sendError(res, 404, "not_found");
  const updated = await query(
    `UPDATE dong_messages
     SET deleted_at = now()
     WHERE id = $1 AND room_id = $2 AND user_id = $3 AND deleted_at IS NULL
     RETURNING id`,
    [messageId, room.id, req.user!.id],
  );
  if (!updated.rows[0]) return sendError(res, 404, "not_found");
  io.to(room.id).emit("message-deleted", { id: messageId });
  res.json({ ok: true });
});

app.post("/rooms/:id/expenses", requireDongUser, async (req: AuthedRequest, res) => {
  const room = await roomOr404(routeParam(req.params.id));
  if (!room) return sendError(res, 404, "not_found");
  if (!(await membership(room.id, req.user!.id))) return sendError(res, 403, "forbidden");
  const title = String(req.body?.title ?? "").trim() || "خرج";
  const amountRial = Number(req.body?.amountRial);
  const members = await query<{ user_id: string }>(`SELECT user_id FROM dong_members WHERE room_id = $1`, [room.id]);
  const memberIds = members.rows.map((row) => row.user_id);
  let shares: ShareInput[];
  try {
    shares = Array.isArray(req.body?.shares)
      ? customSplit(amountRial, req.body.shares as ShareInput[])
      : equalSplit(amountRial, memberIds);
  } catch (error) {
    return sendError(res, 400, error instanceof Error ? error.message : "invalid_input");
  }
  if (shares.some((share) => !memberIds.includes(share.userId))) return sendError(res, 400, "invalid_share");
  const client = await pool.connect();
  let expense;
  try {
    await client.query("BEGIN");
    expense = await client.query(
      `INSERT INTO dong_expenses (room_id, payer_id, title, amount_rial) VALUES ($1, $2, $3, $4) RETURNING *`,
      [room.id, req.user!.id, title, amountRial],
    );
    for (const share of shares) {
      const paid = share.userId === req.user!.id;
      await client.query(
        `INSERT INTO dong_shares (expense_id, user_id, amount_rial, paid, paid_at)
         VALUES ($1, $2, $3, $4, CASE WHEN $4 THEN now() ELSE NULL END)`,
        [expense.rows[0].id, share.userId, share.amountRial, paid],
      );
    }
    await queueGroupPush(client, "debt", `expense:${expense.rows[0].id}`, room, req.user!.id);
    await client.query(`UPDATE dong_rooms SET updated_at = now() WHERE id = $1`, [room.id]);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  deliverPushInBackground();
  res.status(201).json({ expense: expense.rows[0], shares });
});

app.patch("/rooms/:id/shares/:expenseId/:userId", requireDongUser, async (req: AuthedRequest, res) => {
  const room = await roomOr404(routeParam(req.params.id));
  if (!room) return sendError(res, 404, "not_found");
  if (room.owner_id !== req.user!.id) return sendError(res, 403, "forbidden");
  const expense = await query<{ payer_id: string }>(
    `SELECT payer_id FROM dong_expenses WHERE id = $1 AND room_id = $2`,
    [routeParam(req.params.expenseId), room.id],
  );
  if (!expense.rows[0]) return sendError(res, 404, "not_found");
  if (routeParam(req.params.userId) === expense.rows[0].payer_id) return sendError(res, 400, "invalid_share");
  const paid = Boolean(req.body?.paid);
  const updated = await query(
    `UPDATE dong_shares s SET paid = $1, paid_at = CASE WHEN $1 THEN now() ELSE NULL END
     FROM dong_expenses e
     WHERE s.expense_id = e.id AND e.room_id = $2 AND s.expense_id = $3 AND s.user_id = $4
     RETURNING s.*`,
    [paid, room.id, routeParam(req.params.expenseId), routeParam(req.params.userId)],
  );
  if (!updated.rows[0]) return sendError(res, 404, "not_found");
  res.json({ share: updated.rows[0] });
});

app.get("/files/invites/:token", async (req, res) => {
  const found = await query<{ image_path: string | null }>(
    `SELECT image_path FROM dong_rooms WHERE invite_token = $1 AND deleted_at IS NULL`,
    [routeParam(req.params.token)],
  );
  const imagePath = found.rows[0]?.image_path;
  if (!imagePath) return sendError(res, 404, "not_found");
  if (!(await sendStoredFile(res, imagePath))) return sendError(res, 404, "not_found");
});

app.get("/files/avatars/:userId", requireUserOrAdmin, async (req: AuthedRequest, res) => {
  const userId = routeParam(req.params.userId);
  if (!isUuid(userId)) return sendError(res, 404, "not_found");
  const found = await query<{ avatar_path: string | null }>(
    `SELECT avatar_path FROM users WHERE id = $1`,
    [userId],
  );
  const avatarPath = found.rows[0]?.avatar_path;
  if (!avatarPath) return sendError(res, 404, "not_found");
  const self = req.user?.id === userId;
  const admin = !self && (await adminFromRequest(req));
  let shared = false;
  if (!self && !admin && req.user) {
    const overlap = await query(
      `SELECT 1
       FROM dong_members a
       JOIN dong_members b ON a.room_id = b.room_id
       WHERE a.user_id = $1 AND b.user_id = $2
       LIMIT 1`,
      [req.user.id, userId],
    );
    shared = (overlap.rowCount ?? 0) > 0;
  }
  if (!self && !admin && !shared) return sendError(res, 403, "forbidden");
  if (!(await sendStoredFile(res, avatarPath))) return sendError(res, 404, "not_found");
});

app.get("/files/rooms/:id", requireUserOrAdmin, async (req: AuthedRequest, res) => {
  const admin = await adminFromRequest(req);
  if (!admin && req.user && !hasAcceptedTerms(req.user)) return sendError(res, 403, "terms_required");
  const room = admin ? await roomRecord(routeParam(req.params.id)) : await roomOr404(routeParam(req.params.id));
  if (!room?.image_path) return sendError(res, 404, "not_found");
  const member = req.user ? await membership(room.id, req.user.id) : null;
  if (!member && !admin) {
    return sendError(res, 403, "forbidden");
  }
  if (!(await sendStoredFile(res, room.image_path))) return sendError(res, 404, "not_found");
});

app.get("/files/receipts/:id", requireUserOrAdmin, async (req: AuthedRequest, res) => {
  const found = await query<{ room_id: string; image_path: string }>(
    `SELECT room_id, image_path FROM dong_receipts WHERE id = $1`,
    [routeParam(req.params.id)],
  );
  const receipt = found.rows[0];
  if (!receipt) return sendError(res, 404, "not_found");
  const admin = await adminFromRequest(req);
  if (!admin && req.user && !hasAcceptedTerms(req.user)) return sendError(res, 403, "terms_required");
  const room = admin ? await roomRecord(receipt.room_id) : await roomOr404(receipt.room_id);
  if (!room) return sendError(res, 404, "not_found");
  const member = req.user ? await membership(receipt.room_id, req.user.id) : null;
  if (!member && !admin) {
    return sendError(res, 403, "forbidden");
  }
  if (!(await sendStoredFile(res, receipt.image_path))) return sendError(res, 404, "not_found");
});

app.get("/files/org-receipts/:id", async (req, res) => {
  const receiptId = routeParam(req.params.id);
  if (!isUuid(receiptId)) return sendError(res, 404, "not_found");
  const found = await query<{ image_path: string; group_id: string; account_id: string }>(
    `SELECT r.image_path, g.id AS group_id, g.account_id
     FROM org_receipts r JOIN org_groups g ON g.id = r.group_id
     WHERE r.id = $1`,
    [receiptId],
  );
  const receipt = found.rows[0];
  if (!receipt) return sendError(res, 404, "not_found");
  let allowed = await adminFromRequest(req);
  if (!allowed) {
    const org = await orgFromRequest(req);
    allowed = Boolean(org && org.id === receipt.account_id);
  }
  if (!allowed) {
    const rawHeader = req.headers["x-org-member-token"];
    const token = typeof req.query.m === "string" ? req.query.m : Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
    if (typeof token === "string" && token) {
      const member = await query(
        `SELECT 1 FROM org_members m JOIN org_groups g ON g.id = m.group_id
         JOIN org_accounts a ON a.id = g.account_id
         WHERE m.member_token = $1 AND m.group_id = $2 AND g.deleted_at IS NULL AND a.blocked_at IS NULL`,
        [token, receipt.group_id],
      );
      allowed = (member.rowCount ?? 0) > 0;
    }
  }
  if (!allowed) return sendError(res, 403, "forbidden");
  if (!(await sendStoredFile(res, receipt.image_path))) return sendError(res, 404, "not_found");
});

app.get("/files/org-payment-receipts/:id", async (req, res) => {
  const requestId = routeParam(req.params.id);
  if (!isUuid(requestId)) return sendError(res, 404, "not_found");
  const found = await query<{ receipt_image_path: string | null; account_id: string }>(
    `SELECT receipt_image_path, account_id FROM org_payment_requests WHERE id = $1`,
    [requestId],
  );
  const request = found.rows[0];
  if (!request?.receipt_image_path) return sendError(res, 404, "not_found");
  let allowed = await adminFromRequest(req);
  if (!allowed) {
    const org = await orgFromRequest(req);
    allowed = Boolean(org && org.id === request.account_id);
  }
  if (!allowed) return sendError(res, 403, "forbidden");
  if (!(await sendStoredFile(res, request.receipt_image_path))) return sendError(res, 404, "not_found");
});

app.post("/admin/login", authLimit, async (req, res) => {
  const phone = normalizePhone(String(req.body?.phone ?? ""));
  const password = String(req.body?.password ?? "");
  if (!env.adminPhone || !env.adminPassword || phone !== env.adminPhone || password !== env.adminPassword) {
    return sendError(res, 401, "invalid_credentials");
  }
  await issueAdminTokens(res);
  res.json({ ok: true });
});

app.post("/admin/refresh", authLimit, async (req, res) => {
  if (!(await refreshAdminAccess(req, res))) return sendError(res, 401, "unauthorized");
  res.json({ ok: true });
});

app.post("/admin/logout", async (req, res) => {
  await destroyAdminSession(req, res);
  res.json({ ok: true });
});

app.get("/admin/me", async (req, res) => {
  if (!(await adminFromRequest(req))) return sendError(res, 401, "unauthorized");
  if (await adminNeedsUpgrade(req)) await issueAdminTokens(res);
  res.json({ ok: true });
});

app.get("/admin/rooms/:id", requireAdmin, async (req, res) => {
  const roomId = routeParam(req.params.id);
  if (!isUuid(roomId)) return sendError(res, 404, "not_found");
  const room = await roomRecord(roomId);
  if (!room) return sendError(res, 404, "not_found");
  res.set("Cache-Control", "private, no-store");
  res.json({
    ...(await loadRoomDetail(room, null)),
    messages: await loadMessages(room.id),
  });
});

app.get("/admin/overview", requireAdmin, async (_req, res) => {
  const [users, rooms, messages, expenses] = await Promise.all([
    query(`SELECT id, phone, nickname, created_at FROM users ORDER BY created_at DESC`),
    query(
      `SELECT r.id, r.name, r.card_number, r.created_at, r.deleted_at, u.nickname AS owner_nickname, u.phone AS owner_phone
       FROM dong_rooms r JOIN users u ON u.id = r.owner_id ORDER BY r.created_at DESC`,
    ),
    query(
      `SELECT m.id, m.body, m.created_at, m.deleted_at, r.name AS room_name, u.nickname
       FROM dong_messages m
       JOIN dong_rooms r ON r.id = m.room_id
       JOIN users u ON u.id = m.user_id
       ORDER BY m.created_at DESC LIMIT 200`,
    ),
    query(
      `SELECT e.id, e.title, e.amount_rial, e.created_at, r.name AS room_name
       FROM dong_expenses e JOIN dong_rooms r ON r.id = e.room_id
       ORDER BY e.created_at DESC`,
    ),
  ]);
  const receipts = await query(
    `SELECT rec.id, rec.created_at, r.name AS room_name FROM dong_receipts rec
     JOIN dong_rooms r ON r.id = rec.room_id ORDER BY rec.created_at DESC`,
  );
  res.json({
    users: users.rows,
    rooms: rooms.rows,
    messages: messages.rows,
    expenses: expenses.rows,
    receipts: receipts.rows,
  });
});

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const message = error instanceof Error ? error.message : "server_error";
  const code = typeof error === "object" && error && "code" in error ? String((error as { code?: string }).code) : "";
  if (message === "unsupported_type") return sendError(res, 415, message);
  if (code === "LIMIT_FILE_SIZE") return sendError(res, 413, "file_too_large");
  console.error(error);
  sendError(res, 500, "server_error");
});

io.on("connection", (socket) => {
  socket.on("join", (roomId: string) => {
    if (typeof roomId === "string") socket.join(roomId);
  });
});

export default app;

if (!process.env.VERCEL) {
  await ensureUploadDir();
  await ensureSchema();
  const host = process.env.HOST ?? "127.0.0.1";
  httpServer.listen(env.port, host, () => {
    console.log(`dakhl back listening on ${env.port}`);
  });
}
