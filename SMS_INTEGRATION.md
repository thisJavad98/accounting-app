# Dakhl V1.5 bank SMS import

Dakhl parses pasted bank messages on the device. Review the amount, currency, direction, date, time and other extracted fields before saving. For a balance-only message, confirmation saves a reported balance without adding income or expenses.

## Paste on Android, iOS or desktop

1. Copy the bank message from your messaging app.
2. In Dakhl, choose **Add → From bank SMS**. Paste into the field or tap **Paste from clipboard** and allow the browser prompt if it appears.
3. Review any missing or ambiguous fields and confirm. If you paste multiple recognized messages, confirm each one.

On Android, use copy and paste for both the browser installation and the Cafe Bazaar app. Older Android installs may still list Dakhl in the system share menu, which can put message text in a web request. The V1.5 web manifest and Android build configuration omit that share target. [Web Share Target behavior](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/share_target)

## Set up iOS Shortcuts

1. In Safari, add Dakhl to the Home Screen, then open it once.
2. In **Shortcuts → Automation**, create a **Message** automation. Select your bank sender if available or match a phrase specific to its transaction messages. The automation options and labels can vary by iOS release. [Apple Shortcuts automation guide](https://support.apple.com/guide/shortcuts/add-automations-apdfbdbd7123/ios)
3. Add **Copy to Clipboard** with the incoming message as **Shortcut Input**. Open the action options, enable **Local Only**, and set a short expiration if offered. [Apple Shortcuts action options](https://support.apple.com/guide/shortcuts/apd081d9d61f/ios)
4. Add **Open URLs** with the fixed address below. Leave the address as shown. In the older automation, remove **URL Encode** and remove the message variable from **Open URLs** before using it again.

   ```text
   webapp://accounting-app-lemon-nine.vercel.app/app#paste-sms
   ```

5. In Dakhl, tap **Read message** and accept the system paste prompt if it appears. Review the details before confirming.

If the fixed link fails to open your installed app, open Dakhl manually after the automation copies the message and use **Add → From bank SMS**. The HTTPS version below can open the paste prompt in Safari. Safari and the Home Screen app may have separate local storage.

```text
https://accounting-app-lemon-nine.vercel.app/app#paste-sms
```

## Privacy and duplicate handling

Dakhl reads the clipboard after an explicit tap. A confirmed record stores its derived financial fields and a local fingerprint for exact duplicate checks. The full message is transient. A similar transaction can be saved separately after review, including when a legacy entry has no fingerprint. If two separate payments produce identical message text, verify the second payment on your bank statement and enter it manually.

Old query-based imports are discarded and the address is cleared. Update old Shortcuts and use clipboard import before sharing another message, since the initial navigation of an old link may already have exposed its query to the browser or hosting service. Older fragment-based links are still consumed locally when opened in the app. Use only the fixed clipboard prompt for new shortcuts.
