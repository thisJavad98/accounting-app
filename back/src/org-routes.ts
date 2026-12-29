import { Router, type NextFunction, type Request, type Response } from "express";
import { randomBytes } from "node:crypto";
import { rateLimit } from "express-rate-limit";
import { hasAcceptedTerms } from "./terms.js";
import { hashPassword, userFromRequest, verifyPassword } from "./auth.js";
import { pool, query } from "./db.js";
import { removeUpload, saveUpload, upload } from "./files.js";
import { normalizeCardNumber, normalizePassword, normalizePhone } from "./phone.js";
import { destroyOrgSession, issueOrgTokens, orgFromRequest, refreshOrgAccess, type OrgAccount } from "./org-auth.js";
import { ORG_PLANS, canOrgMessage, effectiveOrgPlan, orgGroupLimit } from "./plans.js";
import { customSplit, equalSplit, type ShareInput } from "./split.js";

type OrgRequest = Request & {
  org?: OrgAccount;
  member?: { id: string; group_id: string; display_name: string; member_token: string };
};

export const orgRouter = Router();
const orgAuthLimit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 40, standardHeaders: true, legacyHeaders: false });
const orgMessageLimit = rateLimit({ windowMs: 10 * 60 * 1000, limit: 120, standardHeaders: true, legacyHeaders: false });
const orgChatLimit = rateLimit({ windowMs: 10 * 60 * 1000, limit: 180, standardHeaders: true, legacyHeaders: false });

function sendError(res: Response, status: number, error: string) {
  res.status(status).json({ error });
}

function param(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function cleanName(input: string, min: number, max: number) {
  const value = input.trim().replace(/\s+/g, " ");
  if (value.length < min || value.length > max) return null;
  return value;
}

function parseRial(value: unknown): { ok: true; value: number } | { ok: false } {
  if (value === undefined || value === null || value === "") return { ok: true, value: 0 };
  const amount = Number(value);
  if (!Number.isInteger(amount) || amount < 0 || amount > 10_000_000_000_000) return { ok: false };
  return { ok: true, value: amount };
}

async function activeGroupCount(accountId: string) {
  const found = await query<{ count: number }>(
    `SELECT count(*)::int AS count FROM org_groups WHERE account_id = $1 AND deleted_at IS NULL`,
    [accountId],
  );
  return found.rows[0]?.count ?? 0;
}

async function accountPayload(account: OrgAccount) {
  const plan = effectiveOrgPlan(account.plan, account.plan_expires_at);
  const groups = await activeGroupCount(account.id);
  return {
    id: account.id,
    cafeName: account.cafe_name,
    phone: account.phone,
    cardNumber: account.card_number,
    plan,
    storedPlan: account.plan,
    planExpiresAt: account.plan_expires_at,
    planStartedAt: account.plan_started_at,
    planNote: account.plan_note,
    blocked: Boolean(account.blocked_at),
    createdAt: account.created_at,
    updatedAt: account.updated_at,
    usage: { groups, limit: orgGroupLimit(plan) },
    features: { messaging: canOrgMessage(plan) },
    prices: { pro: ORG_PLANS.pro.priceToman, max: ORG_PLANS.max.priceToman },
  };
}

type GroupRow = {
  id: string;
  account_id: string;
  name: string;
  total_rial: string | number;
  invite_token: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  receipt_count?: number;
  member_count?: number;
};

function publicGroup(row: GroupRow) {
  return {
    id: row.id,
    name: row.name,
    totalRial: Number(row.total_rial),
    inviteToken: row.invite_token,
    invitePath: `/plus/join/${row.invite_token}`,
    receiptCount: Number(row.receipt_count ?? 0),
    memberCount: Number(row.member_count ?? 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  };
}

async function requireOrg(req: OrgRequest, res: Response, next: NextFunction) {
  const account = await orgFromRequest(req);
  if (!account) return sendError(res, 401, "unauthorized");
  if (account.blocked_at) return sendError(res, 403, "blocked");
  req.org = account;
  next();
}

async function ownedGroup(accountId: string, groupId: string) {
  if (!isUuid(groupId)) return null;
  const found = await query<GroupRow>(
    `SELECT * FROM org_groups WHERE id = $1 AND account_id = $2 AND deleted_at IS NULL`,
    [groupId, accountId],
  );
  return found.rows[0] ?? null;
}

type GroupMessageRow = {
  id: string;
  group_id: string;
  body: string;
  discount_code: string;
  created_at: string;
};

function publicGroupMessage(row: GroupMessageRow) {
  return {
    id: row.id,
    body: row.body,
    discountCode: row.discount_code,
    createdAt: row.created_at,
  };
}

function cleanMessageBody(input: unknown) {
  if (typeof input !== "string") return null;
  const value = input
    .replace(/\r\n/g, "\n")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .trim();
  if (value.length < 1 || value.length > 1000) return null;
  return value;
}

function cleanDiscountCode(input: unknown) {
  if (input === undefined || input === null) return "";
  if (typeof input !== "string") return null;
  const value = input
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .replace(/\s+/g, " ");
  if (value.length > 40) return null;
  return value;
}

function cleanChatBody(input: unknown) {
  if (typeof input !== "string") return null;
  const value = input
    .replace(/\r\n/g, "\n")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .trim();
  if (value.length < 1 || value.length > 500) return null;
  return value;
}

async function loadGroupMessages(groupId: string) {
  const rows = await query<GroupMessageRow>(
    `SELECT id, group_id, body, discount_code, created_at
     FROM org_group_messages
     WHERE group_id = $1
     ORDER BY created_at DESC, id DESC
     LIMIT 200`,
    [groupId],
  );
  return rows.rows.reverse().map(publicGroupMessage);
}

type GroupChatRow = {
  id: string;
  member_id: string;
  display_name: string;
  body: string;
  created_at: string;
};

function publicChatMessage(row: GroupChatRow) {
  return {
    id: row.id,
    memberId: row.member_id,
    displayName: row.display_name,
    body: row.body,
    createdAt: row.created_at,
  };
}

async function loadGroupChat(groupId: string) {
  const rows = await query<GroupChatRow>(
    `SELECT c.id, c.member_id, m.display_name, c.body, c.created_at
     FROM org_group_chat_messages c
     JOIN org_members m ON m.id = c.member_id
     WHERE c.group_id = $1
     ORDER BY c.created_at DESC, c.id DESC
     LIMIT 200`,
    [groupId],
  );
  return rows.rows.reverse().map(publicChatMessage);
}

async function loadGroupDetail(groupId: string) {
  const [receipts, members, messages] = await Promise.all([
    query<{ id: string; created_at: string }>(
      `SELECT id, created_at FROM org_receipts WHERE group_id = $1 ORDER BY created_at DESC`,
      [groupId],
    ),
    query<{
      id: string;
      display_name: string;
      joined_at: string;
      amount_rial: string | number | null;
      paid: boolean | null;
      paid_at: string | null;
    }>(
      `SELECT m.id, m.display_name, m.joined_at, s.amount_rial, s.paid, s.paid_at
       FROM org_members m
       LEFT JOIN org_shares s ON s.group_id = m.group_id AND s.member_id = m.id
       WHERE m.group_id = $1
       ORDER BY m.joined_at`,
      [groupId],
    ),
    loadGroupMessages(groupId),
  ]);
  const mappedMembers = members.rows.map((row) => ({
    id: row.id,
    displayName: row.display_name,
    joinedAt: row.joined_at,
    amountRial: row.amount_rial === null ? null : Number(row.amount_rial),
    paid: Boolean(row.paid),
    paidAt: row.paid_at,
  }));
  return {
    receipts: receipts.rows.map((row) => ({ id: row.id, createdAt: row.created_at })),
    members: mappedMembers,
    split: mappedMembers.some((member) => member.amountRial !== null),
    messages,
  };
}

async function loadMemberGroup(groupId: string, memberId: string, req: Request) {
  const groupFound = await query<{
    id: string;
    name: string;
    total_rial: string | number;
    created_at: string;
    invite_token: string;
    cafe_name: string;
    card_number: string | null;
  }>(
    `SELECT g.id, g.name, g.total_rial, g.created_at, g.invite_token, a.cafe_name, a.card_number
     FROM org_groups g JOIN org_accounts a ON a.id = g.account_id
     WHERE g.id = $1 AND g.deleted_at IS NULL AND a.blocked_at IS NULL`,
    [groupId],
  );
  const group = groupFound.rows[0];
  if (!group) return null;
  const user = await userFromRequest(req);
  const [detail, chat] = await Promise.all([
    loadGroupDetail(groupId),
    user && hasAcceptedTerms(user) ? loadGroupChat(groupId) : [],
  ]);
  return {
    group: {
      id: group.id,
      name: group.name,
      cafeName: group.cafe_name,
      cardNumber: group.card_number,
      totalRial: Number(group.total_rial),
      createdAt: group.created_at,
    },
    receipts: detail.receipts,
    members: detail.members,
    split: detail.split,
    messages: detail.messages,
    chat,
    me: { memberId: memberId },
  };
}

async function requireMember(req: OrgRequest, res: Response, next: NextFunction) {
  const raw = req.headers["x-org-member-token"];
  const token = Array.isArray(raw) ? raw[0] : raw;
  if (!token || typeof token !== "string") return sendError(res, 401, "unauthorized");
  const found = await query<{ id: string; group_id: string; display_name: string; member_token: string }>(
    `SELECT m.id, m.group_id, m.display_name, m.member_token
     FROM org_members m
     JOIN org_groups g ON g.id = m.group_id
     JOIN org_accounts a ON a.id = g.account_id
     WHERE m.member_token = $1 AND g.deleted_at IS NULL AND a.blocked_at IS NULL`,
    [token],
  );
  const member = found.rows[0];
  if (!member) return sendError(res, 401, "unauthorized");
  req.member = member;
  next();
}

function memberNotFound(res: Response) {
  return sendError(res, 404, "not_found");
}

/* ------------------------------- Auth ------------------------------- */

orgRouter.post("/auth/signup", orgAuthLimit, async (req, res) => {
  const cafeName = cleanName(String(req.body?.cafeName ?? ""), 2, 60);
  const phone = normalizePhone(String(req.body?.phone ?? ""));
  const password = normalizePassword(String(req.body?.password ?? ""));
  if (!cafeName || !phone || !password) return sendError(res, 400, "invalid_input");
  try {
    const created = await query<OrgAccount>(
      `INSERT INTO org_accounts (cafe_name, phone, password_hash) VALUES ($1, $2, $3)
       RETURNING id, cafe_name, phone, card_number, plan, plan_note, plan_started_at, plan_expires_at, blocked_at, created_at, updated_at`,
      [cafeName, phone, await hashPassword(password)],
    );
    const account = created.rows[0];
    await issueOrgTokens(res, account.id);
    res.status(201).json({ account: await accountPayload(account) });
  } catch (error) {
    if ((error as { code?: string }).code === "23505") return sendError(res, 409, "phone_taken");
    throw error;
  }
});

orgRouter.post("/auth/login", orgAuthLimit, async (req, res) => {
  const phone = normalizePhone(String(req.body?.phone ?? ""));
  const password = String(req.body?.password ?? "");
  if (!phone || !password) return sendError(res, 400, "invalid_input");
  const found = await query<OrgAccount & { password_hash: string }>(
    `SELECT id, cafe_name, phone, card_number, password_hash, plan, plan_note, plan_started_at, plan_expires_at, blocked_at, created_at, updated_at
     FROM org_accounts WHERE phone = $1`,
    [phone],
  );
  const account = found.rows[0];
  if (!account || !(await verifyPassword(password, account.password_hash))) {
    return sendError(res, 401, "invalid_credentials");
  }
  if (account.blocked_at) return sendError(res, 403, "blocked");
  await issueOrgTokens(res, account.id);
  res.json({ account: await accountPayload(account) });
});

orgRouter.post("/auth/refresh", orgAuthLimit, async (req, res) => {
  const account = await refreshOrgAccess(req, res);
  if (!account) return sendError(res, 401, "unauthorized");
  if (account.blocked_at) return sendError(res, 403, "blocked");
  res.json({ account: await accountPayload(account) });
});

orgRouter.post("/auth/logout", async (req, res) => {
  await destroyOrgSession(req, res);
  res.json({ ok: true });
});

orgRouter.get("/auth/me", async (req, res) => {
  const account = await orgFromRequest(req);
  if (!account) return sendError(res, 401, "unauthorized");
  if (account.blocked_at) return sendError(res, 403, "blocked");
  res.set("Cache-Control", "private, no-store").json({ account: await accountPayload(account) });
});

orgRouter.patch("/auth/me", requireOrg, async (req: OrgRequest, res) => {
  const account = req.org!;
  let cafeName = account.cafe_name;
  if (req.body?.cafeName !== undefined) {
    const nextName = cleanName(String(req.body.cafeName), 2, 60);
    if (!nextName) return sendError(res, 400, "invalid_input");
    cafeName = nextName;
  }
  let cardNumber = account.card_number;
  if (req.body?.cardNumber !== undefined) {
    const raw = req.body.cardNumber === null ? "" : String(req.body.cardNumber).trim();
    if (!raw) {
      cardNumber = null;
    } else {
      const normalized = normalizeCardNumber(raw);
      if (!normalized) return sendError(res, 400, "invalid_input");
      cardNumber = normalized;
    }
  }
  const updated = await query<OrgAccount>(
    `UPDATE org_accounts SET cafe_name = $1, card_number = $2, updated_at = now() WHERE id = $3
     RETURNING id, cafe_name, phone, card_number, plan, plan_note, plan_started_at, plan_expires_at, blocked_at, created_at, updated_at`,
    [cafeName, cardNumber, account.id],
  );
  res.json({ account: await accountPayload(updated.rows[0]) });
});

/* ------------------------------ Groups ------------------------------ */

orgRouter.get("/groups", requireOrg, async (req: OrgRequest, res) => {
  const account = req.org!;
  const rows = await query<GroupRow>(
    `SELECT g.id, g.account_id, g.name, g.total_rial, g.invite_token, g.created_at, g.updated_at, g.deleted_at,
            (SELECT count(*)::int FROM org_receipts r WHERE r.group_id = g.id) AS receipt_count,
            (SELECT count(*)::int FROM org_members m WHERE m.group_id = g.id) AS member_count
     FROM org_groups g
     WHERE g.account_id = $1 AND g.deleted_at IS NULL
     ORDER BY g.created_at DESC`,
    [account.id],
  );
  res.set("Cache-Control", "private, no-store").json({
    groups: rows.rows.map(publicGroup),
    account: await accountPayload(account),
  });
});

orgRouter.post("/groups", requireOrg, async (req: OrgRequest, res) => {
  const account = req.org!;
  const rawName = typeof req.body?.name === "string" ? req.body.name : "";
  const name = rawName.trim() ? cleanName(rawName, 2, 60) : account.cafe_name;
  if (!name) return sendError(res, 400, "invalid_input");
  const total = parseRial(req.body?.totalRial);
  if (!total.ok) return sendError(res, 400, "invalid_amount");
  const totalRial = total.value;
  const plan = effectiveOrgPlan(account.plan, account.plan_expires_at);
  const limit = orgGroupLimit(plan);
  const used = await activeGroupCount(account.id);
  if (limit !== null && used >= limit) return sendError(res, 409, "group_limit");
  const invite = randomBytes(18).toString("hex");
  const created = await query<GroupRow>(
    `INSERT INTO org_groups (account_id, name, total_rial, invite_token) VALUES ($1, $2, $3, $4) RETURNING *`,
    [account.id, name, totalRial, invite],
  );
  res.status(201).json({ group: publicGroup(created.rows[0]) });
});

orgRouter.get("/groups/:id", requireOrg, async (req: OrgRequest, res) => {
  const group = await ownedGroup(req.org!.id, param(req.params.id));
  if (!group) return sendError(res, 404, "not_found");
  const plan = effectiveOrgPlan(req.org!.plan, req.org!.plan_expires_at);
  res.set("Cache-Control", "private, no-store").json({
    group: publicGroup({ ...group, receipt_count: undefined, member_count: undefined }),
    canMessage: canOrgMessage(plan),
    ...(await loadGroupDetail(group.id)),
  });
});

orgRouter.patch("/groups/:id", requireOrg, async (req: OrgRequest, res) => {
  const group = await ownedGroup(req.org!.id, param(req.params.id));
  if (!group) return sendError(res, 404, "not_found");
  const nextName = req.body?.name !== undefined ? cleanName(String(req.body.name), 2, 60) : group.name;
  if (!nextName) return sendError(res, 400, "invalid_input");
  let nextTotal = Number(group.total_rial);
  let totalChanged = false;
  if (req.body?.totalRial !== undefined) {
    const parsed = parseRial(req.body.totalRial);
    if (!parsed.ok) return sendError(res, 400, "invalid_amount");
    totalChanged = parsed.value !== nextTotal;
    nextTotal = parsed.value;
  }
  const updated = await query<GroupRow>(
    `UPDATE org_groups SET name = $1, total_rial = $2, updated_at = now() WHERE id = $3 RETURNING *`,
    [nextName, nextTotal, group.id],
  );
  if (totalChanged) await query(`DELETE FROM org_shares WHERE group_id = $1`, [group.id]);
  res.json({ group: publicGroup(updated.rows[0]), splitReset: totalChanged });
});

orgRouter.delete("/groups/:id", requireOrg, async (req: OrgRequest, res) => {
  const group = await ownedGroup(req.org!.id, param(req.params.id));
  if (!group) return sendError(res, 404, "not_found");
  await query(`UPDATE org_groups SET deleted_at = now(), updated_at = now() WHERE id = $1`, [group.id]);
  res.json({ ok: true });
});

orgRouter.post("/groups/:id/receipts", requireOrg, upload.single("image"), async (req: OrgRequest, res) => {
  const group = await ownedGroup(req.org!.id, param(req.params.id));
  if (!group) return sendError(res, 404, "not_found");
  if (!req.file) return sendError(res, 400, "invalid_input");
  const count = await query<{ count: number }>(
    `SELECT count(*)::int AS count FROM org_receipts WHERE group_id = $1`,
    [group.id],
  );
  if ((count.rows[0]?.count ?? 0) >= 12) return sendError(res, 409, "receipt_limit");
  const filename = await saveUpload(req.file);
  const created = await query<{ id: string; created_at: string }>(
    `INSERT INTO org_receipts (group_id, image_path) VALUES ($1, $2) RETURNING id, created_at`,
    [group.id, filename],
  );
  await query(`UPDATE org_groups SET updated_at = now() WHERE id = $1`, [group.id]);
  res.status(201).json({ receipt: created.rows[0] });
});

orgRouter.delete("/groups/:id/receipts/:receiptId", requireOrg, async (req: OrgRequest, res) => {
  const group = await ownedGroup(req.org!.id, param(req.params.id));
  if (!group) return sendError(res, 404, "not_found");
  const receiptId = param(req.params.receiptId);
  if (!isUuid(receiptId)) return sendError(res, 404, "not_found");
  const deleted = await query<{ image_path: string }>(
    `DELETE FROM org_receipts WHERE id = $1 AND group_id = $2 RETURNING image_path`,
    [receiptId, group.id],
  );
  if (!deleted.rows[0]) return sendError(res, 404, "not_found");
  await removeUpload(deleted.rows[0].image_path);
  res.json({ ok: true });
});

orgRouter.delete("/groups/:id/members/:memberId", requireOrg, async (req: OrgRequest, res) => {
  const group = await ownedGroup(req.org!.id, param(req.params.id));
  if (!group) return sendError(res, 404, "not_found");
  const memberId = param(req.params.memberId);
  if (!isUuid(memberId)) return sendError(res, 404, "not_found");
  const deleted = await query(`DELETE FROM org_members WHERE id = $1 AND group_id = $2 RETURNING id`, [memberId, group.id]);
  if (!deleted.rows[0]) return sendError(res, 404, "not_found");
  res.json({ ok: true });
});

orgRouter.post("/groups/:id/messages", requireOrg, orgMessageLimit, async (req: OrgRequest, res) => {
  const account = req.org!;
  const group = await ownedGroup(account.id, param(req.params.id));
  if (!group) return sendError(res, 404, "not_found");
  const plan = effectiveOrgPlan(account.plan, account.plan_expires_at);
  if (!canOrgMessage(plan)) return sendError(res, 403, "plan_required");
  const body = cleanMessageBody(req.body?.body);
  if (!body) return sendError(res, 400, "invalid_input");
  const discountCode = cleanDiscountCode(req.body?.discountCode);
  if (discountCode === null) return sendError(res, 400, "invalid_input");
  const created = await query<GroupMessageRow>(
    `INSERT INTO org_group_messages (group_id, account_id, body, discount_code)
     VALUES ($1, $2, $3, $4)
     RETURNING id, group_id, body, discount_code, created_at`,
    [group.id, account.id, body, discountCode],
  );
  await query(`UPDATE org_groups SET updated_at = now() WHERE id = $1`, [group.id]);
  res.status(201).json({ message: publicGroupMessage(created.rows[0]) });
});

/* --------------------------- Payment requests --------------------------- */

orgRouter.get("/payment-requests", requireOrg, async (req: OrgRequest, res) => {
  const rows = await query<{
    id: string;
    plan: string;
    amount_toman: number;
    note: string;
    receipt_image_path: string | null;
    status: string;
    admin_note: string;
    created_at: string;
    reviewed_at: string | null;
  }>(
    `SELECT id, plan, amount_toman, note, receipt_image_path, status, admin_note, created_at, reviewed_at
     FROM org_payment_requests WHERE account_id = $1 ORDER BY created_at DESC`,
    [req.org!.id],
  );
  res.set("Cache-Control", "private, no-store").json({
    requests: rows.rows.map((row) => ({
      id: row.id,
      plan: row.plan,
      amountToman: row.amount_toman,
      note: row.note,
      hasReceipt: Boolean(row.receipt_image_path),
      status: row.status,
      adminNote: row.admin_note,
      createdAt: row.created_at,
      reviewedAt: row.reviewed_at,
    })),
  });
});

orgRouter.post("/payment-requests", requireOrg, upload.single("image"), async (req: OrgRequest, res) => {
  const plan: unknown = req.body?.plan;
  if (plan !== "pro" && plan !== "max") return sendError(res, 400, "invalid_plan");
  const note = String(req.body?.note ?? "").trim().slice(0, 300);
  const image = req.file ? await saveUpload(req.file) : null;
  const created = await query<{ id: string; status: string; created_at: string }>(
    `INSERT INTO org_payment_requests (account_id, plan, amount_toman, note, receipt_image_path)
     VALUES ($1, $2, $3, $4, $5) RETURNING id, status, created_at`,
    [req.org!.id, plan, ORG_PLANS[plan].priceToman, note, image],
  );
  res.status(201).json({
    request: {
      id: created.rows[0].id,
      plan,
      amountToman: ORG_PLANS[plan].priceToman,
      note,
      hasReceipt: Boolean(image),
      status: created.rows[0].status,
      adminNote: "",
      createdAt: created.rows[0].created_at,
      reviewedAt: null,
    },
  });
});

/* --------------------------- Public invites --------------------------- */

orgRouter.get("/invites/:token", async (req, res) => {
  const found = await query<{
    id: string;
    name: string;
    total_rial: string | number;
    created_at: string;
    cafe_name: string;
    blocked_at: string | null;
    receipt_count: number;
    member_count: number;
  }>(
    `SELECT g.id, g.name, g.total_rial, g.created_at, a.cafe_name, a.blocked_at,
            (SELECT count(*)::int FROM org_receipts r WHERE r.group_id = g.id) AS receipt_count,
            (SELECT count(*)::int FROM org_members m WHERE m.group_id = g.id) AS member_count
     FROM org_groups g JOIN org_accounts a ON a.id = g.account_id
     WHERE g.invite_token = $1 AND g.deleted_at IS NULL`,
    [param(req.params.token)],
  );
  const row = found.rows[0];
  if (!row || row.blocked_at) return sendError(res, 404, "not_found");
  res.set("Cache-Control", "private, no-store").json({
    invite: {
      groupId: row.id,
      groupName: row.name,
      cafeName: row.cafe_name,
      totalRial: Number(row.total_rial),
      receiptCount: row.receipt_count,
      memberCount: row.member_count,
      createdAt: row.created_at,
    },
  });
});

orgRouter.post("/invites/:token/join", async (req, res) => {
  const user = await userFromRequest(req);
  if (!user && req.body?.name === undefined) return sendError(res, 401, "login_required");
  const displayName = user?.nickname ?? cleanName(String(req.body?.name ?? ""), 2, 40);
  if (!displayName) return sendError(res, 400, "invalid_input");
  const found = await query<{ id: string; member_count: number }>(
    `SELECT g.id,
            (SELECT count(*)::int FROM org_members m WHERE m.group_id = g.id) AS member_count
     FROM org_groups g JOIN org_accounts a ON a.id = g.account_id
     WHERE g.invite_token = $1 AND g.deleted_at IS NULL AND a.blocked_at IS NULL`,
    [param(req.params.token)],
  );
  const group = found.rows[0];
  if (!group) return sendError(res, 404, "not_found");
  if (group.member_count >= 40) return sendError(res, 409, "group_full");
  const token = randomBytes(24).toString("hex");
  const created = await query<{ id: string }>(
    `INSERT INTO org_members (group_id, display_name, member_token) VALUES ($1, $2, $3) RETURNING id`,
    [group.id, displayName, token],
  );
  res.status(201).json({ groupId: group.id, memberId: created.rows[0].id, memberToken: token });
});

/* --------------------------- Customer member --------------------------- */

// One capability per membership. Batch size limits query cost, not the number of groups.
orgRouter.post("/member/groups", async (req, res) => {
  const tokens: unknown = req.body?.tokens;
  if (!Array.isArray(tokens) || !tokens.length || tokens.length > 100 ||
      !tokens.every((token) => typeof token === "string" && /^[a-f0-9]{48}$/.test(token))) {
    return sendError(res, 400, "invalid_input");
  }
  const result = await query(
    `SELECT g.id, g.name, a.cafe_name AS "cafeName", m.joined_at AS "joinedAt",
            (SELECT count(*)::int FROM org_members other WHERE other.group_id = g.id) AS "memberCount"
     FROM org_members m
     JOIN org_groups g ON g.id = m.group_id
     JOIN org_accounts a ON a.id = g.account_id
     WHERE m.member_token = ANY($1::text[]) AND g.deleted_at IS NULL AND a.blocked_at IS NULL`,
    [tokens],
  );
  res.set("Cache-Control", "private, no-store").json({ groups: result.rows });
});

orgRouter.get("/member/groups/:id", requireMember, async (req: OrgRequest, res) => {
  const id = param(req.params.id);
  if (req.member!.group_id !== id) return sendError(res, 403, "forbidden");
  const detail = await loadMemberGroup(id, req.member!.id, req);
  if (!detail) return sendError(res, 404, "not_found");
  res.set("Cache-Control", "private, no-store").json(detail);
});

orgRouter.post("/member/groups/:id/chat", requireMember, orgChatLimit, async (req: OrgRequest, res) => {
  const id = param(req.params.id);
  if (req.member!.group_id !== id) return sendError(res, 403, "forbidden");
  const user = await userFromRequest(req);
  if (!user) return sendError(res, 401, "login_required");
  if (!hasAcceptedTerms(user)) return sendError(res, 403, "terms_required");
  const body = cleanChatBody(req.body?.body);
  if (!body) return sendError(res, 400, "invalid_input");
  const created = await query<{ id: string; body: string; created_at: string }>(
    `INSERT INTO org_group_chat_messages (group_id, member_id, body)
     VALUES ($1, $2, $3)
     RETURNING id, body, created_at`,
    [id, req.member!.id, body],
  );
  res.status(201).json({
    message: {
      id: created.rows[0].id,
      memberId: req.member!.id,
      displayName: req.member!.display_name,
      body: created.rows[0].body,
      createdAt: created.rows[0].created_at,
    },
  });
});

orgRouter.post("/member/groups/:id/split", requireMember, async (req: OrgRequest, res) => {
  const id = param(req.params.id);
  if (req.member!.group_id !== id) return sendError(res, 403, "forbidden");
  const groupFound = await query<{ id: string; total_rial: string | number }>(
    `SELECT g.id, g.total_rial FROM org_groups g
     JOIN org_accounts a ON a.id = g.account_id
     WHERE g.id = $1 AND g.deleted_at IS NULL AND a.blocked_at IS NULL`,
    [id],
  );
  const group = groupFound.rows[0];
  if (!group) return sendError(res, 404, "not_found");
  const total = Number(group.total_rial);
  const members = await query<{ id: string }>(`SELECT id FROM org_members WHERE group_id = $1`, [id]);
  const memberIds = members.rows.map((row) => row.id);
  let shares: ShareInput[];
  try {
    if (req.body?.mode === "equal") {
      shares = equalSplit(total, memberIds);
    } else if (Array.isArray(req.body?.shares)) {
      const input = (req.body.shares as unknown[]).map((item) => {
        const share = item as { memberId?: unknown; amountRial?: unknown };
        if (typeof share.memberId !== "string") throw new Error("invalid_share");
        return { userId: share.memberId, amountRial: Number(share.amountRial) };
      });
      if (input.some((share) => !memberIds.includes(share.userId))) throw new Error("invalid_share");
      shares = customSplit(total, input);
    } else {
      return sendError(res, 400, "invalid_input");
    }
  } catch (error) {
    return sendError(res, 400, error instanceof Error ? error.message : "invalid_input");
  }
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`DELETE FROM org_shares WHERE group_id = $1`, [group.id]);
    for (const share of shares) {
      await client.query(
        `INSERT INTO org_shares (group_id, member_id, amount_rial) VALUES ($1, $2, $3)`,
        [group.id, share.userId, share.amountRial],
      );
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  const detail = await loadMemberGroup(id, req.member!.id, req);
  if (!detail) return sendError(res, 404, "not_found");
  res.json(detail);
});

orgRouter.patch("/member/groups/:id/shares/:memberId", requireMember, async (req: OrgRequest, res) => {
  const id = param(req.params.id);
  if (req.member!.group_id !== id) return sendError(res, 403, "forbidden");
  const memberId = param(req.params.memberId);
  if (!isUuid(memberId)) return memberNotFound(res);
  const paid = Boolean(req.body?.paid);
  const updated = await query<{ member_id: string; amount_rial: string | number; paid: boolean; paid_at: string | null }>(
    `UPDATE org_shares
     SET paid = $1, paid_at = CASE WHEN $1 THEN now() ELSE NULL END, updated_at = now()
     WHERE group_id = $2 AND member_id = $3
     RETURNING member_id, amount_rial, paid, paid_at`,
    [paid, id, memberId],
  );
  const row = updated.rows[0];
  if (!row) return sendError(res, 404, "not_found");
  res.json({
    share: {
      memberId: row.member_id,
      amountRial: Number(row.amount_rial),
      paid: row.paid,
      paidAt: row.paid_at,
    },
  });
});

export default orgRouter;
