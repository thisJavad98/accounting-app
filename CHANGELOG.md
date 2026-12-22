# Changelog

## Unreleased · Bank SMS balances and Shortcut 1.3

- Read an incoming iPhone SMS through Message Automation, then open Home Screen Dakhl for a completed deposit, withdrawal, or balance notice.
- Keep the paste-and-confirm step, because iOS does not allow a silent paste.
- After a bank is identified, update that bank’s existing balance instead of adding a second balance with the same bank name.
- Add a newly identified bank to the balances list without requiring the user to create an account.
- Publish the verified Shortcut 1.3.0 share `https://www.icloud.com/shortcuts/f89abb0d1b89420bb3ece0ca6c764567`. The installed name is Dakhl-SMS-PWA, and the graph opens `webapp://accounting-app-lemon-nine.vercel.app/app`.

## Unreleased · Visual rebrand

- Replace the old mark with the approved Dakhl wordmark in brand orange.
- Apply orange, warm cream, and charcoal colors while keeping light and dark themes.
- Use Estedad for Persian text.
- Update the install icons, landing screenshots, and TWA theme colors without changing package identity or local financial data.

## Unreleased · iPhone SMS automation

- Publish Shortcut 1.2 so a matching bank SMS copies locally and opens Home Screen Dakhl.
- Accept completed notices that say پرید or کسر شد, which the previous Shortcut screen dropped.
- Guide iPhone setup for iOS 27 and iOS 26, then offer a one-tap read and review when Dakhl opens.
- Read Blu deposits whose amount is glued to a Persian comma, Blu round-up withdrawals, and Saman purchase and deposit messages.

## Unreleased · New in Dakhl layout

- Keep the sample receipt amount and date readable across mobile, tablet, and desktop widths.
- Present the three currency options in a single segmented control.
- Link to update settings from the landing page.

## Unreleased · Account balances total

- Make the latest bank balances total equal the sum of every balance shown in that list, including balances without an account.
- Keep only the latest balance of the same account in that sum, so an older observation is not counted twice.

## Unreleased · Reported balance deletion

- Remove a reported account balance from the balances list and from the total, including older hidden observations for that same account.
- Keep the related income, expense, or transfer amount unchanged when that balance is removed.

## Unreleased · Reported balances and bottom navigation

- Add, edit, and delete a reported account balance without changing income, expense, or transfer amounts.
- Move the note about reported balances into a tooltip next to the latest balances heading.
- Place the add button in the middle of the bottom navigation.

## Unreleased · Release notes and currency display

- Show a full-screen list of user-facing changes after each production update.
- Add an update button that checks the service worker and reloads Dakhl on the website, Home Screen, and Android TWA.
- Apply the settings currency across the app, keep rial and toman as whole grouped amounts, and convert dollar with the daily price.
- Present receipt import, settings currency, and in-app update notes on the landing page.

## Unreleased · Receipt OCR

- Add an independent Rust receipt engine with a local HTTP API, quality gate, and Persian/Latin OCR.
- Read bank screenshots, POS photos, and store invoices, then require review before saving.
- Keep receipt images and OCR text out of IndexedDB and backups. Exact duplicate receipt images are rejected.
- Proxy extraction through same-origin `/api/receipts/extract` so the existing CSP stays in place.
- Compress receipt photos before upload and keep the hosted engine behind a server-side token.

## Unreleased · Smart SMS

- Expand bank-name detection to Iranian institutions, digital brands and merged banks. The coverage report distinguishes header detection, documented layouts and issuer verification.
- Recognize transaction types, exact original currency and amount, account/card identifiers, references, dates and reported balances. Filter verification codes, failed notices and promotional messages before review.
- Review detected details before saving. Link a reported balance to a specific account and preserve newer balances when older messages are imported later.
- Block exact repeat imports in IndexedDB and distinguish same-amount transactions with different observed references. Provide a locally editable redacted sample for unsupported format reports.
- Add a private, offline-capable SMS import route, bilingual iPhone setup, and a synthetic connection test. The [owner’s Shortcut blueprint](docs/DAKHL_IOS_SHORTCUT.md) includes iCloud publication and release configuration.
- Document the configured public Shortcut share and keep every physical iPhone and Message Automation row marked untested until a device run is recorded.
- Prepare Shortcut 1.1 so Message Automation opens the installed Home Screen app through `webapp://`. The installed app offers a tap-to-read clipboard prompt because iOS drops the import path. Shortcut 1.2 replaces that unpublished share.
- Preserve the existing ledger, IndexedDB schema, backup versions, theme and navigation.


## 1.5.0 — Foundation & Stability Update

### Storage
- Moved the financial ledger from cookie chunks to IndexedDB (`dakhl`, schema version 1).
- Added a typed data-access layer for transactions, accounts, holdings, settings, migration metadata, and recovery snapshots.
- Migrated existing cookie ledgers automatically, preserving IDs, amounts, dates, categories, transfers, holdings, and preferences.
- Kept recoverable legacy cookies when a migration reports issues, and made repeated migrations idempotent.

### Financial accuracy
- Stored original currency and integer minor units for rial, toman, USD, and EUR.
- Converted only between rial and toman. Foreign amounts stay in their original currency unless a compatible quote exists.
- Excluded internal transfers and balance-only SMS records from income and expense totals.
- Separated reported bank balances from calculated transaction history.
- Replaced delete-to-save month-end behavior with a non-destructive expense-reduction scenario.

### Transactions
- Added `/app/transactions` search with Persian/English normalization, combined filters, sorting, result counts, and filtered CSV export.
- Improved the editor for amount, currency, title, notes, category, type, date, time, account, and necessary/unnecessary status.
- Preserved SMS import metadata when a saved transaction is edited.
- Replaced native select chrome with RTL-aware dropdowns, and showed clocks in Persian 24-hour digits.

### Bank SMS
- Kept the existing Iranian bank parser and added stricter amount, balance, date, and currency checks.
- Required confirmation before saving imported messages.
- Detected exact duplicates with a local SHA-256 fingerprint and asked the user to review lookalike payments.
- Replaced query-string SMS import with clipboard handover (`/app#paste-sms`) and removed the PWA share target.

### Backup, restore, and export
- Version 2 JSON backups include transactions, accounts, holdings, settings, migration metadata, and an export timestamp.
- Restore previews record counts and merges without overwriting existing IDs.
- CSV export uses UTF-8 with BOM, Persian labels, quoted fields, and spreadsheet formula protection.

### Privacy, PWA, and performance
- Added a same-origin Content Security Policy and stopped putting SMS text in URLs.
- Cached the V1.5 app shell, including search, without clearing IndexedDB on service-worker updates.
- Showed last-fetched market prices and a stale state when live rates cannot refresh.
- Indexed and memoized local search and monthly report aggregation for large ledgers.

### Tests and docs
- Added unit, IndexedDB, backup, migration, search, and Playwright coverage with synthetic fixtures only.
- Documented the data model, backup format, SMS integration, release notes, and QA report.
