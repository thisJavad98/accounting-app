# Dakhl frontend

Dakhl is a Next.js app. The daily ledger, savings, reports, and settings work without signing in and keep their data in this browser's IndexedDB. Dongi Dongi requires the backend.

## Prerequisites

- Node.js 20.9 or later
- For Dongi Dongi, the backend running at `http://127.0.0.1:4000`

## Local setup

Run these commands from the repository root.

```bash
npm --prefix front install
cp front/.env.example front/.env.local
npm --prefix front run dev
```

Open the [landing page](http://localhost:3000), the [Dakhl app](http://localhost:3000/app), or the [admin panel](http://localhost:3000/admin). Use `localhost` to access the frontend. Opening `127.0.0.1:3000` may show a blank page.

If the backend runs at a different address, set `DAKHL_BACKEND_URL` in `front/.env.local`. The default is `http://127.0.0.1:4000`.

## Run with the backend

Follow the [backend setup guide](../back/README.md) to start the backend, then start the frontend.

You can also run both services from the repository root.

```bash
npm --prefix front install
npm --prefix back install
npm run db:setup
npm run dev
```

## Other commands

```bash
npm --prefix front run build
npm --prefix front start
npm --prefix front test
npm --prefix front run typecheck
npm --prefix front run lint
npm --prefix front run test:e2e
```

Unit tests require Node.js 22 or later. End-to-end tests start a production server on `127.0.0.1:3001`.

## Receipt engine

Receipt image scanning uses the service in `receipt-engine/`. If the service is offline, Dakhl offers manual entry and the rest of the app stays available. See the [receipt engine setup guide](../receipt-engine/README.md).
