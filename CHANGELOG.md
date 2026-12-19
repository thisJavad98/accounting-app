# Changelog

## 2.0.0 — Simple, Smart & Plus

### Plus expansion
- Added unified financial commitments, cheque tracking, chronological funding checks, a monthly financial calendar, and in-app reminders.
- Made smart insights, available-to-spend estimates, and purchase simulation Plus features.
- Added advanced portfolio overview, EUR/coin/custom assets, and monthly valuation history.
- Rebuilt the Plus page with monthly billing selected by default and updated the landing page Plus section.
- Kept overdue, paid, and unpaid commitments on the monthly calendar, and allowed existing commitments to be edited or deleted after Plus expires.

## 2.0.0 — Simple, Smart & Plus

### Free planning tools
- Added one monthly spending budget, local category suggestions, saving goals, insights, and a monthly recap.
- Kept transaction search, SMS import, reports, savings, backup, and export free.

### Plus
- Added a centralized entitlement registry, Plus settings page, advanced budgets, multiple goals, recurring payments, debts, categorization rules, and advanced insights.
- Live checkout stays disabled until a payment provider is configured. Sandbox mode is available for tests.

### Storage
- Raised IndexedDB schema to version 2 and backup format to version 3.
- Existing V1.5 records are preserved. Plus records remain available after expiration.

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
