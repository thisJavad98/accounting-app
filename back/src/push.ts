import { randomUUID } from "node:crypto";
import { waitUntil } from "@vercel/functions";
import * as webpush from "web-push";
import type { PoolClient } from "pg";
import { pool, query } from "./db.js";
import { env } from "./env.js";
import { notificationDay, pushPayload, type PushKind, type PushPayload } from "./push-policy.js";

type Queryable = Pick<PoolClient, "query">;

export function pushConfigured() {
  return Boolean(env.vapidPublicKey && env.vapidPrivateKey && env.vapidSubject);
}

export async function queueGroupPush(client: Queryable, kind: "chat" | "debt", eventKey: string, room: { id: string; name: string }, senderId: string) {
  await client.query(
    `INSERT INTO push_deliveries (subscription_id, recipient_user_id, kind, room_id, event_key, payload)
     SELECT s.id, s.user_id, $1, m.room_id, $2,
            CASE WHEN s.locale = 'en' THEN $3::jsonb ELSE $4::jsonb END
     FROM push_subscriptions s JOIN dong_members m ON m.user_id = s.user_id
     WHERE m.room_id = $5 AND s.user_id <> $6
       AND (s.preferences->>$1)::boolean = true
       AND ($1 <> 'debt' OR EXISTS (
         SELECT 1 FROM dong_shares sh JOIN dong_expenses e ON e.id = sh.expense_id
         WHERE e.room_id = m.room_id AND sh.user_id = s.user_id AND NOT sh.paid AND sh.amount_rial > 0
       ))
     ON CONFLICT DO NOTHING`,
    [kind, eventKey, JSON.stringify(pushPayload(kind, "en", { roomId: room.id, roomName: room.name })),
      JSON.stringify(pushPayload(kind, "fa", { roomId: room.id, roomName: room.name })), room.id, senderId],
  );
}

export function deliverPushInBackground() {
  const work = drainPushQueue().then(async (result) => {
    if (!result.more) return;
    const response = await fetch(`${env.appOrigin}/api/backend/push/jobs/flush`, {
      headers: { authorization: `Bearer ${env.cronSecret}` }, signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error("push_continuation_failed");
  }).catch((error: unknown) => {
    console.error("Push delivery worker failed", error instanceof Error ? error.name : "unknown");
  });
  if (process.env.VERCEL) waitUntil(work);
}

type Delivery = {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  payload: PushPayload;
  subscription_id: string;
  attempts: number;
  expires_at: Date;
};

async function sendWithRetry(delivery: Delivery, sendNotification: typeof webpush.sendNotification) {
  for (let retry = 0; ; retry++) {
    try {
      return await sendNotification(
        { endpoint: delivery.endpoint, keys: { p256dh: delivery.p256dh, auth: delivery.auth } },
        JSON.stringify({ ...delivery.payload, id: delivery.id }),
        { vapidDetails: { subject: env.vapidSubject, publicKey: env.vapidPublicKey, privateKey: env.vapidPrivateKey },
          TTL: Math.max(0, Math.min(86400, Math.floor((new Date(delivery.expires_at).getTime() - Date.now()) / 1000))),
          urgency: delivery.payload.kind === "chat" ? "high" : "normal", timeout: 5000 },
      );
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode;
      if (retry >= 2 || (status !== undefined && status < 500)) throw error;
      await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** retry));
    }
  }
}

export async function drainPushQueue(sendNotification: typeof webpush.sendNotification = webpush.sendNotification) {
  if (!pushConfigured()) return { sent: 0, pending: 0, more: false };
  let sent = 0;
  let pending = 0;
  let more = false;
  // Bounded work fits a serverless invocation. Leases recover interrupted sends.
  for (let batch = 0; batch < 4; batch++) {
    const lease = randomUUID();
    const claimed = await query<Delivery>(
      `WITH jobs AS (
         SELECT d.id FROM push_deliveries d JOIN push_subscriptions s ON s.id = d.subscription_id
         WHERE d.sent_at IS NULL AND d.expires_at > now() AND d.next_attempt_at <= now()
           AND (d.locked_until IS NULL OR d.locked_until < now())
           AND (d.kind = 'test' OR (s.preferences->>CASE WHEN d.kind = 'release' THEN 'releases' ELSE d.kind END)::boolean = true)
           AND (d.recipient_user_id IS NULL OR d.recipient_user_id = s.user_id)
           AND (d.kind <> 'daily' OR s.last_expense_day IS DISTINCT FROM (now() AT TIME ZONE 'Asia/Tehran')::date)
           AND (d.room_id IS NULL OR EXISTS (
             SELECT 1 FROM dong_members m JOIN dong_rooms r ON r.id = m.room_id
             WHERE m.room_id = d.room_id AND m.user_id = s.user_id AND r.deleted_at IS NULL
               AND (d.kind <> 'chat' OR m.last_read_at IS NULL OR m.last_read_at < d.created_at)
           ))
           AND (d.kind <> 'debt' OR EXISTS (
             SELECT 1 FROM dong_shares sh JOIN dong_expenses e ON e.id = sh.expense_id
             WHERE e.room_id = d.room_id AND sh.user_id = s.user_id AND NOT sh.paid AND sh.amount_rial > 0
           ))
         ORDER BY d.next_attempt_at LIMIT 25 FOR UPDATE OF d SKIP LOCKED
       ), claimed AS (
         UPDATE push_deliveries d SET locked_until = now() + interval '90 seconds', lease_token = $1, attempts = attempts + 1
         FROM jobs WHERE d.id = jobs.id RETURNING d.*
       )
       SELECT c.*, s.endpoint, s.p256dh, s.auth FROM claimed c JOIN push_subscriptions s ON s.id = c.subscription_id`,
      [lease],
    );
    more = claimed.rows.length === 25;
    if (!claimed.rows.length) break;
    await Promise.all(claimed.rows.map(async (delivery) => {
      try {
        await sendWithRetry(delivery, sendNotification);
        await query(`UPDATE push_deliveries SET sent_at = now(), locked_until = NULL WHERE id = $1 AND lease_token = $2`, [delivery.id, lease]);
        sent++;
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await query(`DELETE FROM push_subscriptions WHERE id = $1 AND endpoint = $2`, [delivery.subscription_id, delivery.endpoint]);
          return;
        }
        // Retry transient failures with backoff. Keep endpoint keys out of logs.
        const retryMinutes = Math.min(360, 2 ** Math.min(delivery.attempts, 8));
        await query(
          `UPDATE push_deliveries SET locked_until = NULL, next_attempt_at = now() + ($3 * interval '1 minute')
           WHERE id = $1 AND lease_token = $2`, [delivery.id, lease, retryMinutes],
        );
        pending++;
        console.warn("Push service rejected a delivery", status ?? "network_error");
      }
    }));
  }
  return { sent, pending, more };
}

export async function queueDailyReminders() {
  const day = notificationDay();
  await query(
    `INSERT INTO push_deliveries (subscription_id, kind, event_key, payload, expires_at)
     SELECT id, 'daily', $1, CASE WHEN locale = 'en' THEN $2::jsonb ELSE $3::jsonb END,
            ((((now() AT TIME ZONE 'Asia/Tehran')::date + 1)::timestamp) AT TIME ZONE 'Asia/Tehran')
     FROM push_subscriptions WHERE (preferences->>'daily')::boolean = true
       AND last_expense_day IS DISTINCT FROM $4::date
     ON CONFLICT DO NOTHING`,
    [`daily:${day}`, JSON.stringify(pushPayload("daily", "en")), JSON.stringify(pushPayload("daily", "fa")), day],
  );
  const rooms = await query<{ id: string; name: string; owner_id: string }>(
    `SELECT DISTINCT r.id, r.name, r.owner_id FROM dong_rooms r JOIN dong_expenses e ON e.room_id = r.id
     JOIN dong_shares sh ON sh.expense_id = e.id
     WHERE r.deleted_at IS NULL AND NOT sh.paid AND sh.amount_rial > 0`,
  );
  for (const room of rooms.rows) await queueGroupPush(pool, "debt", `debt:${day}:${room.id}`, room, room.owner_id);
}

export async function queueReleaseNotifications() {
  const response = await fetch(`${env.appOrigin}/api/releases/latest`, { signal: AbortSignal.timeout(10000), cache: "no-store" });
  if (!response.ok) throw new Error("release_catalog_unavailable");
  const release = await response.json() as { id?: unknown; title?: { fa?: unknown; en?: unknown } };
  if (typeof release.id !== "string" || !/^[a-zA-Z0-9-]{1,100}$/.test(release.id) ||
      typeof release.title?.fa !== "string" || typeof release.title.en !== "string") throw new Error("invalid_release_catalog");
  const context = { releaseId: release.id };
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `INSERT INTO push_deliveries (subscription_id, kind, event_key, payload)
       SELECT id, 'release', $1, CASE WHEN locale = 'en' THEN $2::jsonb ELSE $3::jsonb END
       FROM push_subscriptions WHERE (preferences->>'releases')::boolean = true AND release_id IS DISTINCT FROM $4
       ON CONFLICT DO NOTHING`,
      [`release:${release.id}`, JSON.stringify(pushPayload("release", "en", { ...context, releaseTitle: release.title.en.slice(0,200) })),
        JSON.stringify(pushPayload("release", "fa", { ...context, releaseTitle: release.title.fa.slice(0,200) })), release.id],
    );
    await client.query(`UPDATE push_subscriptions SET release_id = $1`, [release.id]);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function cleanPushHistory() {
  await query(`DELETE FROM push_deliveries WHERE expires_at < now() - interval '7 days' OR sent_at < now() - interval '7 days'`);
}
