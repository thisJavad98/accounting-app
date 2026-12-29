# DakhlPlus (دخل‌پلاس) Implementation & Continuation Guide

Branch: `dakhl-sazmani` (cut from `main` at `064af15`).
Goal: add a business plan for cafes and restaurants (branded **DakhlPlus / دخل‌پلاس**) where the cafe creates groups, uploads receipt images and a total bill, customers join by QR to see the receipts, chat together, and split the bill among themselves, and the cafe admin can pin a message above the group tabs with an optional discount code and show its card number. Everything is additive: the personal ledger and the personal "Dongi Dongi" groups are not modified.

---

## 1. Product Scope

### Cafe / restaurant flow
1. Cafe signs up with **cafe name + mobile number + password** (`/plus/signup`).
2. Cafe lands in the DakhlPlus panel (`/plus/panel`) on the **Free** plan by default.
3. Cafe creates a group:
   - Name is optional. If empty, the backend uses the cafe name.
   - Total bill is optional at creation and can be edited later (stored in **rial**, entered in **toman** in the UI).
   - Each group gets a unique invite token and QR code (`/plus/join/<inviteToken>`).
4. In the group page (`/plus/groups/<groupId>`) the cafe can:
   - See / copy the invite link, download the QR PNG, print the QR, open the customer page.
   - Edit group name and total bill. Changing the total resets the current split.
   - Upload up to **12** receipt images (JPEG, PNG or WebP, max 4 MB each) and delete them.
   - See joined members and their shares / paid status, and remove members.
   - Edit the cafe name and optional 16-digit cafe card number from the dashboard profile form.
   - Pin an admin message with an optional free-text discount code (Pro and Max plans only). The admin message card sits above the tabs on both the cafe group page and the customer group page. Free accounts see an upgrade card instead of the composer.
   - Manage QR/edit, receipts, and customers in tabs below the admin message card.
   - Soft-delete the group (frees a group slot and disables its link/QR).
5. Customers scan the QR and open `/plus/join/<inviteToken>`. Signed-in customers join under their account nickname. Guests enter a display name once. The server returns a per-member token that is saved in `localStorage` under `dakhl:org-member:<groupId>` (key kept for backward compatibility; backend `/org/*` API paths and `org_*` tables are also unchanged internally).
6. Customers can scan or paste the same invite in Dongi Dongi without signing in. The list shows Plus memberships saved in this browser alongside personal groups. The three-group creation limit is based only on owned personal rooms. Returning members reopen their existing group at `/app/dong/plus/<groupId>`.
   - Sees the cafe name, group name, total bill, and the cafe card number with a copy button when the cafe has set one.
   - Sees the latest admin message and discount code pinned above the tabs, with earlier messages in a collapsible list and copy buttons for discount codes.
   - Uses tabs for receipts, group chat, members, and split. Opening Chat as a guest shows signup with the guest name prefilled and an option to log in. Both flows keep the same membership. Signed-in members can read chat and send short messages (1..500 chars) to coordinate shares and settlement, and members can mark shares as paid / unpaid.
   - Splits the bill **equally** or enters a **custom** share per member (shares must sum to the total).
   - Can refresh the group; joining/opening again from the same browser reuses the stored member token.

### Payment flow (card-to-card)
- Card: `6219-8618-9564-3178` (digits `6219861895643178`).
- Telegram: `@javad_mgf` (`https://t.me/javad_mgf`).
- Cafe transfers the plan amount, sends the receipt on Telegram, then submits an upgrade request in `/plus/plan` (plan + optional note + optional payment receipt image).
- Admin reviews the request in `/admin` → "درخواست‌های پرداخت" and approves or rejects it.
- Approving a request activates the requested plan on the account (optionally with a custom duration) and records an admin note on the request and plan.

### Plans
Configured in backend `back/src/plans.ts` and mirrored for display in frontend `front/src/lib/org-copy.ts` + `front/src/lib/org-config.ts`.

| Plan | Active group limit | Messages and discount codes | Price (toman) | Default duration |
| --- | --- | --- | --- | --- |
| `free` | 10 | No (locked with upgrade card) | 0 | permanent |
| `pro` | 200 | Yes | 199,000 | 30 days |
| `max` | unlimited (`null`) | Yes | 9,999,000 | 30 days |

**Assumptions to confirm with the product owner:**
- "Pro = 199 toman" in the brief was interpreted as **199,000 toman** (the UI displays `۱۹۹٬۰۰۰ تومان`). Change `ORG_PLANS.pro.priceToman` and the frontend copy strings in both places if this is wrong.
- Limits count **active (non-deleted) groups**. Soft-deleting a group frees a slot.

---

## 2. Backend

Location: `back/src` (Express 5 + PostgreSQL + JWT cookies).

### Files added / changed
- `back/src/plans.ts` (new): plan config, price constants for card/Telegram, `effectiveOrgPlan`, `orgGroupLimit`, `isWithinOrgGroupLimit`, `canOrgMessage`, `activationExpiry`.
- `back/src/plans.test.ts` (new): unit tests for limits, expiry fallback, activation durations.
- `back/src/org-auth.ts` (new): org JWT cookies and refresh token table helpers.
  - Cookies: `dk_org_access` (24h) and `dk_org_refresh` (30 days), HTTP-only, `SameSite=Lax`, `Secure` in production.
  - JWT role is `org`; refresh tokens are stored hashed in `org_refresh_tokens` (separate from personal `refresh_tokens`).
- `back/src/org-routes.ts` (new): all `/org/*` routes (auth, groups, receipts, group messages, payment requests, invites, member split/shares).
- `back/src/admin-org-routes.ts` (new): all `/admin/org/*` routes protected by existing admin auth.
- `back/src/jwt.ts` (changed): `TokenRole` union now includes `"org"`; verification accepts it.
- `back/src/schema-sql.ts`, `back/src/schema.sql`, and `back/src/migrate.ts` (changed): additive `org_*` tables/columns and indexes only (`org_accounts.card_number`, `org_group_chat_messages`).
- `back/src/index.ts` (changed):
  - Mounts `/org` and `/admin/org`.
  - Adds authenticated file routes:
    - `GET /files/org-receipts/:id` — allowed for admin, owning org account, or a member of the receipt's group via `?m=<memberToken>` / `x-org-member-token` header.
    - `GET /files/org-payment-receipts/:id` — allowed for admin or owning org account.

### Data model (all new tables)
- `org_accounts`: `id`, `cafe_name`, `phone` (unique), `password_hash`, `card_number` (optional 16-digit string), `plan` (`free|pro|max`), `plan_note`, `plan_started_at`, `plan_expires_at`, `blocked_at`, timestamps.
- `org_refresh_tokens`: `account_id`, `token_hash` (unique), `expires_at`, `revoked_at`, timestamps.
- `org_groups`: `account_id`, `name`, `total_rial` (bigint), `invite_token` (unique), timestamps, `deleted_at` (soft delete).
- `org_receipts`: `group_id`, `image_path` (references an id in existing `dong_files` blob storage), `created_at`.
- `org_members`: `group_id`, `display_name`, `member_token` (unique), `joined_at`.
- `org_shares`: `(group_id, member_id)` PK, `amount_rial`, `paid`, `paid_at`, `updated_at`.
- `org_payment_requests`: `account_id`, `plan` (`pro|max`), `amount_toman`, `note`, `receipt_image_path`, `status` (`pending|approved|rejected`), `admin_note`, `created_at`, `reviewed_at`.
- `org_group_messages`: `id`, `group_id` (cascade), `account_id` (cascade), `body` (1..1000 chars), `discount_code` (free text, default `""`, up to 40 chars), `created_at`; index `(group_id, created_at DESC)`. Discount codes are display-only free text: no validation, expiry, or redemption tracking.
- `org_group_chat_messages`: `id`, `group_id` (cascade), `member_id` (cascade), `body` (1..500 chars), `created_at`; index `(group_id, created_at DESC)`. This is member-to-member chat inside one group and is separate from admin broadcast messages.

Receipt and payment images reuse `saveUpload`, `removeUpload` and `sendStoredFile` from `back/src/files.ts` (stored in `dong_files`). The personal Dongi Dongi tables (`dong_*`, `rooms`, `users`, `refresh_tokens`, etc.) are untouched.

### API specification

Base paths after proxy: `/api/backend/org/*` and `/api/backend/admin/org/*`.

#### Org auth
| Method | Path | Auth | Body | Notes |
| --- | --- | --- | --- | --- |
| POST | `/org/auth/signup` | public, rate-limited | `{ cafeName, phone, password }` | Creates account on `free`, issues cookies. `409 phone_taken`. |
| POST | `/org/auth/login` | public, rate-limited | `{ phone, password }` | `401 invalid_credentials`, `403 blocked`. |
| POST | `/org/auth/refresh` | refresh cookie | none | Rotates only access token; checks refresh token row. |
| POST | `/org/auth/logout` | cookies | none | Revokes refresh token and clears cookies. |
| GET | `/org/auth/me` | org access cookie | none | Returns `{ account }` (with effective plan, usage, prices). |
| PATCH | `/org/auth/me` | org | `{ cafeName }` | Rename cafe. |

`accountPayload` returned to the org panel:
`id, cafeName, phone, cardNumber, plan (effective), storedPlan, planExpiresAt, planStartedAt, planNote, blocked, createdAt, updatedAt, usage: { groups, limit }, features: { messaging }, prices: { pro, max }`.

Auth profile endpoints:
- `GET /org/auth/me` returns `{ account }` including `cardNumber`.
- `PATCH /org/auth/me` accepts `{ cafeName?, cardNumber? }`; `cardNumber` may be `null`/empty to clear it, otherwise it must normalize to exactly 16 digits (`400 invalid_input`).

#### Org groups (requires org cookie; blocked accounts get `403 blocked`)
| Method | Path | Body | Notes |
| --- | --- | --- | --- |
| GET | `/org/groups` | none | `{ groups, account }`; groups include receipt/member counts. |
| POST | `/org/groups` | `{ name?, totalRial? }` | Empty name uses cafe name; `409 group_limit` when at plan limit; returns `{ group }`. |
| GET | `/org/groups/:id` | none | `{ group, receipts, members, split, canMessage, messages }` (last 200 messages in chronological order). |
| PATCH | `/org/groups/:id` | `{ name?, totalRial? }` | Returns `{ group, splitReset }`; changing total deletes existing shares. |
| DELETE | `/org/groups/:id` | none | Soft delete (`deleted_at`), frees slot. |
| POST | `/org/groups/:id/receipts` | `multipart/form-data` field `image` | Max 12 receipts per group, max 4 MB, JPEG/PNG/WebP; returns `{ receipt }`. |
| DELETE | `/org/groups/:id/receipts/:receiptId` | none | Deletes row + blob. |
| DELETE | `/org/groups/:id/members/:memberId` | none | Removes member (cascade deletes share). |
| POST | `/org/groups/:id/messages` | `{ body, discountCode? }` | Pro/Max only (`403 plan_required` on Free/expired); body 1..1000 chars, discountCode up to 40 chars; returns created `{ message }`. |

#### Payment requests (requires org cookie)
| Method | Path | Body | Notes |
| --- | --- | --- | --- |
| GET | `/org/payment-requests` | none | History for the account, newest first. |
| POST | `/org/payment-requests` | `multipart/form-data`: `plan` (`pro|max`), `note?`, `image?` | Amount comes from server plan config, not the client. |

#### Public invites / customer member (no org cookie)
| Method | Path | Auth | Body | Notes |
| --- | --- | --- | --- | --- |
| GET | `/org/invites/:token` | public | none | Public preview: group id/name, cafe name, total, receipt/member counts. Hidden for blocked accounts or deleted groups (`404`). |
| POST | `/org/invites/:token/join` | public | `{ name }` for guests, `{}` when signed in | Max 40 members/group (`409 group_full`); returns `{ groupId, memberId, memberToken }`. |
| POST | `/org/member/groups` | per-group tokens | `{ tokens: string[] }` | Lists group summaries for valid memberships. The app batches 100 tokens per request with no membership cap. |
| GET | `/org/member/groups/:id` | `x-org-member-token` header | none | Group view with an empty chat array unless signed in with accepted terms. Response fields include `{ group, receipts, members, split, messages, chat, me }`; `group` includes `cardNumber`. |
| POST | `/org/member/groups/:id/chat` | matching member token and Dongi session with accepted terms | `{ body }` | Adds a member chat message (1..500 chars, rate-limited); returns created `{ message }`. |
| POST | `/org/member/groups/:id/split` | member token, must match group | `{ mode: "equal" }` or `{ mode: "custom", shares: [{ memberId, amountRial }] }` | Replaces shares transactionally; reuses `back/src/split.ts` validation (`equalSplit`, `customSplit`). |
| PATCH | `/org/member/groups/:id/shares/:memberId` | member token, must match group | `{ paid: boolean }` | Returns `{ share }`. |

#### Admin org routes (requires existing admin session)
| Method | Path | Body | Notes |
| --- | --- | --- | --- |
| GET | `/admin/org/overview` | none | `{ accounts, groups, paymentRequests, stats }` (accounts include `groups`, `totalGroups`, `pendingRequests`; stats include plan distribution and approved revenue). |
| GET | `/admin/org/groups/:id` | none | Full group detail with receipts and members (admin can view any group, including deleted). |
| DELETE | `/admin/org/groups/:id` | none | Soft delete group. |
| POST | `/admin/org/accounts/:id/plan` | `{ plan, durationDays?, note? }` | `durationDays` omitted = plan default; `null`/`"permanent"` = permanent; integer 1..3650 extends from current unexpired window. |
| PATCH | `/admin/org/accounts/:id` | `{ cafeName?, blocked?, revokeSessions? }` | Blocking or `revokeSessions` revokes all org refresh tokens. |
| DELETE | `/admin/org/accounts/:id` | none | Deletes account (cascade) and removes its uploaded receipt images from blob storage. |
| PATCH | `/admin/org/payment-requests/:id` | `{ status: "approved"|"rejected", adminNote?, durationDays? }` | Approving activates the requested plan on the account. |

### Plan logic (`back/src/plans.ts`)
- `effectiveOrgPlan(plan, expiresAt)`: paid plans whose `plan_expires_at` is in the past fall back to `free` for limits and API payloads. The stored plan remains visible to admin as `storedPlan`.
- `activationExpiry(plan, currentExpiresAt, durationDays)`:
  - `free` → `null`.
  - `durationDays === undefined` → plan default (30 days for both `pro` and `max`).
  - `durationDays === null` → permanent.
  - integer days → extends from current expiry if still active, otherwise from now.
- Group limit check uses active (non-deleted) groups count at creation time.
- Messaging (`canOrgMessage`) is enabled for effective `pro` and `max` plans; an expired paid plan falls back to `free` and locks the admin message composer. Already-sent messages remain visible to group members. Member chat, cafe card number, and receipts/splitting are available on every plan.
- To change pricing/durations, edit `ORG_PLANS` in `back/src/plans.ts` and the matching strings in `front/src/lib/org-copy.ts` (`plans` and `panel.plan`), and the payment display in `front/src/lib/org-config.ts` if needed.

### Errors
Errors are `{ error: "<code>" }` with HTTP status. Codes used by the UI: `invalid_input`, `invalid_amount`, `invalid_credentials`, `phone_taken`, `blocked`, `unauthorized`, `group_limit`, `receipt_limit`, `group_full`, `plan_required`, `invalid_plan`, `invalid_duration`, `share_mismatch`, `invalid_share`, `not_found`, `rate_limited`.

---

## 3. Frontend

Location: `front/src` (Next.js 16.4.6 App Router, React 19, Tailwind v4, motion, Phosphor icons, Estedad font, existing Dakhl tokens from `globals.css`). `qrcode` + `@types/qrcode` were added to `front/package.json` for client-side QR PNG generation.

### Routes added
- `/plus` — public landing page (`front/src/components/org/plus-landing.tsx`, exported as `PlusLanding`): hero with live QR demo, 3-step flow, feature cards (QR, receipts, splitting, member chat, admin messages/discount codes, cafe card number, no install), pricing cards with messaging benefits, card-to-card payment + Telegram panel, FAQ, final CTA. Bilingual FA/EN, RTL-first, dark mode via existing tokens.
- Personal landing `/` — includes a `PlusShowcase` section (`front/src/components/landing/plus-showcase.tsx`) after `DongShowcase` that positions DakhlPlus as a fun group app that reconnects businesses with customers, shows member chat, admin message/discount code, and cafe card number in a sample group card, and links to `/plus`.
- `/plus/login`, `/plus/signup` — cafe auth (`front/src/components/org/org-auth-view.tsx`). Signup supports `?plan=pro|max` so after signup the user lands on `/plus/plan?plan=...`.
- `/plus/panel` — cafe panel dashboard (`org-dashboard.tsx`): account plan card + usage bar, inline cafe profile form (cafe name + optional 16-digit cafe card number), create group form (with limit-reached upgrade state), group cards with total, receipt/member counts, copy link, open group.
- `/plus/groups/[groupId]` — group management (`org-group-view.tsx`): pinned admin message card above the tabs with Pro/Max composer (textarea + optional discount code + collapsible sent history) or locked upgrade card on Free, followed by tabs for Group & QR (QR card, copy link, download/print QR, open customer page, edit name/total), Receipts (upload/delete grid), and Customers (members list with share/paid status and split summary), plus soft-delete group below.
- `/plus/plan` — plan & payment (`org-plan-view.tsx`): current plan + usage, card-to-card info, copy card digits, Telegram link, upgrade request form (plan radio cards, note, optional receipt image), request history with statuses/admin notes/receipt link.
- `/app/dong/plus/join/[token]` (also via `/plus/join/[token]`) — public customer invite (`org-join-view.tsx`): cafe/group/total preview, returning-member shortcut, name form → saves member token and redirects to member view.
- `/app/dong/plus/[groupId]` (also via `/plus/view/[groupId]`) — customer group view (`org-member-view.tsx`): group summary with total, your share card, and cafe card number with copy button; latest admin message and discount code pinned above the tabs with earlier messages collapsible; tabs for Receipts (grid + lightbox), Chat (member chat list + composer), Members (paid toggles), and Split (equal/custom editor with remaining validation, resplit behavior), plus refresh button.
- `/admin` — rewritten admin panel (`front/src/app/admin/page.tsx`) with responsive sidebar/mobile pills, overview stats, DakhlPlus tabs and existing personal Dongi Dongi tabs.
- Redirects in `front/next.config.ts`: `/sazmani` → `/plus`, `/org` → `/plus/panel`, `/org/:path*` → `/plus/:path*` (preserves already-shared `/org/join/<token>` QR links).

### Shared org files
- `front/src/lib/org-api.ts`: `orgFetch` (cafe cookie + refresh on 401, still calls internal `/api/backend/org/*` paths), `orgMemberFetch` (member token header), member token localStorage helpers (key still `dakhl:org-member:<groupId>`), receipt/payment file URL helpers. Throws `DongApiError` (reused from `dong-api.ts`).
- `front/src/lib/org-config.ts`: plan constants (card display/digits, Telegram, plan limits/prices for display), `tomanToRial`, `rialToToman`, `formatToman`, `formatOrgDate`, `parseTomanInput`.
- `front/src/lib/org-copy.ts`: full FA/EN dictionary for everything under `/plus` (plans, landing, auth, panel dashboard/group/messages/plan/join/member, including chat, tabs, admin message, and card number copy). Brand copy is `دخل‌پلاس` / `DakhlPlus`.
- `front/src/lib/org-locale.ts`: reads `dk_lang` cookie via `useSyncExternalStore`; language toggle in `components/org/shell.tsx` updates cookie, `<html lang/dir>`, and dispatches `dakhl:locale`.
- `front/src/lib/org-types.ts`: shared TS types for org API payloads.
- `front/src/components/org/shell.tsx`: public header, panel header, locale toggle, copy button, loading/error cards, page shell.
- `front/src/components/org/qr.tsx`: `useQrDataUrl` hook wrapping `QRCode.toDataURL`.
- `front/src/lib/i18n.ts`: added `admin.org` copy in FA and EN for the admin panel.

### Design system notes
- Follows `docs/DONG_UI.md`: warm cream/dark tokens from `globals.css`, orange brand, `rounded-2xl`/`rounded-[24px]`/`rounded-[28px]` cards, pill buttons/chips, Estedad font, Phosphor icons only.
- RTL-first; all layouts use logical properties (`start`/`end`, `ms`/`me`, `ps`/`pe`). English works with `<html dir="ltr">`.
- Numbers are localized with `formatNumber` / `formatToman`; phone/card inputs accept Persian digits via `toLatinDigits`.
- No em dashes in visible copy.

### Admin panel (`/admin`)
- After login it loads `/admin/overview` and `/admin/org/overview`.
- Navigation:
  - **دخل‌پلاس**: `نمای کلی` (stats, plan distribution, pending requests, latest groups), `کافه‌ها` (accounts: plan/stored plan/expiry/usage/block status, manage modal for rename + plan + duration + note + revoke sessions, block/unblock, delete with confirm), `گروه‌ها` (list with counts, detail modal with receipt images and members/shares, copy invite link, delete), `درخواست‌های پرداخت` (history + pending review form with admin note and optional duration, approve activates plan, receipt link).
  - **دَنگی دُنگی**: all original tabs (users, rooms with link to `/admin/rooms/[id]`, messages, expenses, receipts preview, card numbers) preserved with the new visual shell.
- Search filters the active tab; pending count badges appear in header/nav.

---

## 4. Database & Local Setup

From repo root:

```bash
cd back
npm run db:setup      # runs ensureSchema(), applying CREATE TABLE IF NOT EXISTS including org_* tables
npm run typecheck
npm test
npm run dev           # API on PORT from back/.env (default 4000)

cd ../front
npm install
npm run typecheck
npm run build         # requires Node >= 20.9 (use v22 if local default is v20.0.0)
npx next dev -p 3000
```

`ensureSchema()` (`back/src/schema-ready.ts`) executes `SCHEMA_SQL` from `back/src/schema-sql.ts` idempotently. `back/src/schema.sql` is kept in sync for reference/manual setup.

Local backend default: `DATABASE_URL=postgres://127.0.0.1:5432/dakhl`, API `http://127.0.0.1:4000`. Frontend proxies `/api/backend/*` to `DAKHL_BACKEND_URL` (default `http://127.0.0.1:4000`).

---

## 5. Verification Performed

- `back`: `npm run typecheck` passes; `npm run db:setup` succeeds; `npm test` passes 16 tests (including `canOrgMessage` in `plans.test.ts`) with Node v22.
- `front`: `npx next typegen`, `npm run typecheck`, and `npm run build` pass with Node v22 (all `/plus` routes build: `/plus`, `/plus/panel`, `/plus/login`, `/plus/signup`, `/plus/plan`, `/plus/groups/[groupId]`, `/plus/join/[token]`, `/plus/view/[groupId]`).
- Smoke-tested org signup/login, group create/list/detail, receipt upload/delete, invite preview/join, equal/custom split, paid toggle, payment request submit, admin org overview/plan activation/request approval/group detail/delete, and file authorization via HTTP against the local backend.
- PM smoke-tested via API: Free account receives `403 plan_required` and `canMessage: false`; activating Pro returns `canMessage: true`, accepts a message + discount code, rejects empty/overlong input with `400`, returns the message in both cafe group detail and member group detail, then reverting to Free locks new sends while keeping delivered messages visible.
- Personal Dongi Dongi routes and tables were not modified; only `/admin` UI shell and `admin` i18n keys were expanded.
- Mobile responsiveness verified at 320, 360, 390, 768, and 1280 px on `/`, `/plus`, `/plus/panel`, `/plus/login`, `/plus/signup`, `/plus/plan`, `/plus/groups/[groupId]`, `/plus/join/[token]`, `/plus/view/[groupId]`, `/admin` (overview + org tabs + modals) in both FA/RTL and EN/LTR: no page-level horizontal overflow (`documentElement.scrollWidth <= innerWidth`), no clipped text outside intentional truncation, and interactive rows/buttons sized for touch. `OrgPageShell` and standalone page wrappers use `overflow-x-clip` as a safety net; the real layout fixes are fluid card-number typography, `minmax(0,1fr)` grid tracks with `min-w-0` children, stacked mobile actions, and form-first ordering on mobile auth pages. The new landing Plus showcase, pinned admin message card, admin message composer/locked upgrade card, member tabs, cafe card number rows, and member chat composer were also checked at mobile widths.
- Legacy routes `/sazmani`, `/org`, and `/org/*` redirect to `/plus*` as configured in `front/next.config.ts`.
- Next.js API proxy (`front/src/app/api/backend/[...path]/route.ts`) forwards `x-org-member-token` so guest member pages and receipt files work through `/api/backend/*`.

---

## 6. Known Limitations / Good Next Steps

- **PM scope**: admin messages are broadcast to the members of one group only (no direct replies, read receipts, editing/deleting, or cross-group broadcast). The API returns the latest 200 messages; discount codes are free text with no coupon engine or redemption tracking. If richer campaigns are needed later, add pagination, optional read state, and delete/edit endpoints on `org_group_messages`.
- **Group chat scope**: member chat is per-group, text-only, limited to the latest 200 messages, and has no realtime socket/polling, read state, edit/delete, attachments, or moderation UI. Add realtime updates or admin moderation only if needed later; keep chat tables separate from personal `dong_messages`.
- **Pricing confirmation**: confirm 199,000 toman for Pro. Centralize plan strings if prices change often (currently backend config + frontend copy + `org-config.ts` display constants).
- **Receipt storage reuse**: org images are stored in `dong_files` for convenience. If physical separation is required later, create `org_files` and swap `saveUpload`/`sendStoredFile` usage in `org-routes.ts` / `index.ts`.
- **Customer identity**: membership is per-group and device-based via localStorage token. There is no cross-device customer account; if a customer opens the group on another device they need to join again via QR. Could later link to Dakhl user login without touching personal flow.
- **Soft-deleted groups** keep receipt blobs in `dong_files` until account deletion; admin group delete is also soft delete. If storage cleanup is desired, add a hard-delete/cleanup job.
- **Rate limiting**: auth and admin message endpoints are rate-limited; member chat has its own limiter (`orgChatLimit`, 180 sends per 10 minutes per IP). Public invite join and member split endpoints are not specifically rate-limited beyond global middleware. Consider adding a limiter for `/org/invites/:token/join` if abused.
- **QR code** is generated client-side (`qrcode`) from the invite URL, so the server does not store QR PNGs; `window.location.origin` is used for links (production domain comes from the browser).
- **Plan expiry**: enforcement happens at read/effective time (`effectiveOrgPlan`) and at group creation. Existing groups over limit after expiry remain usable but cannot create new groups until back within limit; decide if excess groups should be locked instead.
- **Admin panel scale**: `/admin/org/overview` loads up to 300 requests and all groups/accounts; for large scale add pagination/filtering server-side.
- **i18n**: org copy lives separately in `org-copy.ts`; admin org copy in `i18n.ts`. Keep both FA and EN objects in sync (`OrgCopy`/`Dictionary` types enforce shape at typecheck).
