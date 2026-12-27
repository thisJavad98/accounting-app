# دنگی دنگی UI spec

Implementer contract for Dongi Dongi screens in Dakhl. Follow this document exactly. Use the current Dakhl design system only. Do not invent a new visual language, gradients, a second accent, or new type.

This spec covers UI, copy, states, and layout. Backend routes already exist in `back/src/index.ts`. Personal ledger data stays in the browser and never appears on these screens or in `/admin`.

## 1. Design system lock

### Tokens

Use semantic tokens from `front/src/app/globals.css`. Do not hardcode brand hex except where a token already maps to it.

| Token | Light | Dark |
| --- | --- | --- |
| `--brand-primary` | `#E6531E` | `#E6531E` |
| `--bg` | `#FFF5EA` | `#201C19` |
| `--surface` | `#FFFFFF` | `#2C2724` |
| `--elevated` | `#FFFFFF` | `#342E2A` |
| `--sunken` | `#F6EADC` | `#3A342F` |
| `--ink` | `#201C19` | `#FFF5EA` |
| `--muted` | `#5C514B` | `#C8B8AC` |
| `--faint` | `#6F625A` | `#A8988C` |
| `--line` | `#EADCCB` | `#3F3833` |
| `--brand-soft` | `#F8E4D4` | `#3A261C` |
| `--brand-ink` | `#B83B12` | `#FFB089` |
| `--on-brand` | `#201C19` | `#201C19` |
| `--success` | `#067647` | `#47CD89` |
| `--danger` | `#B42318` | `#F97066` |
| `--warning` | `#B45309` | `#FBBF24` |
| `--info` | `#1D4ED8` | `#93C5FD` |

Rules:

- Brand orange is the only accent.
- Primary buttons: `bg-button-primary text-button-primary-text` with charcoal label.
- Income and paid states use `--success`. Unpaid and errors use `--danger`. Warnings use `--warning`. None of these reuse brand orange as a status color.
- In-app wordmark stays `LogoWordmark` with `tone="orange"` in both themes.
- Components use tokens (`bg-bg`, `bg-surface`, `bg-sunken`, `text-ink`, `text-muted`, `border-line`), not raw hex.

### Type, shape, icons

- Font: Estedad Variable. Body weight 500. Headings `font-black` / 800.
- Surfaces and cards: `rounded-2xl`.
- Inputs: `inputClass` from `front/src/components/ui.ts` (`rounded-xl`, `border-line`, `bg-surface`, brand focus ring).
- Buttons: pill. Use `primaryButton`, `secondaryButton`, `ghostButton`, `dangerButton`.
- Compact in-card actions may use `h-12` or `h-11` with the same pill language, matching Settings.
- Chips: `chipClass(active)`.
- Selects: `FieldSelect`.
- Icons: Phosphor only. Active nav icons use `weight="fill"`. Inactive use `regular`. Decorative icons `aria-hidden`.
- Sheets: existing `Sheet` (`rounded-t-[24px]`, `bg-surface`, z-40).
- Toasts: existing `ToastViewport`.
- Focus: existing `:focus-visible` ring with `--focus`. Text inputs, textareas, and selects keep one focus treatment: brand border and the soft brand ring, without the outer outline.

### Shell

- App routes live in the existing `/app` shell: `max-w-[440px]`, `bg-bg`, `md:border-x md:border-line`.
- Main padding stays `pb-48`.
- Page inset: `px-5`. Top inset: `pt-[max(env(safe-area-inset-top),1.5rem)]` on section pages, matching Settings and Reports. Day view keeps its own header.
- Persian is default: `lang="fa"` `dir="rtl"`. English locale stays available and flips to LTR.
- Persian digits via `formatNumber`, `localizeDigits`, `formatMoney`, `Money`.
- Times: 24-hour, `formatTime` / `formatDateTime`, example `۱۴:۰۷`.
- Dates: Jalali when locale is `fa`.
- Amount inputs: `dir="ltr"`, thousand separators, Persian or Latin digits accepted, same as transaction amount fields.
- Phone, card number, and invite URLs: `dir="ltr"` inside the RTL page.
- Z-index: nav 30, sheet 40, toast 50, release notes 60.
- `/admin` is outside the `/app` shell. It still uses the same tokens, Estedad, Phosphor, and shape system.

### Shared page chrome

Section pages use this header pattern from Categories and Portfolio:

1. Back link: `inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-muted`, Phosphor `CaretLeft` `size={16}` `weight="bold"` with `rtl:rotate-180`.
2. `h1` `text-2xl font-black tracking-tight`.
3. Optional subtitle `text-sm leading-relaxed text-muted`.

List rows that navigate use the Settings link card:

`flex items-center gap-3 rounded-2xl bg-sunken p-3 active:scale-[0.99]`

with a `size-10` or `size-11` `rounded-xl bg-brand-soft text-brand-ink` icon well, title `font-bold`, hint `text-xs text-muted`, and `CaretRight size={18} weight="bold" className="shrink-0 text-faint rtl:rotate-180"`.

Empty states match Day and Portfolio:

`rounded-2xl border border-dashed border-line px-5 py-7`, optional `size-12 rounded-2xl bg-sunken` icon well, bold title, muted body, then a primary action.

Loading: pulse skeletons `animate-pulse rounded-2xl bg-sunken motion-reduce:animate-none`, same language as `AppSkeleton`. Do not use a generic circular spinner as the page loader.

Errors: inline `role="alert"` `text-sm font-semibold text-danger`. Transient success uses the existing toast.

Forms:

- Label above the field, `text-sm font-medium`.
- Helper under the field, `text-xs leading-relaxed text-muted`.
- Field error under the field, `text-sm text-danger`.
- Invalid field: `aria-invalid="true"` so `inputClass` applies `border-danger`.
- Placeholder is never the only label.

### Auth and privacy rules that affect UI

- Daily, Savings, Reports, Settings, Add, SMS, and receipts stay usable with no account.
- Login is required only for Dongi Dongi, profile, and Dongi APIs.
- Personal transactions, balances, assets, SMS text, and backups never appear in Dongi or admin UI.
- Dongi amounts are stored as integer rial on the server. Display follows the viewer settings currency with existing `Money` conversion.
- If settings currency is toman and a rial share is not divisible by 10, show that share in rial so the split stays exact.
- Room members see nicknames. Do not show another member phone number in the room UI. The room API returns phones; the client must omit them from member rows.
- Card numbers are visible to room members because they are needed to settle. Admin may also see them. Mask nothing in the room after the user is a member; copy is the action.
- Session cookie is httpOnly. The UI never stores the password.
- Creating a Dongi Dongi account requires an unchecked-by-default checkbox that accepts the Terms and Conditions. The words «قوانین و مقررات» link to `/terms`. Signup stays blocked until the box is checked, and `POST /auth/signup` rejects a request that does not send `acceptedTerms: true` with the current terms version.
- A signed-in user whose stored terms version is missing or older than the current version sees the full-screen terms gate only after opening Dongi Dongi. The gate shows the current terms, stays open until the user checks acceptance and confirms, and does not close on Escape. `POST /auth/me/terms` records the acceptance. Until then, Dongi Dongi APIs return `terms_required`. The daily ledger, savings, settings, and profile stay usable without that gate.
- `/terms` is the public Terms and Conditions page. Settings and the landing footer also link to it.

### Locale strings

Persian copy below is canonical. English locale must ship matching strings. Implementer adds both to `front/src/lib/i18n.ts`. Do not leave Persian screens with English fallbacks.

---

## 2. Nav label decision

**Keep the full Persian label `دنگی دنگی` in the bottom nav and as the page title.**

Measured in Chromium with Estedad, weight 500, `text-xs` (12px), shaped Persian:

| Label | Width at 12px |
| --- | --- |
| روزانه | 27.6px |
| دنگی دنگی | 51.5px |
| پس‌انداز | 41.3px |
| افزودن | 35.0px |
| گزارش‌ها | 43.7px |
| تنظیمات | 43.1px |

Six equal slots on a 440px bar are 73.3px each. `دنگی دنگی` fits with about 11px spare on each side. It is the longest Persian label and still readable. Do not shorten it to `دنگی`.

English `Dongi Dongi` is 65.1px at 12px. It fits 440px and fails at 360px (slot 60px). English nav label is `Dongi`. English page title is `Dongi Dongi`.

If the viewport is narrower than 360px, keep all six Persian labels on one line at `text-[11px]`. Never wrap a nav label onto two lines. Never ellipsize `دنگی دنگی` at 360px or wider.

---

## 3. Six-slot bottom nav

**File:** `front/src/components/bottom-nav.tsx`  
**Purpose:** Add Dongi Dongi as a permanent section without moving Add off the raised control.

### Order

Persian RTL, reading from the right:

1. روزانه → `/app`
2. دنگی دنگی → `/app/dong`
3. پس‌انداز → `/app/reports/savings`
4. افزودن → opens the existing add sheet
5. گزارش‌ها → `/app/reports`
6. تنظیمات → `/app/settings`

DOM order in the RTL grid is that same sequence, so the first item sits on the right.

English LTR, reading from the left: Day, Dongi, Savings, Add, Reports, Settings.

Add is the fourth slot. With six slots it sits slightly off geometric center. Keep it as the raised control anyway. Do not move Add to slot 3 or 4 from the left in Persian.

### Layout

Keep the current nav chrome:

- Fixed wrapper `max-w-[440px]`, `z-30`
- Bar: `border-t border-line bg-bg/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl`
- Grid: `grid-cols-6 items-end overflow-visible` (was `grid-cols-5`)
- Section items: `h-16`, icon 24, label `text-xs font-medium`, gap-1
- Active: `text-brand-ink`, icon fill
- Inactive: `text-muted`, icon regular
- Add: same raised `size-14` orange circle, `-mt-6`, `Plus` 24 bold, `text-on-brand`, existing orange shadow, label `افزودن` in `text-brand-ink`
- Keep `data-tour-target="add"` and existing tour targets for day, savings, reports
- Add `data-tour-target="dong"` on the Dongi item. Do not insert a new tour step in this change unless product later asks.
- Keep `PoweredByCredit` under the grid

### Dongi icon

Phosphor `UsersThree`. Do not use a wallet, coin stack, or a second brand mark.

### Active matching

- `/app` exact
- `/app/dong`, `/app/dong/*`, `/app/login`, `/app/signup`, `/app/profile` activate Dongi Dongi
- Savings and Reports keep current rules
- `/app/settings` and `/app/settings/*` activate Settings
- `/app/profile` is reached from Settings, but the account belongs to Dongi login, so Dongi stays active

### Logged-out tap

Tapping دنگی دنگی while logged out goes to `/app/login?next=/app/dong`. Daily, Savings, Reports, Settings, and Add stay reachable with no redirect.

### Dark mode

Same tokens as today. Active label uses `--brand-ink` (`#FFB089` in dark). Bar background `bg-bg/90` becomes charcoal. Raised Add stays `#E6531E` with charcoal plus icon.

### Copy

| Key | fa | en |
| --- | --- | --- |
| `nav.day` | روزانه | Day |
| `nav.dong` | دنگی دنگی | Dongi |
| `nav.portfolio` | پس‌انداز | Savings |
| `nav.add` | افزودن | Add |
| `nav.reports` | گزارش‌ها | Reports |
| `nav.settings` | تنظیمات | Settings |
| Dongi page title | دنگی دنگی | Dongi Dongi |

---

## 4. `/app/login` and `/app/signup`

**Purpose:** Create or restore a Dongi session. These pages are not a gate for the personal ledger.

**Routes:** `/app/login`, `/app/signup`  
**Query:** `next` optional. Allow only same-origin paths that start with `/app/`. Default `next` is `/app/dong`. After invite auth, `next` is the invite URL.

If `/auth/me` already returns a user, skip the form and replace to `next`.

### Layout

Keep the app shell and bottom nav.

```
[دخل wordmark, orange, height 28]
ورود به دنگی دنگی
دفتر روزانه بدون حساب کار می‌کند. ورود فقط برای گروه‌های دنگی دنگی است.

شماره موبایل
[09xxxxxxxxx]

رمز عبور
[••••••••]  [eye]

[ورود]
حساب ندارید؟ ساخت حساب
بازگشت به روزانه
```

Signup inserts nickname between phone and password.

Page stack: `flex flex-col gap-7 px-5 pt-[max(env(safe-area-inset-top),1.5rem)]`.

Wordmark links to `/`. Title and body sit under it.

Form card: `rounded-2xl bg-sunken p-4 flex flex-col gap-4`. Fields use `inputClass`. Primary submit uses `primaryButton`. Secondary switch uses `ghostButton` or a `text-sm font-semibold text-brand-ink` link.

### Fields

**Phone**

- Label: `شماره موبایل`
- `type="tel"` `inputMode="tel"` `autoComplete="tel"` `dir="ltr"` `className={inputClass}`
- Accept Persian, Arabic, or Latin digits, `+98`, `0098`, spaces
- Normalize with the same rules as `back/src/phone.ts`: result must match `09` + 9 digits
- Helper: `با ۰۹ شروع شود. رقم فارسی هم پذیرفته می‌شود.`
- Error: `شماره موبایل معتبر وارد کنید.`

**Nickname (signup only)**

- Label: `نام نمایشی`
- 2 to 32 characters after trim and collapsing spaces
- Helper: `همین نام را اعضای گروه می‌بینند.`
- Error: `نام نمایشی باید بین ۲ تا ۳۲ نویسه باشد.`

**Password**

- Label: `رمز عبور`
- Login: `autoComplete="current-password"`
- Signup: `autoComplete="new-password"`
- Signup length 6 to 72
- Trailing icon button inside the field wrap: Phosphor `Eye` / `EyeSlash`, `aria-label` `نمایش رمز` / `پنهان کردن رمز`
- Helper on signup: `حداقل ۶ نویسه.`
- Error: `رمز عبور باید حداقل ۶ نویسه باشد.`

### Actions and links

Login primary: `ورود`  
Signup primary: `ساخت حساب`  
Busy: `در حال ورود…` / `در حال ساخت حساب…`  
Login footer: `حساب ندارید؟` + link `ساخت حساب` to `/app/signup` preserving `next`  
Signup footer: `حساب دارید؟` + link `ورود` to `/app/login` preserving `next`  
Back: `بازگشت به روزانه` → `/app`

### States

**Loading session check:** three sunken pulse bars in the form card. Title can stay visible.

**Submitting:** disable fields and button, keep labels.

**Errors**

| API | UI |
| --- | --- |
| `invalid_input` | Field errors as above |
| `invalid_credentials` | Form alert: `شماره موبایل یا رمز عبور نادرست است.` |
| `phone_taken` | Phone error: `این شماره قبلاً ثبت شده. وارد شوید.` plus the login link |
| HTTP 429 | Form alert: `تلاش‌های ورود زیاد بود. کمی بعد دوباره امتحان کنید.` |
| Network / 500 | Form alert: `الان ورود ممکن نیست. اتصال را بررسی کنید.` |
| Offline | Same network alert. Do not pretend login succeeded. |

Success toast is optional. Navigate immediately to `next`.

### Dark mode

Form card `bg-sunken`. Inputs `bg-surface`. Primary button stays orange with charcoal text. Wordmark stays orange. Error text uses dark `--danger` `#F97066`.

### Copy

Login title: `ورود به دنگی دنگی`  
Login body: `دفتر روزانه بدون حساب کار می‌کند. ورود فقط برای گروه‌های دنگی دنگی است.`  
Signup title: `ساخت حساب دنگی دنگی`  
Signup body: `با شماره موبایل حساب بسازید تا گروه بسازید یا با لینک دعوت وارد شوید.`

---

## 5. Settings account card

**File:** `front/src/components/settings-view.tsx`  
**Purpose:** Show Dongi identity when logged in. Offer login when logged out. Personal settings stay unchanged.

Place the card directly under the `تنظیمات` title, above the onboarding replay row.

### Logged in

Tappable card, same language as the categories link:

- Icon well: profile photo if the user set one, otherwise the default user mark, `size-10`
- Title: nickname, `font-bold`, truncate
- Hint: phone with Persian digits, grouped `۰۹۱۲ ۳۴۵ ۶۷۸۹`, `text-xs text-muted`, `dir="ltr"`
- Trailing caret
- `href="/app/profile"`
- Accessible name: `حساب دنگی دنگی، {nickname}`

Do not put logout on this card.

### Logged out

Same card chrome, not a second visual style.

- Icon: `SignIn`
- Title: `ورود برای دنگی دنگی`
- Hint: `دفتر روزانه روی همین دستگاه می‌ماند.`
- `href="/app/login?next=/app/dong"`

### Loading

If session check is in flight, show a sunken pulse row of the same height. Do not flash the logged-out card and then swap.

### Error

If `/auth/me` fails with network error, show the logged-out card. Dongi itself will ask again.

### Dark mode

Card `bg-sunken`. Icon well `bg-brand-soft`. Hint `text-muted`.

### Copy

Section is the card itself. No extra heading required. Optional visually hidden heading: `حساب دنگی دنگی`.

---

## 6. `/app/profile`

**Purpose:** View and edit nickname, see phone, log out.  
**Auth:** required. Logged-out visitors go to `/app/login?next=/app/profile`.

### Layout

```
‹ تنظیمات
حساب دنگی دنگی

تصویر پروفایل
[photo or default mark]
[انتخاب تصویر]

نام نمایشی
[ مینا ]

شماره موبایل
۰۹۱۲ ۳۴۵ ۶۷۸۹
شماره قابل تغییر نیست.

[ذخیره نام]

[خروج از حساب]
```

Back link goes to `/app/settings`, label `تنظیمات`.

Nickname uses `inputClass`. Phone is read-only text in a `rounded-xl bg-sunken px-4 py-3` row, `dir="ltr"`, Persian digits.

Save: `primaryButton`. Disabled until the nickname changes and is valid.

Logout: `dangerButton` with Phosphor `SignOut`. First tap changes the button label to `خروج انجام شود؟`. Second tap calls `/auth/logout`, clears client session state, toast `از حساب خارج شدید.`, then `/app/settings`. Tapping elsewhere or waiting does not log out. This matches the two-step confirm used for destructive Settings actions.

Phone cannot be edited. There is no password-change UI in this spec because the API has none.

### States

**Loading:** pulse title, pulse field, pulse button.

**Saving:** button `در حال ذخیره…`.

**Success:** toast `نام نمایشی ذخیره شد.` Stay on the page. Settings card must show the new nickname when the user goes back.

**Errors**

- Invalid nickname: field error `نام نمایشی باید بین ۲ تا ۳۲ نویسه باشد.`
- 401: redirect to login with `next=/app/profile`
- Network: alert `ذخیره انجام نشد. اتصال را بررسی کنید.`

**Logout error:** toast `خروج انجام نشد.` Stay logged in.

### Dark mode

Read-only phone row `bg-sunken`. Danger logout uses dark danger tint. Page background charcoal.

### Copy

Title: `حساب دنگی دنگی`  
Nickname label: `نام نمایشی`  
Phone label: `شماره موبایل`  
Phone helper: `شماره قابل تغییر نیست.`  
Save: `ذخیره نام`  
Logout: `خروج از حساب`  
Logout confirm: `خروج انجام شود؟`

---

## 7. `/app/dong` room list

**Purpose:** List rooms the user belongs to, create a room, explain the 3 owned-room limit.  
**Auth:** required. Logged-out: `/app/login?next=/app/dong`.

### Layout

```
دنگی دنگی
خرج مشترک را در گروه ثبت کنید. دفتر روزانه جدا می‌ماند.

[ساخت گروه]
۲ از ۳ گروه ساخته‌شده

گروه‌های شما
[image] سفر شمال
        ۴ عضو · سازنده
[image] ناهار جمعه
        ۳ عضو
```

Header uses the section title pattern. No back link: this is a root nav destination.

Primary action: `primaryButton` `ساخت گروه` with Phosphor `Plus`. Goes to `/app/dong/new`.

Quota line under the button: `{owned} از ۳ گروه ساخته‌شده`, Persian digits. `ownedCount` and `ownedLimit` come from `GET /rooms`. Joined rooms do not count.

If `ownedCount >= 3`:

- Disable `ساخت گروه` (`disabled:opacity-45`)
- Show helper: `سقف ساخت ۳ گروه پر است. هنوز می‌توانید با لینک دعوت به گروه دیگران بپیوندید.`
- Direct visit to `/app/dong/new` shows the same limit state and a back link, and does not submit.

Room list: vertical stack `gap-2.5`. Each row is the Settings-style sunken link to `/app/dong/{id}`:

- Thumbnail `size-12 rounded-2xl object-cover bg-surface`. If no image, `UsersThree` in `bg-brand-soft text-brand-ink`. Until a room photo loads, keep that same `UsersThree` mark in the well. If the photo fails, keep the mark.
- Name `font-bold truncate`
- Meta `text-xs text-muted`: `{n} عضو` and, if `owned`, ` · سازنده`
- Caret

Sort is API order: `updated_at` descending.

### Empty state

Dashed empty card:

- Icon: `UsersThree` duotone
- Title: `هنوز گروهی ندارید`
- Body: `یک گروه بسازید یا لینک دعوت را باز کنید. هر نفر حداکثر ۳ گروه می‌سازد.`
- Primary: `ساخت گروه`

### Loading

Header stays. Then three pulse rows `h-16 rounded-2xl bg-sunken`.

### Errors

- 401: login redirect
- Network: sunken alert `فهرست گروه‌ها بارگذاری نشد.` + `secondaryButton` `تلاش دوباره`
- Offline: same alert, copy `برای دنگی دنگی به اینترنت وصل شوید.` Daily ledger remains available from the nav.

### Dark mode

List rows `bg-sunken`. Thumb fallback `bg-brand-soft`. Disabled create stays orange at 45% opacity.

### Copy

Title: `دنگی دنگی`  
Subtitle: `خرج مشترک را در گروه ثبت کنید. دفتر روزانه جدا می‌ماند.`  
Create: `ساخت گروه`  
Quota: `{n} از ۳ گروه ساخته‌شده`  
Owner badge in meta: `سازنده`  
Member count: `{n} عضو`

---

## 8. `/app/dong/new` create and edit

**Purpose:** Name a room and optionally set an image.  
**Create route:** `/app/dong/new`  
**Edit route:** `/app/dong/new?room={roomId}`  
**Auth:** required. Edit is owner only. Non-owner opening edit goes back to the room with toast `فقط سازنده می‌تواند گروه را ویرایش کند.`

Create API accepts name only. Image uploads after the room exists: `POST /rooms/:id/image`.

### Layout

```
‹ دنگی دنگی          or  ‹ گروه
ساخت گروه                 ویرایش گروه

نام گروه
[ سفر شمال ]

تصویر گروه (اختیاری)
[preview  or  empty sunken well]
[انتخاب تصویر]
[حذف تصویر]   only if a preview exists

[ساختن گروه]   or  [ذخیره تغییرات]
```

Back: create → `/app/dong` label `دنگی دنگی`. Edit → `/app/dong/{id}` label `گروه`.

Name field:

- Label `نام گروه`
- 2 to 40 characters after trim
- Helper `مثلاً سفر شمال یا ناهار جمعه.`
- Error `نام گروه باید بین ۲ تا ۴۰ نویسه باشد.`

Image:

- Optional
- Accept `image/jpeg`, `image/png`, `image/webp`
- Max 4 MB, matching `back/src/files.ts`
- Picker: hidden file input + `secondaryButton` `انتخاب تصویر` with Phosphor `Image`
- Preview: `max-h-48 w-full rounded-2xl object-cover bg-sunken`. Until the preview loads, show the `Image` mark in that well.
- Remove: `ghostButton` `حذف تصویر` clears the local preview. On edit, removing an existing image is local-only unless a later API can clear `image_path`. Current API can replace the image and cannot delete it. If the user removes a preview of an already saved image, keep the saved image and toast `حذف تصویر ذخیره‌شده در این نسخه ممکن نیست.` Do not invent a delete endpoint in the UI.

### Create submit

1. Validate name
2. `POST /rooms`
3. If a file is chosen, `POST /rooms/:id/image`
4. If image upload fails, still open the room and toast `گروه ساخته شد. تصویر ذخیره نشد.`
5. Success: open `/app/dong/{id}`

If `POST /rooms` returns `room_limit`, show the limit helper and do not navigate.

### Edit submit

1. `PATCH /rooms/:id` with `{ name }` (card number is edited on the room page, not here)
2. If a new file is chosen, upload image
3. Toast `گروه ذخیره شد.` Return to the room

### States

**Loading edit:** pulse name field and preview well.

**Busy:** primary label `در حال ساختن…` / `در حال ذخیره…`

**Errors**

- `invalid_input`: name error
- `unsupported_type` or 415: `فقط تصویر JPEG، PNG یا WebP پذیرفته می‌شود.`
- File over 4 MB: `حجم تصویر باید کمتر از ۴ مگابایت باشد.`
- 403: toast and return to room
- 404: `گروه پیدا نشد.` + link back to list
- Network: `ذخیره انجام نشد. اتصال را بررسی کنید.`

**Limit empty/block on create:** dashed card, title `سقف ساخت گروه پر است`, body `حداکثر ۳ گروه می‌توانید بسازید. برای پیوستن به گروه دیگران لینک دعوت را باز کنید.`, action `بازگشت به دنگی دنگی`.

### Dark mode

Preview well `bg-sunken`. File button secondary sunken. Page charcoal.

### Copy

Create title: `ساخت گروه`  
Edit title: `ویرایش گروه`  
Name: `نام گروه`  
Image: `تصویر گروه (اختیاری)`  
Pick: `انتخاب تصویر`  
Remove: `حذف تصویر`  
Create submit: `ساختن گروه`  
Edit submit: `ذخیره تغییرات`

---

## 9. `/app/dong/[roomId]` room

**Purpose:** Members, debts, owner expense calculator, card number, receipts, chat.  
**Auth:** required. Non-member: `این گروه برای شما نیست.` + link to `/app/dong`. Missing room: `گروه پیدا نشد.`

Owner and member see the same page. Owner-only controls are hidden for members, not merely disabled.

### Layout

Each room section is its own tab. The tab row sits under the header and shows one panel at a time. Tabs use a four-column segmented control (`rounded-2xl bg-sunken p-1`). The active tab is `bg-brand text-on-brand`. Persist the open tab in `?tab=` (`summary` default, omit the query; `expenses`, `receipts`, `chat`).

Tab labels: `خلاصه` `خرج‌ها` `رسیدها` `گفتگو`

If the chat tab is not open and the room has unread messages from other members, show that count on the chat tab with Persian digits. Opening the chat tab marks those messages read. When the signed-in user has any unread Dongi message, the bottom-nav `دنگی دنگی` item shows the same unread total. Logged-out visitors see no badge. `GET /rooms` returns `unread_count` on each group and `unreadTotal`.

```
‹ دنگی دنگی                         [share] ویرایش
[72px image]  سفر شمال
              ۴ عضو

[خلاصه] [خرج‌ها] [رسیدها] [گفتگو]

خلاصه
  مانده‌ها
  شماره کارت
  اعضا
  حذف گروه (owner)
```

Debts, card, members, and delete room live on `خلاصه`. Expenses, receipts, and chat each occupy their own tab. Do not stack the four sections on one scrolling page.

Header:

- Back to `/app/dong`
- Room image `size-[72px] rounded-2xl object-cover`. Fallback icon well. Until the photo loads, show `UsersThree` in that well. If the photo fails, keep the mark.
- Profile photos, bank marks, and receipt thumbnails keep their relevant default (`UserCircle`, `Bank`, or `Receipt`) until the image loads, and again if it fails. Do not replace the approved wordmark with typed text while it loads.
- `h1` room name
- Meta: `{n} عضو`
- Owner actions sit on the top row: a share icon, then `ویرایش`
- The share icon opens a sheet titled `لینک دعوت`. Its items are `اشتراک لینک` when `navigator.share` exists, and `کپی لینک دعوت`
- Owner: text button `ویرایش` → `/app/dong/new?room={id}`
- `کپی لینک دعوت` copies `origin + invitePath`. Toast `لینک دعوت کپی شد.` The share icon stays in the header on every tab.

Keep `pb-48` on other tabs so content clears the raised Add button. On the chat tab, the room fills the viewport and the composer sits just above the raised Add button. Messages stick to the bottom of the thread when the history is short. On chat, use a compact header (`size-11` image, `text-lg` title) so more of the thread stays visible.

### Debts (`خلاصه`)

Source: `debts[]` from `GET /rooms/:id`.

Above the list, one summary card `rounded-2xl bg-sunken`: label `ماندهٔ باز`, total unpaid `Money`, and `۱ نفر هنوز بدهکار است` / `{n} نفر هنوز بدهکارند`. When nothing is unpaid, the card says `همه تسویه‌اند`.

Member rows share one `rounded-2xl bg-sunken` list, separated by `border-line`. Each row: avatar, nickname plus ` · شما` on the viewer’s own row, status `تسویه` or `بدهکار`, and the unpaid amount when not settled. The viewer’s own unpaid row uses `bg-danger/10`. Owner sees `تسویه در خرج‌ها` on an unpaid member row; that button opens the expenses tab. Do not add a bulk paid API.

If the viewer’s own `unpaid_rial` is greater than 0, show a status banner under the room header and above the tab row on every tab: `شما هنوز بدهکار هستید` and the unpaid amount, both `text-danger` on `bg-danger/10`. Hide the banner when that member is settled.

Owner may mark a member paid from this list only as a shortcut that marks every unpaid share of that member. If that bulk action is not in the API, omit the shortcut and keep paid toggles on each expense share. Current API toggles one share: `PATCH /rooms/:id/shares/:expenseId/:userId`. Do not fake a bulk endpoint. Debt rows are read-only summaries. Paid toggles live on expense shares.

Empty debts (no expenses yet): muted line `هنوز خرجی ثبت نشده.`

### Card number

16 digits. Display grouped in fours with `-`, Persian digits, `dir="ltr"`, `tabular-nums`. After six digits, identify the issuing bank from the published card BIN. Show the bank name, and the landing bank logo when that bank has one. If the BIN is not in the published list, show `بانک شناسایی نشد`. The card sheet formats digits in fours with `-` while typing.

Copy button: Phosphor `Copy`, toast `شماره کارت کپی شد.`

Owner, no card yet: `secondaryButton` `ثبت شماره کارت` opens a Sheet:

- Title `شماره کارت`
- Description `۱۶ رقم کارت را وارد کنید. اعضا برای تسویه آن را می‌بینند.`
- Input `dir="ltr"` `inputMode="numeric"` `inputClass`, accept Persian digits, spaces, and hyphens
- Strip non-digits, require `^\d{16}$`
- Error `شماره کارت باید ۱۶ رقم باشد.`
- Save `PATCH /rooms/:id` `{ cardNumber }`
- Optional `حذف شماره کارت` sends empty card

Members with no card: muted `سازنده هنوز شماره کارت نگذاشته.`

### Members

List nicknames in join order. Owner row meta `سازنده`. Current user meta `شما`. No phones.

### Expenses and calculator

List newest first. Card `rounded-2xl bg-sunken`:

- Title, total `Money`, time `formatDateTime`, and progress `{paid} از {total} تسویه`
- Share rows sit in the same card, separated by `border-line`. Each row: avatar, nickname plus ` · شما` for the viewer, status `تسویه` or `بدهکار`, share amount. The viewer’s own unpaid row uses `bg-danger/10`
- Each expense shows `پرداخت‌کننده: {nickname}` for the member who recorded it. That member’s share starts settled and has no paid toggle.
- Owner sees a full-width `h-10` pill under every share except the payer’s: unpaid `ثبت تسویه` (`bg-success/12 text-success`), paid `برگشت به بدهکار` (`bg-surface text-ink`). Calls the share PATCH. Disable the pills while a share save is in flight.

Any member primary: `ثبت خرج` opens Sheet `ثبت خرج`.

Calculator sheet, top to bottom:

1. Title field. Label `عنوان خرج`. Empty title saves as API default `خرج`. Placeholder is not the label. Helper optional.
2. Amount field. Label `مبلغ کل`. Settings currency. `dir="ltr"`. Convert to integer `amountRial` before POST. Amount must be > 0.
3. Split chips: `مساوی` (default) and `دستی`.
4. Equal mode: helper `مبلغ بین همهٔ اعضا تقسیم می‌شود.` Preview list of nickname + computed share. Compute with the same remainder rule as `equalSplit`: leftover 1 rial goes to the first members in the members array order. Show the preview so the member sees unequal rial leftovers.
5. Custom mode: one amount field per member, including owner. Live remainder line: `مانده تقسیم: {amount}`. Remainder must be 0. If not 0, primary stays disabled and remainder uses `text-danger`. Zero-amount shares are allowed by the API (`amount_rial >= 0`) but at least the total must match.
6. Primary `ثبت خرج`. Busy `در حال ثبت…`.

On success close the sheet, refresh room, toast `خرج ثبت شد.`

Every member sees `ثبت خرج`. `POST /rooms/:id/expenses` accepts any member of the group.

Expense empty: dashed card `هنوز خرجی در این گروه نیست.` Body `مبلغ را وارد کنید تا بین اعضا تقسیم شود.`

### Receipts

Grid `grid-cols-2 gap-2`. Each image `rounded-2xl object-cover aspect-square bg-sunken`. Until a receipt loads, show `Receipt` in the well. Tap opens Sheet with the full image `max-h-[70dvh] object-contain`, with the same receipt mark until that image loads.

Owner: `secondaryButton` `افزودن رسید` with `Camera` / file picker, same type and 4 MB limits as room image. Members cannot upload.

Empty: muted `هنوز رسیدی گذاشته نشده.`

Receipt images load from the authenticated files route. Do not put receipt blobs in IndexedDB.

### Chat

Load `GET /rooms/:id/messages` (up to 200, oldest first). Join Socket.IO room id and append `message` events. Deduplicate by id.

Chat looks like a messenger thread inside Dakhl tokens. Do not copy Telegram blue, Telegram doodles, or invent a second accent. The thread sits on a warm patterned wall (`--chat-wall` plus the original `/brand/chat-wall.svg` mask). Bubbles use `--chat-own` and `--chat-other`.

Bubble layout:

- Own messages: align to inline-end, `bg-[var(--chat-own)] text-ink`. Light `--chat-own` is brand mixed into surface. Dark `--chat-own` is brand mixed into `--brand-soft`.
- Others: align to inline-start, `bg-[var(--chat-other)] text-ink`. Light `--chat-other` is `--surface`. Dark `--chat-other` is `--elevated`.
- Consecutive messages from the same person on the same day group tightly. The last bubble in a group keeps a small outer tail corner (`rounded-[18px]` with a 4px outer corner).
- Nickname `text-[12px] font-bold text-brand-ink` on the first bubble of another member’s group. Own bubbles omit nickname.
- Each member’s profile photo sits beside the last bubble of a group. If they have no photo, show the default user mark. Until a photo loads, keep that default mark.
- Time sits inside the bubble at the bottom inline-end, `text-[11px]`, own time `--chat-own-time`, other time `--chat-other-time`, 24h Persian digits
- Own undeleted messages show one tick (`Check`) after the message is sent, and two ticks (`Checks`) after at least one other member has read the room. Accessible names: `ارسال شد` and `دیده شد`. Other members’ messages have no ticks. Deleted messages have no ticks.
- Date pills centered above the first message of each day: `امروز`, `دیروز`, otherwise `formatDayLong`. Pill fill is `--chat-date`.
- Body `text-[15px] leading-snug`, `dir="auto"`, preserve line breaks
- A reply shows a quote inside the bubble: the original nickname and a one-line snippet. If the original was deleted, the snippet is `این پیام حذف شد`.
- A deleted message stays in the thread as italic muted `این پیام حذف شد`.
- Tap, long-press, or context menu opens a sheet `گزینه‌های پیام` with `پاسخ`. The author of an undeleted message also sees `حذف پیام`, then `پیام حذف شود؟`.
- Stick to the latest message unless the user has scrolled up

Composer: one rounded tray (`rounded-[22px] border border-line bg-surface`) holding a borderless textarea that grows from one line up to 120px, max 1000 chars, Enter sends, Shift+Enter inserts a newline. The tray uses one focus treatment: brand border and the soft brand ring. Composer text is `text-base` (16px) so focusing it does not zoom the page. Circular brand send button with Phosphor `PaperPlaneTilt`. Empty send disabled. Counter appears after 900: `{n} / ۱۰۰۰`. While replying, a strip above the field shows `پاسخ به {name}`, the snippet, and a cancel control `لغو پاسخ`. Send posts `replyTo` with the body. A failed send keeps the draft and the reply strip.

`DELETE /rooms/:id/messages/:messageId` soft-deletes only the author’s own message. Members then see the deleted placeholder. The row stays in the database so admin can still read the original body, marked `حذف‌شده`.

Seen is true when any other member’s `last_read_at` is at or after the message time. Opening the chat tab and the 2.5s poll both mark the room read, and the next poll refreshes ticks.

On a coarse-pointer phone, the open chat tab does not pinch-zoom, double-tap zoom, or zoom when the composer is focused. Leaving the chat tab restores the normal viewport. Message scrolling and typing stay available.

Chat empty: centered pill `هنوز پیامی نیست. برای هماهنگی تسویه بنویسید.`

If the socket drops, keep the composer, show `text-xs text-warning` `اتصال گفتگو قطع شد. پیام‌های جدید ممکن است دیر برسند.` Retry join on reconnect. Sending still uses POST.

### Owner destructive action

At the bottom, owner only: `dangerButton` `حذف گروه`. Two-step: second label `گروه حذف شود؟`. Then `DELETE /rooms/:id`, toast `گروه حذف شد.`, go to `/app/dong`. Members never see this. Delete hides the group from the owner, members, lists, invites, and the 3-group create limit. Messages, expenses, receipts, members, and files stay in the database. Admin can still read a deleted group and its log.

### Loading

Pulse header, pulse chips, four pulse cards.

### Errors

- Room fetch fail: alert + retry
- Share toggle fail: toast `وضعیت پرداخت ذخیره نشد.` revert the toggle
- Expense fail `share_mismatch`: sheet error `جمع سهم‌ها باید برابر مبلغ کل باشد.`
- Expense fail `invalid_amount`: `مبلغ معتبر وارد کنید.`
- Message fail: toast `پیام ارسال نشد.` keep the draft
- Message delete fail: toast `پیام حذف نشد.`
- 403/404 as above

### Dark mode

Own chat bubble uses `--chat-own` (brand mixed into `#3A261C`). Other bubbles use `--elevated`. Chat wall is a mix of `--backdrop` and `--bg`, with the same pattern mask at lower opacity. Paid `text-success` `#47CD89`. Debtor `text-danger` `#F97066`. Card number `text-ink`. Image wells `bg-sunken`. Do not invert photos.

### Copy summary

Back: `دنگی دنگی`  
Edit: `ویرایش`  
Invite share icon: `اشتراک لینک`  
Invite copy: `کپی لینک دعوت`  
Invite share: `اشتراک لینک`  
Debts heading: `مانده‌ها`  
Settled: `تسویه`  
Debtor: `بدهکار`  
Card heading: `شماره کارت`  
Members heading: `اعضا`  
Owner role: `سازنده`  
You: `شما`  
Expenses heading: `خرج‌ها`  
Add expense: `ثبت خرج`  
Receipts heading: `رسیدها`  
Add receipt: `افزودن رسید`  
Chat heading: `گفتگو`  
Send: `ارسال`  
Reply: `پاسخ`  
Delete message: `حذف پیام`  
Deleted message: `این پیام حذف شد`  
Delete room: `حذف گروه`

---

## 10. `/app/dong/join/[token]`

**Purpose:** Invite landing, then login or signup, then join.  
**Auth:** landing is public. Join requires a session. The page metadata describes the invite. Title is the group name. Description says the link is a Dongi Dongi invite. If the group has an image, Open Graph and Twitter previews use `/api/backend/files/invites/{token}`. Share also sends that description with the link. A deleted or missing invite falls back to generic invite metadata and the app icon.

### Flow

1. Open `/app/dong/join/{token}`
2. `GET /invites/:token` with no login
3. Show room name, image, owner nickname. Until the invite photo loads, show `UsersThree` in the image well.
4. If logged out: primary `ورود و پیوستن` → `/app/login?next=/app/dong/join/{token}` and secondary `ساخت حساب و پیوستن` → `/app/signup?next=...`
5. If logged in: primary `پیوستن به گروه` → `POST /invites/:token/join`
6. Success: replace to `/app/dong/{roomId}`
7. If already a member, join still succeeds (`ON CONFLICT DO NOTHING`) and opens the room

Keep bottom nav. Dongi item is active.

### Layout

```
دعوت به دنگی دنگی
[image]
سفر شمال
مینا شما را به این گروه دعوت کرده.

[ورود و پیوستن]
[ساخت حساب و پیوستن]
دفتر روزانه با این دعوت جابه‌جا نمی‌شود.
```

Logged-in variant replaces the two auth buttons with `پیوستن به گروه`.

Image `w-full max-h-48 rounded-2xl object-cover`. Fallback well `h-32 rounded-2xl bg-sunken` with `UsersThree`.

### States

**Loading invite:** pulse image and title.

**Invalid token / 404:** dashed card, title `دعوت معتبر نیست`, body `این لینک منقضی یا اشتباه است. از سازنده گروه لینک تازه بگیرید.`, action `رفتن به دنگی دنگی`. If logged out, that action goes to login with `next=/app/dong`.

**Join busy:** `در حال پیوستن…`

**Join 401:** send to login with the invite as `next`.

**Join network:** alert `پیوستن انجام نشد. اتصال را بررسی کنید.`

**Offline on landing:** `برای باز کردن دعوت به اینترنت وصل شوید.`

### Dark mode

Invite card uses page background, not a new panel color. Image fallback `bg-sunken`. Primary orange, secondary sunken.

### Copy

Title: `دعوت به دنگی دنگی`  
Body: `{nickname} شما را به این گروه دعوت کرده.`  
Login CTA: `ورود و پیوستن`  
Signup CTA: `ساخت حساب و پیوستن`  
Join CTA: `پیوستن به گروه`  
Privacy line: `دفتر روزانه با این دعوت جابه‌جا نمی‌شود.`

---

## 11. `/admin`

**Purpose:** Operator login and read-only tables for Dongi accounts and room data. No personal ledger.  
**Shell:** not `/app`. No bottom nav, no add sheet, no IndexedDB ledger UI.  
**Width:** `max-w-6xl mx-auto` on desktop, full width with `px-5` on small screens. Background `bg-bg`. Tokens unchanged.

Admin session is separate (`dk_admin`). A normal user session does not open admin tables.

### Admin login

If `GET /admin/me` is 401, show only the login card, centered on `bg-bg` with the form on `bg-surface`. No tables.

```
دخل  ·  مدیریت
ورود مدیر

شماره موبایل
[ ]

رمز عبور
[ ]

[ورود]
```

Same field rules as user login. Submit `POST /admin/login`. Success loads overview. Failure `شماره موبایل یا رمز عبور نادرست است.` Rate limit copy matches user login.

Logout: `ghostButton` `خروج مدیر` in the header after auth.

### Overview

`GET /admin/overview` returns `users`, `rooms`, `messages`, `expenses`, `receipts`.

Header: sticky bar with the orange wordmark, title `مدیریت دنگی دنگی` on one line, and logout as a compact sunken pill.

Count chips, `chipClass`, one active table at a time. Each chip shows its Persian count. Chips wrap instead of clipping.

| Chip | fa |
| --- | --- |
| users | کاربران |
| rooms | گروه‌ها |
| messages | پیام‌ها |
| expenses | خرج‌ها |
| receipts | رسیدها |
| cards | شماره کارت‌ها |

`شماره کارت‌ها` is a filtered view of `rooms` where `card_number` is present. There is no separate cards API.

Each table:

- Search field `inputClass` with a magnifier and placeholder `نام، شماره، گروه یا متن پیام`, filtering visible rows by nickname, phone, room name, message body, or card digits. Show the visible count beside it.
- Desktop from 768px: real `<table>` with `text-sm`, sunken header, row border `border-line`, surface `bg-surface rounded-2xl` wrap, horizontal scroll if needed. Columns stay packed to the inline start, and the table card is only as wide as its columns. Message body wraps.
- Mobile under 768px: stacked `rounded-2xl bg-surface p-4` records. The first field is the title. Every other field has its column label.
- Phone numbers and card numbers use `dir="ltr"` and tabular figures so RTL does not reverse the groups
- Times: `formatDateTime`
- Amounts: rial stored, display with `Money` in toman for the operator, Persian digits
- Empty table: `موردی نیست.`

### Columns

**کاربران:** nickname, phone, created_at. No password hash. No ledger totals.

**گروه‌ها:** name, owner nickname, owner phone, created_at. Card number lives on the cards tab, not repeated here. Clicking a group opens `/admin/rooms/{id}` and shows that group with the same summary, expenses, receipts, and chat layout as the app. The admin view is read-only: no add expense, settlement, card edit, receipt upload, chat send, invite, edit, or delete. A deleted group still opens and is marked `حذف‌شده`.

**پیام‌ها:** room name, nickname, body, created_at. Body wraps. Cap is the API 200 newest. A deleted message still shows its original body, followed by ` · حذف‌شده`.

**خرج‌ها:** room name, title, amount, created_at.

**رسیدها:** room name, created_at, thumbnail from `/files/receipts/:id` (admin cookie allowed). Thumbnails crop from the top so the receipt text stays visible. Until a thumbnail or preview loads, show `Receipt` in the well. Tap opens the image on a surface sheet, with the room name and a close control. Escape also closes it.

**شماره کارت‌ها:** room name, owner nickname, owner phone, card grouped in fours with `-`, bank name, created_at.

Do not add columns for personal transactions, SMS, balances, assets, backups, or Plus billing.

### States

**Login loading:** pulse card.

**Overview loading:** pulse chips and six pulse rows.

**401 during overview:** return to admin login.

**Network:** alert `داده‌های مدیریت بارگذاری نشد.` + retry.

**Empty overview:** chips still show, each table empty copy `موردی نیست.`

### Dark mode

Admin uses the same dark tokens. Tables `bg-surface` on `bg-bg`. Header text `text-ink`. Thumbnails keep original photo colors. Danger is unused unless logout needs no danger styling; logout stays ghost.

### Copy

Login title: `ورود مدیر`  
Page title: `مدیریت دنگی دنگی`  
Search placeholder label: `جستجو`  
Search placeholder: `نام، شماره، گروه یا متن پیام`  
Logout: `خروج مدیر`

---

## 12. Cross-screen behavior

### Redirects

| Condition | Result |
| --- | --- |
| Logged out opens `/app/dong*` except join landing | `/app/login?next={current}` |
| Logged out opens `/app/profile` | `/app/login?next=/app/profile` |
| Logged in opens login or signup | replace to `next` or `/app/dong` |
| Join while logged out | stay on landing, CTAs go to login/signup |
| After login/signup from invite | return to invite, then join |

### Offline banner

Keep the existing offline banner. Dongi pages add their own network empty/error. Do not block Daily.

### Toasts

Use existing toast tones. Dongi success examples: `لینک دعوت کپی شد.`, `شماره کارت کپی شد.`, `نام نمایشی ذخیره شد.`, `خرج ثبت شد.`, `گروه حذف شد.`, `از حساب خارج شدید.`

### What not to change

- Personal ledger storage, SMS, receipts OCR, backups, Plus, landing
- Add sheet contents
- Token values, Estedad, orange wordmark
- `pb-48` and 440px app shell
- Five existing destinations other than inserting Dongi and switching the grid to 6 columns

### Implementation map

| Screen | Route | Suggested view |
| --- | --- | --- |
| Nav | all `/app` | `bottom-nav.tsx` |
| Login | `/app/login` | new view |
| Signup | `/app/signup` | new view |
| Settings card | `/app/settings` | `settings-view.tsx` |
| Profile | `/app/profile` | new view |
| Room list | `/app/dong` | new view |
| Create/edit | `/app/dong/new` | new view |
| Room | `/app/dong/[roomId]` | new view |
| Join | `/app/dong/join/[token]` | new view |
| Admin | `/admin` | new route outside `/app` |

Read Next.js docs under `front/node_modules/next/dist/docs/` before adding routes. This spec does not authorize production deploy.
