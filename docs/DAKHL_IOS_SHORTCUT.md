# Dakhl SMS · ثبت پیامک در دخل

Workflow version **1.3.0**. When Message Automation is on, an incoming SMS is passed to the Shortcut. A completed deposit, withdrawal, or balance notice is copied to the local clipboard and the installed Home Screen app opens. Dakhl cannot independently confirm that Automation is installed. Physical iPhone checks remain in the [device checklist](IOS_DEVICE_QA.md).

The public share is configured by `NEXT_PUBLIC_DAKHL_SHORTCUT_URL` and `NEXT_PUBLIC_DAKHL_SHORTCUT_VERSION`. Do not invent or reuse an unverified iCloud link.

The verified 1.3.0 share is `https://www.icloud.com/shortcuts/f89abb0d1b89420bb3ece0ca6c764567`. Apple’s public record names it **Dakhl-SMS-PWA**, signing `APPROVED`. The downloaded graph copies an accepted SMS locally and opens `webapp://accounting-app-lemon-nine.vercel.app/app`.

## What the Shortcut does

1. Read the Shortcut input as text.
2. Stop if the text is empty, longer than 24,000 characters, an OTP, a failed notice, or a promotion.
3. Continue only when the text has a financial term and an amount. Version 1.3 accepts completed deposit and withdrawal notices, including «پرید» or «کسر شد», and balance notices.
4. Copy the original message to the local clipboard for two minutes.
5. Open `webapp://accounting-app-lemon-nine.vercel.app/app`.

iOS ignores any path on `webapp://`, so Dakhl opens at `/app` and offers **Read the SMS**. iOS does not allow a silent paste. The opened address contains no SMS text.

The unsigned workflow is built with `python3 scripts/build-ios-shortcut.py` and stored at `shortcuts/Dakhl-SMS.shortcut`.

```text
webapp://accounting-app-lemon-nine.vercel.app/app
```

Manual Safari import still uses:

```text
https://accounting-app-lemon-nine.vercel.app/app/sms-import
```

Safari and Home Screen Dakhl keep separate local ledgers. Add Dakhl to the Home Screen from `/app` and leave **Open as Web App** on.

## Turn on Automation

On iOS 27, open **Dakhl-SMS-PWA**, add a **Message** automation, set **Message Contains** to **ریال**, turn **Automation** on, and turn **Confirm Before Run** off. Repeat for **تومان**. Shared or newly added automations can arrive switched off.

On iOS 26 and earlier, create a **Message** automation in the Automation tab, choose **Run Immediately**, run **Dakhl-SMS-PWA**, and pass the message **Content** as its input. Repeat for **تومان**. If both Sender and Message Contains are set, both must match.

The first run may ask to allow the Shortcut and clipboard or URL access. Tap Allow, then Always Allow.

## Publish and configure

1. Build, sign, and import the shortcut. Confirm the opened address is the `webapp://` URL and that a synthetic «پرید» notice is copied.
2. Share the verified shortcut and copy its iCloud link. Open that link and inspect the action graph before using it.
3. Set `NEXT_PUBLIC_DAKHL_SHORTCUT_URL` and `NEXT_PUBLIC_DAKHL_SHORTCUT_VERSION` to the verified share, then rebuild.
4. Test the deployed install button. A browser sample pass is not proof that Message Automation ran.

Apple’s CLI can list, run and sign shortcuts. Use the Shortcuts editor and the owner’s Apple account for distribution and device QA.
