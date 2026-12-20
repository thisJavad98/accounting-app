# Dakhl Smart SMS — release notes

This update keeps Dakhl local-first. Bank messages stay on the device. Shortcut 1.1 copies accepted text to the local clipboard and opens the installed Home Screen app.

## What users can do

- Paste a bank SMS, review the extracted fields, and confirm before anything is saved.
- Open **Settings → iPhone setup guide** in Persian or English.
- Add Dakhl to the Home Screen from `/app`.
- Install **Dakhl SMS** from the configured iCloud link, then create a personal Message Automation.
- After Shortcut 1.1 opens Home Screen Dakhl, tap **Read the SMS**. The current public 1.0.0 share still opens Safari.
- Use manual copy and paste when a Shortcut or Automation is unavailable.
- Run the in-app synthetic sample. That test checks local parsing. It does not confirm Shortcut installation or Message Automation.

## Production configuration

- App: [accounting-app-lemon-nine.vercel.app](https://accounting-app-lemon-nine.vercel.app)
- Import route: `/app/sms-import`
- Guide: `/app/settings/sms-ios`
- Home Screen open address: `webapp://accounting-app-lemon-nine.vercel.app/app`
- Current public share until a verified 1.1.0 link is published: version 1.0.0, `https://www.icloud.com/shortcuts/7e27237ca3df4a5f9205f3a2810de63d`

## Still required from the owner

Physical iPhone installation, Message Automation, Home Screen behavior, clipboard permission prompts, locked-device behavior and offline Shortcut runs are untested. Use [docs/IOS_DEVICE_QA.md](docs/IOS_DEVICE_QA.md). Do not treat a browser sample pass as Automation success.

Issuer-wide production parser accuracy is also unmeasured. Fixture results are in [docs/SMS_PARSER_TEST_REPORT.md](docs/SMS_PARSER_TEST_REPORT.md).
