# Dakhl Smart SMS QA report

Measured 2026-12-20 on Node v22.23.4. Fixtures are synthetic. No user ledger or real bank SMS was used.

## Automated checks

| Check | Result |
| --- | --- |
| `npm run lint` | Passed |
| `npm run typecheck` | Passed |
| `npm test` | 349 passed |
| `npm run build` | Passed, 22 routes |
| `npm run test:e2e` | 20 passed on Chromium and Pixel 7. The guide install check accepts either the configured iCloud link or the pending disabled button. |

## Local browser checks

These checks used a local production build configured with the current public 1.0.0 share. They do not replace a Production deploy or a physical iPhone run.

| Check | Result |
| --- | --- |
| `/app/settings/sms-ios` in Persian | Passed |
| `/app/settings/sms-ios` in English | Passed |
| Install link equals the configured iCloud share | Passed |
| Guide states that the current public 1.0.0 share still opens Safari | Passed |
| Guide does not declare Message Automation successful | Passed |
| Browser `/app` does not auto-open the paste sheet | Passed |
| Standalone launch offers **Read the SMS** and stays closed after **Not now** | Passed |
| `/app/sms-import` loads | Passed |
| Observed requests contained no sample SMS text | Passed |
| Mac run of imported Shortcut 1.1 copied the synthetic sample locally and attempted `webapp://` | Passed on Mac; iPhone open remains untested |

## Production browser checks

Deployed commit `252e12b`. Production still serves the verified 1.0.0 share.

| Check | Result |
| --- | --- |
| `/app/settings/sms-ios` in Persian | Passed |
| `/app/settings/sms-ios` in English | Passed |
| Install link equals the configured iCloud share | Passed |
| Guide states that the current public 1.0.0 share still opens Safari | Passed |
| Guide does not declare Message Automation successful | Passed |
| `/app/sms-import` loads | Passed |
| Observed requests contained no sample SMS text | Passed |
| Service worker cache is `dakhl-shell-1.5-smart-sms-pwa` | Passed |

## Not verified here

- Physical iPhone installation of **Dakhl SMS** 1.1
- Message Automation for ریال or تومان
- Whether `webapp://` opens Home Screen Dakhl on a real iPhone
- Sender filters, Share Sheet, locked device, Home Screen ledger isolation
- Real Safari clipboard permission prompts
- Issuer-verified production SMS accuracy
- A new public iCloud share for Shortcut 1.1

Those items stay **UNTESTED** in [docs/IOS_DEVICE_QA.md](docs/IOS_DEVICE_QA.md).
