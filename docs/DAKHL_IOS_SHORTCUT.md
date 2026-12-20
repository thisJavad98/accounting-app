# Dakhl SMS · ثبت پیامک در دخل

Workflow version **1.1.0**. This release opens the installed Home Screen web app instead of Safari. Production keeps serving the previously published 1.0.0 share until a verified 1.1.0 iCloud link is configured. Dakhl cannot independently confirm that Automation is installed. Physical iPhone checks remain in the [device checklist](IOS_DEVICE_QA.md).

Current public 1.0.0 share, which still opens the HTTPS import route in Safari:

```text
https://www.icloud.com/shortcuts/7e27237ca3df4a5f9205f3a2810de63d
```

## Create the Shortcut

Use Apple Shortcuts on an iPhone. Name the Shortcut **Dakhl SMS** and use **ثبت پیامک در دخل** in the Persian description or localized release instructions. Keep a single installed workflow. In its details, turn on **Show in Share Sheet** and limit the accepted share type to **Text**. In the input header, set **If there’s no input** to **Ask For → Text**. This gives a manual runner an explicit paste field. Pass **Content** from Message Automation as described below. An automation that cannot provide the body should use the manual copy-and-paste fallback. [Apple input settings](https://support.apple.com/guide/shortcuts/apd8195f96d6/ios)

First add Dakhl to the Home Screen from `https://accounting-app-lemon-nine.vercel.app/app` and leave **Open as Web App** on. The Shortcut opens that installed app. Safari and Home Screen Dakhl keep separate local ledgers.

Add the following actions in order. The regular expressions are for **Match Text**, with the original input as a magic variable. The three filters are deliberately independent so they can be inspected on the phone.

| Order | Action | Input and output |
| --- | --- | --- |
| 1 | **Get Text from Input** | Input **Shortcut Input**. Output becomes the text for subsequent actions. |
| 2 | **Set Variable** | Set **Bank Message** to **Text** from action 1. |
| 3 | **If** | If **Bank Message** **does not have any value**, **Stop This Shortcut**, then **End If**. |
| 4 | **Match Text** | Match the **exclusion** pattern below in **Bank Message**. |
| 5 | **If** | If action 4’s **Matches** **has any value**, **Stop This Shortcut**, then **End If**. |
| 6 | **Match Text** | Match the **financial terms** pattern in **Bank Message**. |
| 7 | **If** | If action 6’s **Matches** **does not have any value**, **Stop This Shortcut**, then **End If**. |
| 8 | **Match Text** | Match the **money** pattern in **Bank Message**. It accepts a currency-adjacent value or a positively labelled amount with at least three digits. |
| 9 | **If** | If action 8’s **Matches** **does not have any value**, **Stop This Shortcut**, then **End If**. |
| 10 | **Copy to Clipboard** | Input **Bank Message** from action 2. Expand options and enable **Local Only**. If the editor offers **Expire At**, add **Current Date** and **Adjust Date → Add 2 minutes** immediately before this action. Set **Expire At** to **Adjusted Date**. |
| 11 | **URL** | Use the literal Home Screen address below. Do not use the HTTPS address; **Open URLs** sends HTTPS links to Safari. |
| 12 | **Open URLs** | Input **URL** from action 11. |

If your editor labels the terminating action **Stop and Output**, leave its output empty. In particular, action 10 uses the original message variable and action 12 uses only the URL variable. The clipboard may be replaced by a later accepted notice. The Home Screen app only reads on a tap. iOS ignores any path or hash on `webapp://`, so Dakhl opens at `/app` and offers **Read the SMS**. When Local Only is unavailable, use manual import while the owner verifies a supported action configuration. [Apple action options](https://support.apple.com/guide/shortcuts/apd081d9d61f/ios)

**Exclusion**

```regex
(?i)رمز[\s‌]*(?:پویا|یک[\s‌]*بار[\s‌]*مصرف|دوم|خرید)|کد[\s‌]*(?:ت[اأ]یید|ورود|فعال[\s‌]*سازی|احراز)|ناموفق|ت[اأ]یید نشد|انجام نشد|قرعه[\s‌]*کشی|جشنواره|تخفیف|سررسید|یادآوری|\b(?:otp|verification code|security code|failed|declined|unsuccessful|promotion|special offer|scheduled|pending)\b
```

**Financial terms**

```regex
(?i)برداشت|و[اآ]ر[یي]ز|خرید|پرداخت|دریافت|مانده|موجود[یي]|قابل برداشت|انتقال|کارت[\s‌]*به[\s‌]*کارت|کارمزد|استرداد|برگشت وجه|قسط|تسهیلات|\b(?:withdrawal|debit(?:ed)?|credit(?:ed)?|deposit|purchase|payment|balance|transfer|refund|salary|fee)\b
```

**Money**

```regex
(?i)[0-9۰-۹٠-٩](?:[0-9۰-۹٠-٩.,،٬٫ ]{0,26}[0-9۰-۹٠-٩])?[+−-]?[ \t]*(?:ر[یي]ال|تومان|IRR\b|IRT\b|rials?\b|tomans?\b)|(?:مبلغ|برداشت|و[اآ]ر[یي]ز|مانده|موجود[یي]|amount|withdrawal|deposit|balance)[ \t]*[:：]?[ \t]*[+−-]?[0-9۰-۹٠-٩](?:[.,،٬٫ ]?[0-9۰-۹٠-٩]){2,12}(?![0-9۰-۹٠-٩])
```

```text
webapp://accounting-app-lemon-nine.vercel.app/app
```

The older HTTPS route remains available for manual Safari import:

```text
https://accounting-app-lemon-nine.vercel.app/app/sms-import
```

Use the automatic screen to reduce irrelevant openings. Use manual Dakhl import if a legitimate message fails the light screening. Dakhl performs the complete parse, account review, duplicate check and confirmation locally. Personal automations can be included in the device’s iCloud backup under Apple’s own settings. The published Shortcut definition contains its action graph and fixed URL. It contains no customer message. [Apple personal automation overview](https://support.apple.com/guide/shortcuts/-apd690170742/ios)

## Wire the owner’s Message Automation

1. Under **Shortcuts → Automation**, create a **Message** automation. Set **Message Contains** to **ریال**. Choose **Run Immediately** if offered.
2. In the action editor choose **Run Shortcut**, select **Dakhl SMS**, expand the action’s input, and pass the automation **Shortcut Input → Content**. Confirm that the magic variable carries the message body. If the release offers a direct shortcut selection that supplies the body correctly, that selection is also valid. Use the explicit action on devices where direct selection fails the handoff test.
3. For **تومان**, create a second Message automation with the same Run Shortcut action. For selected bank senders, use **Sender** alone when available. Sender and phrase set together must both match. A known bank may offer more than one sender. Use the sender visible in the owner’s own Messages app and test it.
4. Some releases expose a shortcut’s automation options in its editor. Use the Apple guide’s version selector for screen labels. Shipping depends on passing the device checks on each supported iOS version. [Apple communication triggers](https://support.apple.com/guide/shortcuts/communication-triggers-apdd711f9dff/ios) · [Apple automation guide](https://support.apple.com/guide/shortcuts/add-automations-apdfbdbd7123/ios)

Manual fallback works from both Safari and the Home Screen app. Copy the bank message in Messages, open the desired Dakhl installation, and select **Add → From bank SMS**. If several messages arrive before pasting, copy and import each one directly from Messages. [Device test checklist](IOS_DEVICE_QA.md)

## Publish and configure

1. Run the device checklist with the created shortcut. Check the original message goes only to the local clipboard and that the opened address is the `webapp://` Home Screen URL, with no SMS text.
2. In the Shortcut editor, choose **Share → Copy iCloud Link**. Open the copied link from a separate iPhone or Apple account and install it. Verify the name, version and action graph from the shared copy. Apple’s **Export File** with the **Anyone** option is another supported artifact when the owner needs a signed file. [Apple sharing instructions](https://support.apple.com/guide/shortcuts/apdf01f8c054/ios)
3. Set `NEXT_PUBLIC_DAKHL_SHORTCUT_URL` to the verified iCloud share URL and `NEXT_PUBLIC_DAKHL_SHORTCUT_VERSION` to its published version, `1.1.0` after that share exists. Rebuild the app for those build-time public settings to take effect. For a newer share, publish and verify the replacement before changing both settings. The site validates the URL structure. The install confirmation in Settings records the user’s own report.
4. Test the deployed installation button and Home Screen open path. If an update installs a second copy, choose that copy in **Run Shortcut** and repeat the synthetic test before relying on it. A successful sample parse in the browser is not proof that Message Automation ran.

Do not invent or reuse an unverified iCloud link. Apple’s CLI can list, run and sign existing Shortcuts. Use the Shortcuts editor for authoring and the project owner’s Apple account for distribution and device QA. [Apple command-line guide](https://support.apple.com/guide/shortcuts-mac/apd455c82f02/mac)
