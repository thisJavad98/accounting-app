# Dakhl Smart SMS — release notes

This update keeps Dakhl local-first. Bank messages stay on the device. Shortcut 1.2 copies accepted text to the local clipboard and opens the installed Home Screen app.

## What users can do

- Add Dakhl to the Home Screen from `/app`.
- Install **Dakhl SMS** from the configured iCloud link.
- On iOS 27, turn on the Message automation inside the shortcut. On iOS 26, create a Message automation that runs Dakhl SMS.
- When a matching bank SMS arrives, Dakhl opens and offers **Read the SMS**. Review the fields, then confirm to save.
- Paste a bank SMS manually when a Shortcut or Automation is unavailable.
- Run the in-app synthetic sample. That test checks local parsing. It does not confirm Shortcut installation or Message Automation.

## Production configuration

- App: [accounting-app-lemon-nine.vercel.app](https://accounting-app-lemon-nine.vercel.app)
- Import route: `/app/sms-import`
- Guide: `/app/settings/sms-ios`
- Home Screen open address: `webapp://accounting-app-lemon-nine.vercel.app/app`
- Shortcut version: 1.2.0

## Still required from the owner

Physical iPhone installation, Message Automation, Home Screen behavior, clipboard permission prompts, locked-device behavior and offline Shortcut runs are untested. Use [docs/IOS_DEVICE_QA.md](docs/IOS_DEVICE_QA.md). Do not treat a browser sample pass as Automation success.

Issuer-wide production parser accuracy is also unmeasured. Fixture results are in [docs/SMS_PARSER_TEST_REPORT.md](docs/SMS_PARSER_TEST_REPORT.md).
