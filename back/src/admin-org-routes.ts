import { Router, type NextFunction, type Request, type Response } from "express";
import { adminFromRequest } from "./auth.js";
import { query } from "./db.js";
import { removeUpload } from "./files.js";
import { revokeAllOrgSessions } from "./org-auth.js";
import { ORG_PLANS, activationExpiry, effectiveOrgPlan, isOrgPlanId, orgGroupLimit, type OrgPlanId } from "./plans.js";

export const adminOrgRouter = Router();

function sendError(res: Response, status: number, error: string) {
  res.status(status).json({ error });
}

function param(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

async function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!(await adminFromRequest(req))) return sendError(res, 401, "unauthorized");
  next();
}

adminOrgRouter.use(requireAdmin);

type AccountRow = {
  id: string;
  cafe_name: string;
  phone: string;
  plan: OrgPlanId;
  plan_note: string | null;
  plan_started_at: string | null;
  plan_expires_at: string | null;
  blocked_at: string | null;
  created_at: string;
  updated_at: string;
};

async function loadAccount(accountId: string) {
  const found = await query<AccountRow>(
    `SELECT id, cafe_name, phone, plan, plan_note, plan_started_at, plan_expires_at, blocked_at, created_at, updated_at
     FROM org_accounts WHERE id = $1`,
    [accountId],
  );
  return found.rows[0] ?? null;
}

function publicAccount(account: AccountRow, groups = 0) {
  const effective = effectiveOrgPlan(account.plan, account.plan_expires_at);
  return {
    id: account.id,
    cafeName: account.cafe_name,
    phone: account.phone,
    plan: effective,
    storedPlan: account.plan,
    planNote: account.plan_note,
    planStartedAt: account.plan_started_at,
    planExpiresAt: account.plan_expires_at,
    blocked: Boolean(account.blocked_at),
    createdAt: account.created_at,
    updatedAt: account.updated_at,
    groups,
    limit: orgGroupLimit(effective),
  };
}

function parseDuration(value: unknown): number | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "permanent") return null;
  const days = Number(value);
  if (!Number.isInteger(days) || days <= 0 || days > 3650) throw new Error("invalid_duration");
  return days;
}

async function activatePlan(account: AccountRow, plan: OrgPlanId, durationDays: number | null | undefined, note?: string) {
  const currentExpiry = account.plan === plan ? account.plan_expires_at : null;
  const expires = activationExpiry(plan, currentExpiry, durationDays);
  const updated = await query<AccountRow>(
    `UPDATE org_accounts
     SET plan = $1,
         plan_started_at = CASE WHEN $2 THEN coalesce(plan_started_at, now()) ELSE now() END,
         plan_expires_at = $3,
         plan_note = coalesce($4, plan_note),
         updated_at = now()
     WHERE id = $5
     RETURNING id, cafe_name, phone, plan, plan_note, plan_started_at, plan_expires_at, blocked_at, created_at, updated_at`,
    [plan, account.plan === plan, expires, note === undefined ? null : note.slice(0, 300), account.id],
  );
  return updated.rows[0];
}

adminOrgRouter.get("/overview", async (_req, res) => {
  const [accounts, groups, requests] = await Promise.all([
    query<AccountRow & { groups_count: number; total_groups: number; pending_requests: number }>(
      `SELECT a.id, a.cafe_name, a.phone, a.plan, a.plan_note, a.plan_started_at, a.plan_expires_at,
              a.blocked_at, a.created_at, a.updated_at,
              (SELECT count(*)::int FROM org_groups g WHERE g.account_id = a.id AND g.deleted_at IS NULL) AS groups_count,
              (SELECT count(*)::int FROM org_groups g WHERE g.account_id = a.id) AS total_groups,
              (SELECT count(*)::int FROM org_payment_requests p WHERE p.account_id = a.id AND p.status = 'pending') AS pending_requests
       FROM org_accounts a ORDER BY a.created_at DESC`,
    ),
    query<{
      id: string;
      name: string;
      account_id: string;
      cafe_name: string;
      phone: string;
      total_rial: string | number;
      invite_token: string;
      created_at: string;
      deleted_at: string | null;
      receipt_count: number;
      member_count: number;
      split_count: number;
    }>(
      `SELECT g.id, g.name, g.account_id, a.cafe_name, a.phone, g.total_rial, g.invite_token,
              g.created_at, g.deleted_at,
              (SELECT count(*)::int FROM org_receipts r WHERE r.group_id = g.id) AS receipt_count,
              (SELECT count(*)::int FROM org_members m WHERE m.group_id = g.id) AS member_count,
              (SELECT count(*)::int FROM org_shares s WHERE s.group_id = g.id) AS split_count
       FROM org_groups g JOIN org_accounts a ON a.id = g.account_id
       ORDER BY g.created_at DESC`,
    ),
    query<{
      id: string;
      account_id: string;
      cafe_name: string;
      phone: string;
      plan: string;
      amount_toman: number;
      note: string;
      receipt_image_path: string | null;
      status: string;
      admin_note: string;
      created_at: string;
      reviewed_at: string | null;
    }>(
      `SELECT p.id, p.account_id, a.cafe_name, a.phone, p.plan, p.amount_toman, p.note,
              p.receipt_image_path, p.status, p.admin_note, p.created_at, p.reviewed_at
       FROM org_payment_requests p JOIN org_accounts a ON a.id = p.account_id
       ORDER BY (p.status = 'pending') DESC, p.created_at DESC
       LIMIT 300`,
    ),
  ]);

  const approvedRevenue = requests.rows
    .filter((row) => row.status === "approved")
    .reduce((sum, row) => sum + row.amount_toman, 0);
  const pendingCount = requests.rows.filter((row) => row.status === "pending").length;

  res.set("Cache-Control", "private, no-store").json({
    accounts: accounts.rows.map((row) => ({
      ...publicAccount(row, row.groups_count),
      totalGroups: row.total_groups,
      pendingRequests: row.pending_requests,
    })),
    groups: groups.rows.map((row) => ({
      id: row.id,
      name: row.name,
      accountId: row.account_id,
      cafeName: row.cafe_name,
      phone: row.phone,
      totalRial: Number(row.total_rial),
      inviteToken: row.invite_token,
      createdAt: row.created_at,
      deletedAt: row.deleted_at,
      receiptCount: row.receipt_count,
      memberCount: row.member_count,
      splitCount: row.split_count,
    })),
    paymentRequests: requests.rows.map((row) => ({
      id: row.id,
      accountId: row.account_id,
      cafeName: row.cafe_name,
      phone: row.phone,
      plan: row.plan,
      amountToman: row.amount_toman,
      note: row.note,
      hasReceipt: Boolean(row.receipt_image_path),
      status: row.status,
      adminNote: row.admin_note,
      createdAt: row.created_at,
      reviewedAt: row.reviewed_at,
    })),
    stats: {
      accounts: accounts.rows.length,
      activeGroups: groups.rows.filter((row) => !row.deleted_at).length,
      totalGroups: groups.rows.length,
      receipts: groups.rows.reduce((sum, row) => sum + row.receipt_count, 0),
      pendingRequests: pendingCount,
      approvedRevenueToman: approvedRevenue,
      plans: {
        free: accounts.rows.filter((row) => effectiveOrgPlan(row.plan, row.plan_expires_at) === "free").length,
        pro: accounts.rows.filter((row) => effectiveOrgPlan(row.plan, row.plan_expires_at) === "pro").length,
        max: accounts.rows.filter((row) => effectiveOrgPlan(row.plan, row.plan_expires_at) === "max").length,
      },
    },
  });
});

adminOrgRouter.get("/groups/:id", async (req, res) => {
  const groupId = param(req.params.id);
  if (!isUuid(groupId)) return sendError(res, 404, "not_found");
  const found = await query<{
    id: string;
    name: string;
    account_id: string;
    cafe_name: string;
    phone: string;
    total_rial: string | number;
    invite_token: string;
    created_at: string;
    updated_at: string;
    deleted_at: string | null;
  }>(
    `SELECT g.id, g.name, g.account_id, a.cafe_name, a.phone, g.total_rial, g.invite_token,
            g.created_at, g.updated_at, g.deleted_at
     FROM org_groups g JOIN org_accounts a ON a.id = g.account_id
     WHERE g.id = $1`,
    [groupId],
  );
  const group = found.rows[0];
  if (!group) return sendError(res, 404, "not_found");
  const [receipts, members] = await Promise.all([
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
       WHERE m.group_id = $1 ORDER BY m.joined_at`,
      [groupId],
    ),
  ]);
  res.set("Cache-Control", "private, no-store").json({
    group: {
      id: group.id,
      name: group.name,
      accountId: group.account_id,
      cafeName: group.cafe_name,
      phone: group.phone,
      totalRial: Number(group.total_rial),
      inviteToken: group.invite_token,
      createdAt: group.created_at,
      updatedAt: group.updated_at,
      deletedAt: group.deleted_at,
    },
    receipts: receipts.rows.map((row) => ({ id: row.id, createdAt: row.created_at })),
    members: members.rows.map((row) => ({
      id: row.id,
      displayName: row.display_name,
      joinedAt: row.joined_at,
      amountRial: row.amount_rial === null ? null : Number(row.amount_rial),
      paid: Boolean(row.paid),
      paidAt: row.paid_at,
    })),
  });
});

adminOrgRouter.delete("/groups/:id", async (req, res) => {
  const groupId = param(req.params.id);
  if (!isUuid(groupId)) return sendError(res, 404, "not_found");
  const updated = await query(
    `UPDATE org_groups SET deleted_at = coalesce(deleted_at, now()), updated_at = now() WHERE id = $1 RETURNING id`,
    [groupId],
  );
  if (!updated.rows[0]) return sendError(res, 404, "not_found");
  res.json({ ok: true });
});

adminOrgRouter.post("/accounts/:id/plan", async (req, res) => {
  const accountId = param(req.params.id);
  if (!isUuid(accountId)) return sendError(res, 404, "not_found");
  const plan = req.body?.plan;
  if (!isOrgPlanId(plan)) return sendError(res, 400, "invalid_plan");
  let durationDays: number | null | undefined;
  try {
    durationDays = parseDuration(req.body?.durationDays);
  } catch {
    return sendError(res, 400, "invalid_duration");
  }
  const account = await loadAccount(accountId);
  if (!account) return sendError(res, 404, "not_found");
  const note = typeof req.body?.note === "string" ? req.body.note.trim() : undefined;
  const updated = await activatePlan(account, plan, durationDays, note);
  const count = await query<{ count: number }>(
    `SELECT count(*)::int AS count FROM org_groups WHERE account_id = $1 AND deleted_at IS NULL`,
    [accountId],
  );
  res.json({ account: publicAccount(updated, count.rows[0]?.count ?? 0) });
});

adminOrgRouter.patch("/accounts/:id", async (req, res) => {
  const accountId = param(req.params.id);
  if (!isUuid(accountId)) return sendError(res, 404, "not_found");
  const account = await loadAccount(accountId);
  if (!account) return sendError(res, 404, "not_found");
  let cafeName = account.cafe_name;
  if (req.body?.cafeName !== undefined) {
    const value = String(req.body.cafeName).trim().replace(/\s+/g, " ");
    if (value.length < 2 || value.length > 60) return sendError(res, 400, "invalid_input");
    cafeName = value;
  }
  let blockedAt = account.blocked_at;
  if (req.body?.blocked !== undefined) blockedAt = req.body.blocked ? (account.blocked_at ?? new Date().toISOString()) : null;
  const updated = await query<AccountRow>(
    `UPDATE org_accounts SET cafe_name = $1, blocked_at = $2, updated_at = now() WHERE id = $3
     RETURNING id, cafe_name, phone, plan, plan_note, plan_started_at, plan_expires_at, blocked_at, created_at, updated_at`,
    [cafeName, blockedAt, accountId],
  );
  if (req.body?.blocked === true || req.body?.revokeSessions === true) await revokeAllOrgSessions(accountId);
  const count = await query<{ count: number }>(
    `SELECT count(*)::int AS count FROM org_groups WHERE account_id = $1 AND deleted_at IS NULL`,
    [accountId],
  );
  res.json({ account: publicAccount(updated.rows[0], count.rows[0]?.count ?? 0) });
});

adminOrgRouter.delete("/accounts/:id", async (req, res) => {
  const accountId = param(req.params.id);
  if (!isUuid(accountId)) return sendError(res, 404, "not_found");
  const account = await loadAccount(accountId);
  if (!account) return sendError(res, 404, "not_found");
  const files = await query<{ image_path: string }>(
    `SELECT r.image_path FROM org_receipts r
     JOIN org_groups g ON g.id = r.group_id
     WHERE g.account_id = $1
     UNION
     SELECT p.receipt_image_path AS image_path FROM org_payment_requests p
     WHERE p.account_id = $1 AND p.receipt_image_path IS NOT NULL`,
    [accountId],
  );
  await query(`DELETE FROM org_accounts WHERE id = $1`, [accountId]);
  await Promise.all(files.rows.map((row) => removeUpload(row.image_path)));
  res.json({ ok: true });
});

adminOrgRouter.patch("/payment-requests/:id", async (req, res) => {
  const requestId = param(req.params.id);
  if (!isUuid(requestId)) return sendError(res, 404, "not_found");
  const status = req.body?.status;
  if (status !== "approved" && status !== "rejected") return sendError(res, 400, "invalid_input");
  const found = await query<{
    id: string;
    account_id: string;
    plan: string;
    status: string;
  }>(`SELECT id, account_id, plan, status FROM org_payment_requests WHERE id = $1`, [requestId]);
  const request = found.rows[0];
  if (!request) return sendError(res, 404, "not_found");
  const adminNote = typeof req.body?.adminNote === "string" ? req.body.adminNote.trim().slice(0, 300) : "";
  if (status === "approved") {
    if (!isOrgPlanId(request.plan)) return sendError(res, 400, "invalid_plan");
    let durationDays: number | null | undefined;
    try {
      durationDays = parseDuration(req.body?.durationDays);
    } catch {
      return sendError(res, 400, "invalid_duration");
    }
    const account = await loadAccount(request.account_id);
    if (!account) return sendError(res, 404, "not_found");
    await activatePlan(account, request.plan, durationDays, `پرداخت تأییدشده: ${request.id.slice(0, 8)}`);
  }
  const updated = await query<{ id: string; status: string; admin_note: string; reviewed_at: string }>(
    `UPDATE org_payment_requests SET status = $1, admin_note = $2, reviewed_at = now()
     WHERE id = $3 RETURNING id, status, admin_note, reviewed_at`,
    [status, adminNote, requestId],
  );
  res.json({
    request: {
      id: updated.rows[0].id,
      status: updated.rows[0].status,
      adminNote: updated.rows[0].admin_note,
      reviewedAt: updated.rows[0].reviewed_at,
    },
    plan: status === "approved" ? ORG_PLANS[request.plan as OrgPlanId] : undefined,
  });
});

export default adminOrgRouter;
