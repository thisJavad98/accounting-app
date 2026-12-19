# Dakhl Plus integration

Dakhl Plus is optional. Free financial features do not depend on payment infrastructure.

## Privacy boundary

Subscription verification may store only entitlement metadata:

- subscription identifier
- selected plan
- status
- activation and expiration timestamps
- verification metadata

It must never receive transactions, balances, SMS text, holdings, budgets, goals, or notes.

Entitlement cache lives in a separate IndexedDB database `dakhl-plus`, not in the financial ledger.

## Offline policy

A verified Plus entitlement may be reused offline for 72 hours after the last successful verification. After that window, Plus creation is unavailable until verification succeeds again. Existing records, backup, and export remain available.

The cache is bound to a non-extractable device HMAC key. A plain `localStorage` boolean is not used.

## Pricing

Defaults, configurable with environment variables:

- Monthly: `99000` IRT (`PLUS_MONTHLY_IRT`)
- Yearly: `799000` IRT (`PLUS_YEARLY_IRT`)

If a provider settles in rial, convert with the existing rule `10 IRR = 1 IRT`.

## Payment modes

| Mode | How it is enabled | Behavior |
| --- | --- | --- |
| Disabled | default | Checkout returns `disabled`. Free app continues to work. |
| Sandbox | `DAKHL_PLUS_SANDBOX=1` | Test checkout and `/api/plus/sandbox/complete`. Not a production payment. |
| Live provider | merchant credentials | Not enabled in this release. A merchant ID alone does not turn checkout on. Do not invent merchant IDs or webhook secrets. |

Sandbox activation is stored in an httpOnly `dk_plus` cookie signed on the server. A client-side boolean cannot activate Plus.

Required before live checkout:

- `ZARINPAL_MERCHANT_ID` or another contracted provider
- `DAKHL_PLUS_WEBHOOK_SECRET`
- server-side amount, currency, and plan checks
- CSP `form-action` update if the browser is redirected to the provider

## Endpoints

- `GET /api/plus/status`
- `POST /api/plus/checkout`
- `POST /api/plus/sandbox/complete`
- `POST /api/plus/webhook`
