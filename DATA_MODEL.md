# Dakhl data model

Dakhl stores financial records in the browser IndexedDB database `dakhl`, schema version `2`. There is no remote ledger. Schema 1 ledgers upgrade in place and keep existing IDs.

## Object stores

| Store | Key | Contents |
| --- | --- | --- |
| `transactions` | `id` | Ledger rows |
| `accounts` | `id` | Named accounts and wallets |
| `holdings` | `id` | Cash, gold, USD, and USDT savings |
| `budgets` | `id` | Overall and category budgets |
| `goals` | `id` | Savings goals |
| `contributions` | `id` | Goal allocations and withdrawals |
| `tags` | `id` | Reusable transaction tags |
| `adjustments` | `id` | Explicit account balance corrections |
| `categoryMemory` | `id` | Local category suggestion history |
| `accountMappings` | `id` | Confirmed SMS suffix to account mappings |
| `metadata` | string keys | Settings, migration report, digests, recovery snapshots, budget alert receipts |

### Transaction indexes

`at`, `kind`, `category`, `bank`, `accountId`, `source`, `transferId`, and unique `smsFingerprint`.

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
| `tags` | Optional tag IDs. |
| `splits` | Optional expense category allocations. The parent amount is counted once. |
| `transferId`, `transferFee` | Links a transfer to its optional fee expense. |
| `reference` | Optional transfer reference. |
| `smsFingerprint` | SHA-256 of the normalized SMS. Unique when present. |
| `smsAccountSuffix`, `smsAt`, `smsBalanceOnly`, `importedAt` | SMS import metadata. Edits keep these fields. |
| `createdAt`, `updatedAt` | Record timestamps. `updatedAt` is the optimistic concurrency token. |

Balance-only SMS records use `kind: "transfer"`, `amount: 0`, and `smsBalanceOnly: true`. They update reported inventory and do not count as income or expense.

## Account

`id`, `name`, `bank`, `currency`, optional `identifier`, `type` (`bank` \| `cash` \| `digital` \| `other`), masked card/account digits, `openingBalance` (`null` means unknown), icon, color, archive flag, notes, and timestamps.

Account balance is derived: opening balance (if known) + income − expenses + incoming transfers − outgoing transfers + adjustments. Unassigned V1.5 rows migrate onto `acct_legacy` without inventing an opening balance.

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
- `hideAmounts`, `budgetAlerts`, `browserNotifications`

`dk_lang` and `dk_theme` cookies mirror locale and theme for first paint.

## Metadata keys

| Key | Purpose |
| --- | --- |
| `settings` | Current preferences |
| `legacy-migration` | Migration report with counts, totals, and issues |
| `legacy-digests` | SHA-256 of migrated financial cookies |
| `legacy-recovery` | Original cookie payloads kept when migration reports issues |
| `schema-v2` | Idempotent schema 2 migration report |
| `budget-alert-receipts` | Deduplicated in-app budget alert keys |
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
