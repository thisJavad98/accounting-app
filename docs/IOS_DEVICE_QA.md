# Dakhl iPhone and PWA verification

Browser verification used the local production build in Playwright’s desktop Chromium and Pixel 7 Chromium profile. The suite exercises clipboard access, the three-stage wizard, the safe synthetic test, the cached import route, rejection, confirmation, account creation and balance-only persistence. The automation, installed Home Screen behavior, and iOS permission dialogs still require physical iPhone QA. Tested physical iOS versions are pending.

Record device model, exact iOS version/build, browser, shortcut version, app build, outcome and any prompt wording for each run. Exercise the oldest iOS release the owner intends to support and the current release. Use the sample in the guide, a modified synthetic toman example, and a disposable test ledger. Document the versions where the official procedure passes before advertising them.

| Workflow | Physical test and expected result |
| --- | --- |
| Shared link and installation | Open the exact configured iCloud link on a second iPhone. Inspect the action sequence and install the single workflow. |
| Manual | Run without input and explicitly paste the sample when asked. Run with Share Sheet text in an app that exposes text sharing. In both cases the fixed import URL opens and the sample is processed only as a test. |
| Message Automation, rial | Use a separate device to send the marked guide sample. Confirm **Run Immediately** behavior, the **Content** input and safe test result. Inspect the address for the fixed path. |
| Message Automation, toman | Create the second trigger and send a synthetic completed amount with تومان. Use a disposable ledger or cancel preview. Verify amount and unit. |
| Sender filter | Select a synthetic sender contact. Send a matching and a nonmatching phrase when Sender and Message Contains are both configured. Also test Sender alone. |
| Clipboard permissions | Test first-use Allow Paste and denial. After denial paste manually into the textarea. Verify unrelated clipboard text is preserved by Dakhl. |
| Safari and Home Screen | Initialize both. Run the Shortcut while each is open, closed and installed. Verify which local ledger displays the preview and test direct copy/paste into Home Screen Dakhl. |
| Locked, unlocked | Trigger both conditions. Record whether copying and opening succeed. After unlock, use Messages copy/paste if either action did not run. |
| Offline | Initialize the browser or installed app online, wait for the offline cache to finish, then enter Airplane Mode. Open the fixed URL where supported, and separately open Dakhl manually and paste. Verify review and confirmed local save. |
| Multiple close messages | Send two accepted messages in quick succession. Only the most recent clipboard value may survive. Review or cancel the current preview, then import the earlier message directly from Messages. |
| Non-financial and unknown | Send synthetic OTP, declined and promotional text and check that the Shortcut exits. Paste a labelled but unfamiliar message into Dakhl and verify the review or manual fallback. |
| Duplicate, cancel and confirm | Import one synthetic notice twice after confirmation and once after an app restart. Verify a single record. Cancel a different notice, then import again and confirm it. |
| Balance-only | Confirm a balance on a disposable account, then import an older dated balance for that account. The latest display and report stay at the newer value. Verify no income or expense is added. |
| Updates | Install a verified later share, review version status, ensure the personal automation targets the latest copy, and repeat both currency triggers. |
