# Dakhl V2.0 progress

## Status

Implementation is complete on `feature/dakhl-v2`. Production remains V1.5.0. No push or deploy was made.

## Phase 0

- Repository audited: Next.js 16.4.6, IndexedDB `dakhl`, local-first ledger.
- V1.5 unit tests: 75/75 passed on Node 22.23.4 before V2 work.
- Branch `feature/dakhl-v2` created from `main` at `c1f5ada`.

## Phase 1

- IndexedDB schema 2 with budgets, goals, contributions, tags, adjustments, category memory, and account mappings.
- Ledger balances, transfers with separate fees, splits, tags, budgets, goals, and local category suggestions.
- Backup export version 3; restore still accepts versions 1 and 2.
- Unassigned rows migrate onto `acct_legacy` without inventing opening balances.

## Phase 2

- Design tokens, RTL controls, mobile nav, and desktop sidebar.
- Dashboard overview, privacy hide, cash-flow chart, accounts, budgets, goals, tags, and transaction details.
- Transaction editor supports tags, splits, transfer fees, and category suggestions.
- Search supports tag filters and bulk category, account, tag, and delete actions.
- SMS review suggests a category and a mapped account before confirmation.

## Phase 3

- Unit, lint, typecheck, production build, and Playwright coverage recorded in `docs/V2_TEST_REPORT.md`.
- Empty portfolios now show recorded account assets instead of a missing-price warning.
- Dashboard price time, chart days, remaining budget days, and progress percents use Persian digits.
- Budget period history, goal starting amounts, and day-grouped transaction lists are available.
