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
