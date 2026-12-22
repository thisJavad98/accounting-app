# Bank SMS import

Copy a bank message and choose **Add → From bank SMS** in Dakhl. Paste directly into the field or tap **Paste from clipboard** and allow access when prompted. Review the fields before confirming. For a balance-only message, choose or create the account. Dakhl records the balance without adding income or expenses.

## iPhone

Open **Settings → iPhone setup guide**. Add Dakhl to the Home Screen from `/app` first. Shortcut **1.3.0** receives the incoming SMS from Message Automation, copies an accepted deposit, withdrawal, or balance notice to the local clipboard, and opens the installed Home Screen app with `webapp://accounting-app-lemon-nine.vercel.app/app`. iOS ignores any path on that scheme, so Dakhl then offers **Read the SMS**. After review, confirm to save. A later SMS from a bank that is already in the balances list updates that bank balance. A new bank is added to the list. The user does not need to create an account for that balance. The public install link is the verified 1.3.0 share, and the installed Shortcut name is Dakhl-SMS-PWA. On iOS 27, turn on the Message automation inside the shortcut. On iOS 26, create a Message automation that runs Dakhl-SMS-PWA with the message Content. The sample test checks local parsing. It does not prove that the Shortcut or Message Automation ran on an iPhone. The fallback works without a Shortcut. Copy the text in Messages, open Dakhl from the Home Screen, and paste into the import form. Safari and Home Screen Dakhl may have separate local ledgers. Physical device status is in [docs/IOS_DEVICE_QA.md](docs/IOS_DEVICE_QA.md).

The owner’s workflow, sharing steps, and configuration are in the [Dakhl SMS Shortcut blueprint](docs/DAKHL_IOS_SHORTCUT.md). Manual Safari import still uses this fixed HTTPS route:

```text
https://accounting-app-lemon-nine.vercel.app/app/sms-import
```

Update older Shortcuts before using them again. Remove any action that puts SMS data in an opened address and switch to local clipboard handoff. Dakhl cleans up older SMS query links after navigation. A query may already have reached the host on an older app install or on the initial request.

## Android and desktop

Use manual copy and paste. The current web manifest and Android build omit the system share target. Older Android installs may still show Dakhl in the system share menu and can include message text in a web request. Update the install and use the clipboard flow. [Web Share Target behavior](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/share_target)

## Privacy and coverage

Dakhl parses in the browser and reads the clipboard after an explicit tap. A confirmed record stores its derived financial fields and local fingerprints. The original message stays in transient memory. A similar transaction can be saved after review when the evidence indicates a distinct payment.

- [Parser architecture and storage](docs/SMS_PARSER_ARCHITECTURE.md)
- [Iranian bank coverage](docs/IRANIAN_BANK_COVERAGE.md)
- [Fixture accuracy and performance report](docs/SMS_PARSER_TEST_REPORT.md)
- [iPhone device verification](docs/IOS_DEVICE_QA.md)
