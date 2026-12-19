# Dakhl V2.0 test report

Validation ran locally on Node 22.23.4. Production was not deployed.

## Baseline

- V1.5 unit tests before V2 work: 75 passed, 0 failed.

## Current results

| Check | Result |
| --- | --- |
| `npm run lint` | Passed |
| `npm run typecheck` | Passed |
| `npm test` | 90 passed, 0 failed |
| `npm run build` | Passed, 32 routes including planner pages |
| `npx playwright test` | 22 passed (11 Chromium, 11 Pixel 7) |
| Persian UI check on `127.0.0.1:3001` | Dashboard, hide/show, accounts, budgets, goals, and transactions verified |

## Covered flows

- Existing V1.5 transaction edit, search, SMS import, backup merge, offline shell, reports, and onboarding.
- New planner pages: accounts, budgets, goals, and tags.
- Quick-add menu: expense, income, transfer, and bank SMS.
- Schema 2 migration, ledger balances, transfer fee deletion, splits, budgets, goals, tags, cash flow, and opening-balance reconciliation.
- Empty-portfolio recorded assets, total balance history, and budget period history.

## Not claimed

- Physical iPhone Shortcuts, real bank SMS inboxes, and a rebuilt Android TWA were not retested in this pass.
- Production at https://accounting-app-lemon-nine.vercel.app/ is still V1.5.0.
