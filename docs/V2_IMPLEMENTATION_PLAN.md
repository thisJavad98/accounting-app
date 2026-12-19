# Dakhl V2.0 implementation plan

V2.0 is a production upgrade of the existing Next.js PWA. V1.5 IndexedDB storage, SMS privacy, Jalali calendar, savings assets, reports, and backup stay in place.

## Phase 0 — Foundation check

- Confirm V1.5 unit tests, IndexedDB migration, backup, SMS, search, and offline shell.
- Work on `feature/dakhl-v2`. Do not deploy or push without explicit approval.

## Phase 1 — Data and finance

- Raise IndexedDB to schema version 2 with budgets, goals, contributions, tags, adjustments, and category memory.
- Extend accounts and transactions without rewriting historical IDs or amounts.
- Migrate unassigned rows onto a deterministic default account. Do not invent opening balances.
- Ledger balances, atomic transfers with separate fees, splits, tags, budgets, goals, and local category suggestions.

## Phase 2 — Interface

- Central design tokens and reusable controls.
- Mobile nav: خانه، تراکنش‌ها، ثبت جدید، برنامه مالی، بیشتر.
- Desktop sidebar. Keep existing routes and add planner routes.
- Dashboard overview, privacy hide, cash-flow chart, accounts, budgets, goals, bulk transaction tools.

## Phase 3 — Validation

- Unit tests for migration, balances, transfers, budgets, goals, splits, tags, and suggestions.
- Update Playwright coverage for the new navigation and planner flows.
- Lint, typecheck, production build, and a written test report.

## Out of scope for this branch until asked

- Production deploy, GitHub push, and Android TWA rebuild.
