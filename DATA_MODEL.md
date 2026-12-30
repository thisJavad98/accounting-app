# Dakhl data model

Dakhl stores financial records in the browser IndexedDB database `dakhl`, schema version `2`. There is no remote ledger.

## Object stores

| Store | Key | Contents |
| --- | --- | --- |
| `transactions` | `id` | Ledger rows |
| `accounts` | `id` | Named accounts and wallets |
| `holdings` | `id` | Cash, gold, USD, and USDT savings |
| `metadata` | string keys | Settings, migration report, digests, recovery snapshots |

### Transaction indexes

`at`, `kind`, `category`, `bank`, `accountId`, `source`, unique `smsFingerprint`, and unique `receiptFingerprint`.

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
| `source` | `manual`, `sms`, `receipt`, `voice`, or `legacy`. |
| `excludeFromSpendingPlan` | Optional expense flag. Skips the monthly limit and assistant while keeping the expense in balances and reports. |
| `unnecessary` | Expense classification only. Does not change `amount`. |
| `fromAccount`, `toAccount` | Transfer endpoints. |
| `smsFingerprint` | SHA-256 of the normalized SMS. Unique when present. |
| `smsAccountSuffix`, `smsAt`, `smsBalanceOnly`, `importedAt` | SMS import metadata. Edits keep these fields. |
| `receiptFingerprint` | SHA-256 derived from the receipt image hash. Unique when present. The image itself is not stored. |
| `receiptTrackingFingerprint`, `receiptAccountSuffix` | Optional receipt duplicate hints. OCR text is not stored. |
| `createdAt`, `updatedAt` | Record timestamps. `updatedAt` is the optimistic concurrency token. |

Confirmed voice expenses have `source: "voice"` and `balance: null`. Inventory subtracts their exact minor units from the latest earlier report for the matching bank and currency, or account when no bank is set. Only expenses after that report count. Editing or deleting a voice expense recalculates the estimate. The original report remains available for editing.

The hosted voice engine in `voice-engine/` runs whisper.cpp with the Persian fine-tuned `base-persian-q8_0` model. Set `VOICE_ENGINE_URL=https://dakhl-voice-engine.vercel.app` and a shared `VOICE_ENGINE_TOKEN` on the frontend deployment, and set the same token on the engine deployment. Local development keeps using the larger model in `.voice/`.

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
- Optional `spendingPlan` stores `enabled`, the local activation day `start`, the activation calendar (`fa` or `en`), `currency`, positive integer `limitMinor`, `level` (`gentle`, `steady`, or `strict`), `assistant`, `cat`, and `sound`.

The first spending period includes the activation day through the last day of that month. Subsequent months reuse the limit. Changing language or display currency leaves the plan's calendar and unit intact. Totals come from the ledger and exclude entries without a conversion rate. No voice playback history is stored.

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
- Settings currency is the unit shown across the app. Rial and toman convert at 10 to 1. Dollar conversion uses the current dollar price in rial.
- Rial and toman display and accept whole units. Dollar keeps two decimal places.
- Changing the display currency does not rewrite historical `amount` or `originalCurrency`.
- Euro is kept only for older stored records. It is not offered in settings.
- Missing or stale market quotes leave dollar conversion and asset valuations unavailable instead of inventing a rate.

## Legacy cookie mapping

| Cookie | Legacy content |
| --- | --- |
| `dk_tn`, `dk_t0..t2` | Compressed transaction tuples |
| `dk_sav` | Compressed holdings |
| `dk_cur`, `dk_cat`, `dk_fav` | Currency, custom categories, favorites |
| `dk_lang`, `dk_theme` | Locale and theme; retained after migration |

Migration is implemented in `src/lib/legacy-data.ts` and `src/lib/database.ts`. Invalid rows are recorded as issues and are not silently turned into new transactions.
