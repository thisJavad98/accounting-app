# Smart SMS parser test report

Measured 2026-12-20. Fixture metrics below count assertions against expected fields, so a fixture can contribute more than one assertion to a metric. Synthetic values cover registry headers and generic parsing. The documented-layout set covers independently described layouts with fictional data. A bank-verified production sample set was unavailable, so issuer-wide production accuracy is unmeasured.

Reproduce with Node 22 or later from the repository root.

```sh
npm run build
npm run lint
npm run typecheck
npm test
npm run test:e2e
node --import tsx scripts/report-sms.ts
node --import tsx scripts/report-sms.ts --coverage
```

The benchmark isolates normalization, parsing and batch segmentation on a warm local Node process. It excludes browser clipboard permission, IndexedDB, local hashing, network travel and user review. The browser suite tests exact duplicate behavior after reload as well as payload absence in observed requests and console output. IndexedDB unit tests exercise simultaneous confirmation, atomic save, and backup restoration. The device-specific items remain in the [iPhone device checklist](IOS_DEVICE_QA.md).

## Verification results

| Check | Baseline | Updated |
| --- | --- | --- |
| Production build | Passed | Passed |
| ESLint | Passed | Passed |
| TypeScript | Passed | Passed |
| Unit suite | 75 passed | 349 passed |
| Browser suite, Chromium and Pixel 7 | 18 passed | 20 passed |

The 2026-12-20 re-run used Node v22.23.4: lint, typecheck, 349 unit tests, production build with 22 routes, and 20 Playwright tests all passed. A local Chromium check also loaded the Persian and English iPhone guides, confirmed the current public Shortcut link, and confirmed that a standalone launch offers **Read the SMS**. Physical Safari, Home Screen, Shortcut installation and Message Automation remain **UNTESTED**; see the [iPhone device checklist](IOS_DEVICE_QA.md).

## Fixture metrics

Fixture registry v1

| Evidence | Fixtures | Passed | Failed |
| --- | --- | --- | --- |
| synthetic | 261 | 261 | 0 |
| documented-layout | 2 | 2 | 0 |

| Metric | Passing field checks | Total checks | Failed |
| --- | --- | --- | --- |
| Bank identification | 232 | 232 | 0 |
| Transaction classification and direction | 532 | 532 | 0 |
| Amount extraction and exact conversion | 464 | 464 | 0 |
| Currency extraction | 229 | 229 | 0 |
| Balance extraction | 229 | 229 | 0 |
| Date and time extraction | 351 | 351 | 0 |
| Account and card identification | 283 | 283 | 0 |
| Reference and tracking extraction | 2 | 2 | 0 |
| Non-financial and malformed rejection | 11 | 11 | 0 |
| Duplicate decisions | 3 | 3 | 0 |

10,000 single-message batch calls in 533.3 ms (darwin arm64, Node v22.23.4). Median 0.050 ms, p95 0.079 ms. A malformed input of 23996 characters took 5.33 ms.
