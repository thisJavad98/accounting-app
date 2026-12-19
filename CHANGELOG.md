# Changelog

## 2.0.0 — Redesign & Financial Planner

### Planner
- Added accounts, budgets, savings goals, tags, balance adjustments, and local category suggestions.
- Derived account balances from a ledger: opening amount, income, expenses, transfers, and explicit adjustments.
- Migrated unassigned historical rows onto a default account without inventing opening balances.
- Recorded transfer fees as separate expenses linked to the transfer, and kept transfers out of income and spending totals.

### Interface
- Rebuilt the home screen as a financial overview with privacy hide, cash-flow chart, budgets, goals, and recent activity.
- Showed recorded account assets when no market holdings exist, and kept Persian digits on planner dates, times, and percents.
- Replaced the old bottom bar with خانه، تراکنش‌ها، ثبت جدید، برنامه مالی، بیشتر, plus a desktop sidebar.
- Added transaction details, splits, tags, bulk edit, and SMS account/category suggestions.

### Compatibility
- Raised IndexedDB to schema 2 and kept V1.0 cookie migration plus V1.5 backup restore.
- Backup export is version 3 and still accepts versions 1 and 2.
- Existing routes for day, month, reports, savings, prices, settings, and SMS import remain available.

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
