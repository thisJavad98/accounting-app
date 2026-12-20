# Dakhl Smart SMS QA report

Measured 2026-12-20 on Node v22.23.4. Fixtures are synthetic. No user ledger or real bank SMS was used.

## Automated checks

| Check | Result |
| --- | --- |
| `npm run lint` | Passed |
| `npm run typecheck` | Passed |
| `npm test` | 348 passed |
| `npm run build` | Passed, 22 routes |
| `npm run test:e2e` | 20 passed on Chromium and Pixel 7 |

## Production browser checks

| Check | Result |
| --- | --- |
| `/app/settings/sms-ios` in Persian | Passed |
| `/app/settings/sms-ios` in English | Passed |
| Install link equals the configured iCloud share | Passed |
| Guide does not declare Message Automation successful | Passed |
| `/app/sms-import` loads | Passed |
| Observed requests contained no sample SMS text | Passed |

## Not verified here

- Physical iPhone installation of **Dakhl SMS**
- Message Automation for ریال or تومان
- Sender filters, Share Sheet, locked device, Home Screen ledger isolation
- Real Safari clipboard permission prompts
- Issuer-verified production SMS accuracy

Those items stay **UNTESTED** in [docs/IOS_DEVICE_QA.md](docs/IOS_DEVICE_QA.md).
