import { randomUUID, timingSafeEqual } from "node:crypto";
import { Router, type Request } from "express";
import { rateLimit } from "express-rate-limit";
import { hashToken, userFromRequest } from "./auth.js";
import { query } from "./db.js";
import { env } from "./env.js";
import { validExpenseDay, parsePushPreferences, pushEndpointAllowed, pushPayload } from "./push-policy.js";
import { cleanPushHistory, deliverPushInBackground, drainPushQueue, pushConfigured, queueDailyReminders, queueReleaseNotifications } from "./push.js";

export const pushRouter = Router();
const limit = rateLimit({ windowMs: 15 * 60 * 1000, limit: 150, standardHeaders: true, legacyHeaders: false });
const testLimit = rateLimit({ windowMs: 60 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false });

function deviceHash(req: Request) {
  const token: unknown = req.body?.deviceToken;
  return typeof token === "string" && /^[a-zA-Z0-9_-]{32,128}$/.test(token) ? hashToken(token) : null;
}

pushRouter.get("/config", (_req, res) => {
  res.set("Cache-Control", "no-store").json({ configured: pushConfigured(), publicKey: env.vapidPublicKey });
});

pushRouter.post("/subscription", limit, async (req, res) => {
  if (!pushConfigured()) return res.status(503).json({ error: "push_unavailable" });
  const hash = deviceHash(req);
  const { subscription, locale, lastExpenseDay, releaseId } = req.body ?? {};
  const preferences = parsePushPreferences(req.body?.preferences);
  const endpoint: unknown = subscription?.endpoint;
  const key: unknown = subscription?.keys?.p256dh;
  const auth: unknown = subscription?.keys?.auth;
  if (!hash || !preferences || !["en", "fa"].includes(locale) || typeof endpoint !== "string" || endpoint.length > 4096 ||
      !pushEndpointAllowed(endpoint) || typeof key !== "string" || !/^[a-zA-Z0-9_-]{87}$/.test(key) ||
      typeof auth !== "string" || !/^[a-zA-Z0-9_-]{22}$/.test(auth) ||
      !validExpenseDay(lastExpenseDay) ||
      typeof releaseId !== "string" || !/^[a-zA-Z0-9-]{1,100}$/.test(releaseId)) {
    return res.status(400).json({ error: "invalid_subscription" });
  }
  const user = await userFromRequest(req);
  const collision = await query(`SELECT 1 FROM push_subscriptions WHERE endpoint = $1 AND device_token_hash <> $2`, [endpoint, hash]);
  if (collision.rows.length) return res.status(409).json({ error: "subscription_conflict" });
  await query(
    `INSERT INTO push_subscriptions (endpoint, p256dh, auth, device_token_hash, user_id, locale, preferences, last_expense_day, release_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     ON CONFLICT (device_token_hash) DO UPDATE SET endpoint = EXCLUDED.endpoint, p256dh = EXCLUDED.p256dh,
       auth = EXCLUDED.auth, user_id = EXCLUDED.user_id, locale = EXCLUDED.locale,
       preferences = EXCLUDED.preferences, last_expense_day = GREATEST(push_subscriptions.last_expense_day, EXCLUDED.last_expense_day),
       updated_at = now()`,
    [endpoint, key, auth, hash, user?.id ?? null, locale, JSON.stringify(preferences), lastExpenseDay, releaseId],
  );
  res.set("Cache-Control", "no-store").json({ ok: true });
});

pushRouter.delete("/subscription", limit, async (req, res) => {
  const hash = deviceHash(req);
  if (!hash) return res.status(400).json({ error: "invalid_subscription" });
  await query(`DELETE FROM push_subscriptions WHERE device_token_hash = $1`, [hash]);
  res.json({ ok: true });
});

pushRouter.post("/test", testLimit, async (req, res) => {
  const hash = deviceHash(req);
  if (!hash) return res.status(400).json({ error: "invalid_subscription" });
  if (!pushConfigured()) return res.status(503).json({ error: "push_unavailable" });
  const subscriber = await query<{ id: string; locale: string }>(`SELECT id, locale FROM push_subscriptions WHERE device_token_hash = $1`, [hash]);
  const subscription = subscriber.rows[0];
  if (!subscription) return res.status(404).json({ error: "not_found" });
  await query(
    `INSERT INTO push_deliveries (subscription_id, kind, event_key, payload) VALUES ($1, 'test', $2, $3)`,
    [subscription.id, `test:${randomUUID()}`, JSON.stringify(pushPayload("test", subscription.locale))],
  );
  deliverPushInBackground();
  res.status(202).json({ ok: true });
});

pushRouter.get("/jobs/:job", async (req, res) => {
  const auth = Buffer.from(req.headers.authorization ?? "");
  const expected = Buffer.from(`Bearer ${env.cronSecret}`);
  if (!env.cronSecret || auth.length !== expected.length || !timingSafeEqual(auth, expected)) {
    return res.status(401).json({ error: "unauthorized" });
  }
  if (!pushConfigured()) return res.status(503).json({ error: "push_unavailable" });
  if (req.params.job === "flush") {
    deliverPushInBackground();
    return res.status(202).json({ ok: true });
  }
  if (req.params.job === "daily") await queueDailyReminders();
  else if (req.params.job === "maintenance") {
    await queueReleaseNotifications();
    await cleanPushHistory();
  } else return res.status(404).json({ error: "not_found" });
  const result = await drainPushQueue();
  if (result.more) deliverPushInBackground();
  res.set("Cache-Control", "no-store").json({ ok: true, ...result });
});
