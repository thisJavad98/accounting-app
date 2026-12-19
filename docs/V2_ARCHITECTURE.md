# Dakhl V2.0 architecture

## Storage

IndexedDB database `dakhl`, schema version 2.

| Store | Role |
| --- | --- |
| `transactions` | Ledger rows, including transfers, splits, and tags |
| `accounts` | Bank, cash, digital, and other accounts |
| `holdings` | Existing gold, USD, USDT, and cash assets |
| `budgets` | Overall and category budgets |
| `goals` | Savings goals |
| `contributions` | Goal allocations and withdrawals |
| `tags` | Reusable transaction tags |
| `adjustments` | Explicit account balance corrections |
| `categoryMemory` | Local category suggestion history |
| `metadata` | Settings, migrations, recovery, alert receipts |

## Balances

Account balance is derived, never stored as the source of truth:

opening balance (if known) + income − expenses + incoming transfers − outgoing transfers + adjustments.

Transfers are one ledger row with two account endpoints. Fees are separate expense rows linked by `transferId`. Splits allocate categories without creating extra cash movements.

Recorded assets equal live account balances plus valued holdings, minus cash holdings already represented as accounts. An empty portfolio does not require market prices. Missing prices leave holdings unvalued and mark the figure as estimated.

## Compatibility

- V1.0 cookie ledgers still migrate through the V1.5 path, then schema 2.
- Backup versions 1 and 2 still restore. Version 3 adds planner collections.
- Existing routes remain. New planner routes sit beside them.

## Navigation

Mobile uses خانه، تراکنش‌ها، ثبت جدید، برنامه مالی، بیشتر. Desktop uses a sidebar with the same destinations. Existing `/app/day`, `/app/month`, `/app/reports`, and `/app/settings` routes stay reachable from خانه, برنامه مالی, and بیشتر.

## Privacy

All planner data stays in the browser. Category suggestions use local rules and history only.
