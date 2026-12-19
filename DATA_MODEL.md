# Dakhl data model

Dakhl stores financial records in the browser IndexedDB database `dakhl`, schema version `3`. There is no remote ledger. Schema version 2 adds planning stores and preserves every version 1 record. Schema version 3 adds the `commitments` store without rewriting earlier records.

## Object stores

| Store | Key | Contents |
| --- | --- | --- |
| `transactions` | `id` | Ledger rows |
| `accounts` | `id` | Named accounts and wallets |
| `holdings` | `id` | Cash, gold, USD, USDT, and Plus EUR, coin, or custom savings |
| `metadata` | string keys | Settings, migration report, digests, recovery snapshots |
| `budgets` | `id` | Monthly, weekly, and category spending limits |
| `goals` | `id` | Saving goals |
| `goalEvents` | `id` | Goal allocations and withdrawals |
| `recurringRules` | `id` | Recurring income, expenses, and installments |
| `scheduledPayments` | `id` | Due instances; paid only after confirmation |
| `debts` | `id` | Debts and receivables |
| `assetLots` | `id` | Purchase and sale lots |
| `valuations` | `id` | Historical portfolio snapshots |
| `categoryRules` | `id` | Optional Plus categorization rules |
| `commitments` | `id` | Unified cheques, rent, installments, bills, subscriptions, debts, and custom payments |

### Transaction indexes

`at`, `kind`, `category`, `bank`, `accountId`, `source`, and unique `smsFingerprint`.

## Transaction

Defined in `src/lib/types.ts` and validated in `src/lib/records.ts`.

| Field | Meaning |
| --- | --- |
| `id` | Stable unique ID. Legacy IDs are preserved. |
| `kind` | `expense`, `income`, or `transfer`. |
| `amount` | Original decimal amount in `originalCurrency`. |
| `amountMinor` | Integer minor units: IRR 0 digits, IRT 1, USD/EUR 2. |
| `originalCurrency` | `IRT`, `IRR`, `USD`, or `EUR`. Display currency does not rewrite this. |
| `at` | Epoch milliseconds. |
| `title`, `note` | User-facing text. |
| `category` | Built-in ID or custom `c_…` ID. |
| `bank` | Bank name when known. |
| `accountId` | Optional linked account. |
| `balance`, `balanceMinor`, `balanceCurrency` | Bank-reported remaining balance, if any. |
| `source` | `manual`, `sms`, or `legacy`. |
| `unnecessary` | Expense classification only. Does not change `amount`. |
| `fromAccount`, `toAccount` | Transfer endpoints. |
| `smsFingerprint` | SHA-256 of the normalized SMS. Unique when present. |
| `smsAccountSuffix`, `smsAt`, `smsBalanceOnly`, `importedAt` | SMS import metadata. Edits keep these fields. |
| `createdAt`, `updatedAt` | Record timestamps. `updatedAt` is the optimistic concurrency token. |

Balance-only SMS records use `kind: "transfer"`, `amount: 0`, and `smsBalanceOnly: true`. They update reported inventory and do not count as income or expense.

## Account

`id`, `name`, `bank`, `currency`, optional `identifier`.

A transaction currency must be compatible with its account. Iranian rial and toman are compatible with each other. USD and EUR are not interchangeable with Iranian money or with each other.

## Holding

`id`, `kind` (`cash` \| `gold` \| `usd` \| `usdt`), `quantity`, `costBasis`, optional `costBasisMinor`, `currency`, `buyUnitPrice`, `soot`, `at`, `note`.

Gold quantity is stored in grams. `soot` is the display unit (1000 soot = 1 gram). Cash holdings are savings assets and are not added again as bank balances.

## Settings

Stored under metadata key `settings`:

- `locale`: `fa` or `en`
- `currency`: display preference
- `theme`: `system`, `light`, or `dark`
- `customCategories`, `favoriteCategories`

`dk_lang` and `dk_theme` cookies mirror locale and theme for first paint.

## Metadata keys

| Key | Purpose |
| --- | --- |
| `settings` | Current preferences |
| `legacy-migration` | Migration report with counts, totals, and issues |
| `legacy-digests` | SHA-256 of migrated financial cookies |
| `legacy-recovery` | Original cookie payloads kept when migration reports issues |
| `ledger-recovery` | Last cleared transaction list, for undo of erase |

## Currency rules

- 10 IRR = 1 IRT, converted through integer minor units.
- Totals are grouped by report currency. Mixed currencies are not added into one number without a valid conversion.
- Changing the display currency reformats Iranian amounts. It does not rewrite historical `amount` or `originalCurrency`.
- Missing or stale market quotes leave foreign or asset valuations unavailable instead of inventing a rate.

## Legacy cookie mapping

| Cookie | Legacy content |
| --- | --- |
| `dk_tn`, `dk_t0..t2` | Compressed transaction tuples |
| `dk_sav` | Compressed holdings |
| `dk_cur`, `dk_cat`, `dk_fav` | Currency, custom categories, favorites |
| `dk_lang`, `dk_theme` | Locale and theme; retained after migration |

Migration is implemented in `src/lib/legacy-data.ts` and `src/lib/database.ts`. Invalid rows are recorded as issues and are not silently turned into new transactions.
