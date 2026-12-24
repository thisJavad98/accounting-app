# Dakhl backend

The Express API handles user accounts and Dongi Dongi. Personal ledger data stays in the browser's IndexedDB.

Sign-in is required for Dongi Dongi, user profiles, and their API endpoints.

## Prerequisites

- Node.js 20.9 or later
- PostgreSQL running at `127.0.0.1:5432`

## Local setup

Run these commands from the repository root. Skip `createdb dakhl` if the database already exists.

```bash
createdb dakhl
cp back/.env.example back/.env
npm --prefix back install
npm --prefix back run db:setup
npm --prefix back run dev
```

If PostgreSQL requires a username or password, include the credentials in `DATABASE_URL` in `back/.env`. The default connection URL is:

```text
postgres://127.0.0.1:5432/dakhl
```

The server listens at `http://127.0.0.1:4000`. Run the following health check and look for `{"ok":true}`.

```bash
curl http://127.0.0.1:4000/health
```

## Environment variables

See [back/.env.example](.env.example) for an example configuration. Keep `back/.env` out of Git.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection URL |
| `PORT` | API port. Defaults to `4000`. |
| `SESSION_SECRET` | Secret used to sign sessions |
| `ADMIN_PHONE` and `ADMIN_PASSWORD` | Admin panel credentials |
| `UPLOAD_DIR` | Directory for Dongi Dongi uploads. Defaults to `./uploads`. |
| `CORS_ORIGIN` | Allowed frontend origin. Defaults to `http://localhost:3000`. |

## Other commands

```bash
npm --prefix back start
npm --prefix back test
npm --prefix back run typecheck
```

To start the frontend separately, follow the [frontend setup guide](../front/README.md).

To start both services, run these commands from the repository root.

```bash
npm run db:setup
npm run dev
```

## Background notifications

Web Push uses a device subscription created from Settings after the user allows notifications. Group alerts attach to the signed-in user. Logging out detaches that device from group alerts. Personal expense reminders and release alerts also work without an account.

Generate VAPID keys once using the installed `web-push` library and set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT`. Keep the private key stable across deployments. Set `APP_ORIGIN` to the frontend origin and `CRON_SECRET` to a random secret. Keep secrets in the local environment or the production project's encrypted environment variables.

The schedules in `back/vercel.json` run expense and unpaid-share reminders daily at 17:30 UTC, around 21:00–22:00 in Tehran on the Hobby plan. Maintenance runs daily at 08:00 UTC, checks the published frontend release catalog, retries pending deliveries, and removes old queue records. New chat messages and expense shares enqueue deliveries in the same database transaction as the event and start delivery immediately after commit.

Delivery failures remain in the database queue for retry. Expired subscriptions are removed on HTTP 404 or 410. Push services can hold accepted messages while a device is offline, subject to their TTL. Browser permission, operating system settings, network connectivity, and push service availability affect delivery.

The backend stores the last expense-entry date for opted-in device reminders. Amounts, transaction titles, and personal ledger records stay in the local ledger. On iOS and iPadOS, users must install the PWA on the Home Screen and enable notifications from a direct interaction. Notifications can be disabled or customized separately on each device.
