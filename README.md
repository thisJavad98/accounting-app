# دخل | Dakhl

Mobile-first personal accounting in Persian and English. Every bank SMS becomes an entry, the app asks what it was for, and the month view shows where the money went. There is no backend: all data lives in browser cookies.

Live: [accounting-app-lemon-nine.vercel.app](https://accounting-app-lemon-nine.vercel.app) (landing page), with the app itself at [`/app`](https://accounting-app-lemon-nine.vercel.app/app).

Settings has an install button, light, dark and system themes, language, currency, JSON backup and CSV export.

It is an installable PWA: manifest with maskable icons, screenshots and shortcuts, an Android share target, and a service worker that precaches the app shell. After you open `/app` once online (or install to the home screen), day, month, reports and settings work offline — data stays in cookies on the device, and in-app navigation falls back to cached HTML when there is no network. The logo lives in `src/components/logo.tsx`; `src/app/icon.svg` is the favicon and `/icons/{192,512,maskable,apple}` renders the PNG icons from the same mark.

## Run

Requires Node 20.9+.

```bash
npm install
npm run dev     # http://localhost:3000
npm run build && npm start
```

## Getting bank SMS into the app

Browsers cannot read SMS directly, so there are three ways in:

- **Paste**: tap Add, then From bank SMS, and paste the text (or use the clipboard button).
- **Android**: install the app as a PWA or from the signed TWA APK, then share an SMS to Dakhl. The share target opens `/app?text=...`.
- **iPhone**: create a Shortcuts automation on messages from your bank that runs URL Encode on the message, then Open URLs with `https://accounting-app-lemon-nine.vercel.app/app?sms=` followed by the encoded text. Settings shows the steps and always copies this production link, even when the app runs on localhost.

The SMS is read on the device, no server or AI service involved: amount, income or expense, bank, balance, date and time (Jalali or Gregorian), account digits, holder name, a suggested title and a category are extracted automatically. Every incoming SMS is saved right away, then a sheet asks for a title and the reason for the payment. If you tap Later, it stays in the "waiting for a title" banner.

## Storage

Transactions are stored as compact tuples, deflate-compressed, base64-encoded and split across `dk_t0..dk_t2` cookies (3.8 KB each). Cookies are sent with every request and Vercel rejects a `Cookie` header over 16 KB, so storage is capped at ~11 KB, roughly 400-500 entries. Settings warns at 80% and has backup download and restore.

## Android TWA for Cafe Bazaar

The Android package is `app.dakhl.twa` and requires Android 7.0 or later. Its launcher opens `/app` on the production origin. Cafe Bazaar reads that origin from `android.support.customtabs.trusted.DEFAULT_URL` and checks the `cafebazaar_twa` entry in [assetlinks.json](public/.well-known/assetlinks.json). The Android and Chrome association in the same file uses the SHA-256 fingerprint of the installed APK's signing certificate.

Build the signed APK with Bubblewrap CLI 1.27.0, JDK 17 (`JAVA_HOME`), Android SDK Platform 36 and Build Tools 36.0.0. Set `ANDROID_HOME` if the SDK is installed outside Bubblewrap's default directory. The Bubblewrap configuration must also point to the installed JDK and SDK.

```bash
bash android/build-apk.sh Dakhl-release.apk
```

The script uses `release.p12` and `release.password` from `~/Library/Application Support/Dakhl/signing` on the release Mac. Set `DAKHL_SIGNING_DIR` to use a protected backup. Keep both files outside the repository. Reuse the same signing key and increment `appVersionCode` in [twa-manifest.json](android/twa-manifest.json) for each Bazaar update.

Deploy `/.well-known/assetlinks.json` to the production origin before uploading the signed APK through the Bazaar developer panel. On a device with Chrome or another TWA-capable browser, verify the APK opens `/app` without a browser address bar and accepts shared text from Android.
