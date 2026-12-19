# Dakhl backup format

Backups are UTF-8 JSON files. They contain sensitive financial records. Keep them private.

Maximum import size: 64 MB.

## Version 3 (current)

Produced by Settings → Download backup.

```json
{
  "app": "dakhl",
  "version": 3,
  "exportedAt": "2026-12-19T10:00:00.000Z",
  "transactions": [],
  "accounts": [],
  "holdings": [],
  "settings": {
    "locale": "fa",
    "currency": "IRT",
    "theme": "system",
    "favoriteCategories": [],
    "customCategories": [],
    "hideAmounts": false,
    "budgetAlerts": true,
    "browserNotifications": false
  },
  "budgets": [],
  "goals": [],
  "contributions": [],
  "tags": [],
  "adjustments": [],
  "categoryMemory": [],
  "accountMappings": [],
  "migration": null
}
```

- `exportedAt` is an ISO-8601 timestamp.
- Records use the V2 data model in [DATA_MODEL.md](DATA_MODEL.md).
- `migration` is optional metadata from the cookie-to-IndexedDB upgrade.
- Version 2 files still restore. Missing planner collections are treated as empty.

## Version 2

V1.5 backups remain valid. Restore accepts versions 1, 2, and 3.

## Version 1 (legacy)

Older exports may be a raw transaction array or an object with `transactions`. Amounts have no stored original currency. Restore asks which currency those amounts used, then converts tuples through the same validator as cookie migration.

Version 1 files do not include accounts, holdings, or settings.

## Restore behavior

1. The file is parsed and validated before any write.
2. Settings shows a preview of transaction, account, holding, and custom-category counts.
3. Restore **merges**. New IDs are added. Existing IDs are kept. Differing copies of the same ID are counted as conflicts and left unchanged.
4. Version 2 and 3 preferences are applied. Custom categories from the file are unioned with existing ones.
5. Exact SMS fingerprints already in the ledger are skipped.
6. The write runs in one IndexedDB transaction.

Restore does not replace the whole database. To start from a backup alone, erase the ledger first, then merge the file. Cleared transactions can also be recovered from the last erase snapshot when linked accounts and categories still exist.

## Rejected files

Import fails with an actionable error when the file is:

- larger than 64 MB
- not JSON
- not a Dakhl backup
- an unsupported version
- missing required version 2 fields
- carrying duplicate IDs or duplicate SMS fingerprints
- carrying invalid amounts, currencies, or broken account/category relationships

## CSV export

CSV is a spreadsheet view, not a restore format.

- UTF-8 with BOM
- Comma-separated, CRLF rows, quoted cells
- Persian or English headers matching the current locale
- Original amount and currency
- Formula-leading cells prefixed with `'`
- Search results can be exported from `/app/transactions`
