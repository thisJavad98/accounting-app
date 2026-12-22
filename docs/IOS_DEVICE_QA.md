# Dakhl iPhone device checklist

Physical iPhone, Home Screen, Shortcuts installation and Message Automation were **not** run in this environment. Chromium, a Mac, the public iCloud record, or the in-app sample test cannot confirm those results. Dakhl cannot independently verify that a personal Message Automation is installed or that it ran.

Record device model, exact iOS version/build, Safari or Home Screen, Shortcut version, app build, outcome and prompt wording for each run. Use the sample in the guide, a modified synthetic toman example, and a disposable test ledger.

Shortcut **1.3.0** reads an incoming SMS through Message Automation, copies an accepted deposit, withdrawal, or balance notice locally, and opens the Home Screen app:

```text
webapp://accounting-app-lemon-nine.vercel.app/app
```

The previous public 1.0.0 share opened Safari at `/app/sms-import`. The verified 1.3.0 share is `https://www.icloud.com/shortcuts/f89abb0d1b89420bb3ece0ca6c764567`, named **Dakhl-SMS-PWA**. Its downloaded graph opens `webapp://accounting-app-lemon-nine.vercel.app/app`.

## Off-device checks already recorded

These checks do **not** replace the physical rows below.

| Check | Result on 2026-12-20 |
| --- | --- |
| Production Persian and English guide at `/app/settings/sms-ios` | Passed in Chromium after `252e12b` |
| Install control uses the configured iCloud URL | Passed |
| Guide states that the current public 1.0.0 share still opens Safari | Passed |
| Guide does not declare Message Automation installed or successful | Passed |
| Apple public record names the share **Dakhl SMS**, signing `APPROVED` | Passed |
| Published 1.0.0 unsigned graph copies locally and opens `/app/sms-import` with no SMS in the URL | Inspected; not an iPhone run |
| Shortcut 1.1 unsigned graph copies locally and opens `webapp://accounting-app-lemon-nine.vercel.app/app` with no SMS in the URL | Inspected on the Mac; not an iPhone run |
| Signed Shortcut 1.1 file imported locally as `Dakhl-SMS-1.1.0` | Local Mac import only |
| A later helper share `https://www.icloud.com/shortcuts/e03e65cbb1614b16948f3ff826c0b42a` | Inspected; still opens `/app/sms-import` in Safari, so it was not configured |
| Local lint, typecheck, 349 unit tests, build and 20 Playwright tests | Passed; see [SMS parser test report](SMS_PARSER_TEST_REPORT.md) |
| Mac run of imported Shortcut 1.1 copied the synthetic sample and attempted `webapp://` | Passed on Mac; not an iPhone run |
| Verified 1.3.0 share `https://www.icloud.com/shortcuts/f89abb0d1b89420bb3ece0ca6c764567` | Inspected on 2026-12-22; named Dakhl-SMS-PWA, signing APPROVED, opens `webapp://accounting-app-lemon-nine.vercel.app/app`; not an iPhone run |

## Physical iPhone runs

Every row is **UNTESTED** until a physical iPhone run records a pass or fail.

| Status | Workflow | Physical test and expected result |
| --- | --- | --- |
| UNTESTED | Shared link and installation | Open the exact configured iCloud link on a second iPhone. Inspect the action sequence and install the single workflow. |
| UNTESTED | Manual | Run without input and explicitly paste the sample when asked. Run with Share Sheet text in an app that exposes text sharing. In both cases the fixed import URL opens and the sample is processed only as a test. |
| UNTESTED | Message Automation, rial | Use a separate device to send the marked guide sample. Confirm **Run Immediately** behavior, the **Content** input and safe test result. Inspect the address for the fixed path. |
| UNTESTED | Message Automation, toman | Create the second trigger and send a synthetic completed amount with تومان. Use a disposable ledger or cancel preview. Verify amount and unit. |
| UNTESTED | Sender filter | Select a synthetic sender contact. Send a matching and a nonmatching phrase when Sender and Message Contains are both configured. Also test Sender alone. |
| UNTESTED | Clipboard permissions | Test first-use Allow Paste and denial. After denial paste manually into the textarea. Verify unrelated clipboard text is preserved by Dakhl. |
| UNTESTED | Safari and Home Screen | Initialize both. Run Shortcut 1.3 while each is open, closed and installed. Confirm the Home Screen app opens, not Safari, and that **Read the SMS** appears. Verify which local ledger displays the preview and test direct copy/paste into Home Screen Dakhl. |
| UNTESTED | Locked, unlocked | Trigger both conditions. Record whether copying and opening succeed. After unlock, use Messages copy/paste if either action did not run. |
| UNTESTED | Offline | Initialize the browser or installed app online, wait for the offline cache to finish, then enter Airplane Mode. Open the fixed URL where supported, and separately open Dakhl manually and paste. Verify review and confirmed local save. |
| UNTESTED | Multiple close messages | Send two accepted messages in quick succession. Only the most recent clipboard value may survive. Review or cancel the current preview, then import the earlier message directly from Messages. |
| UNTESTED | Non-financial and unknown | Send synthetic OTP, declined and promotional text and check that the Shortcut exits. Paste a labelled but unfamiliar message into Dakhl and verify the review or manual fallback. |
| UNTESTED | Duplicate, cancel and confirm | Import one synthetic notice twice after confirmation and once after an app restart. Verify a single record. Cancel a different notice, then import again and confirm it. |
| UNTESTED | Balance-only | Confirm a balance on a disposable account, then import an older dated balance for that account. The latest display and report stay at the newer value. Verify no income or expense is added. |
| UNTESTED | Updates | Install a verified later share, review version status, ensure the personal automation targets the latest copy, and repeat both currency triggers. |

Do not advertise a supported iOS version until the owner records a physical pass for that version.
