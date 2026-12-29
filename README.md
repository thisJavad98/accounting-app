# دخل | Dakhl

Mobile-first personal accounting in Persian and English. Paste a bank SMS or read a receipt image, review the extracted fields, and keep a local ledger of income, expenses, transfers, balances, and savings. There is no remote ledger and no account: financial records stay in this browser's IndexedDB.

Live: [accounting-app-lemon-nine.vercel.app](https://accounting-app-lemon-nine.vercel.app) (landing page), with the app itself at [`/app`](https://accounting-app-lemon-nine.vercel.app/app).

V1.5 is the Foundation & Stability Update. See [CHANGELOG.md](CHANGELOG.md), [V1.5_RELEASE_NOTES.md](V1.5_RELEASE_NOTES.md), and [V1.5_QA_REPORT.md](V1.5_QA_REPORT.md). Smart SMS notes are in [SMART_SMS_RELEASE_NOTES.md](SMART_SMS_RELEASE_NOTES.md) and [SMART_SMS_QA_REPORT.md](SMART_SMS_QA_REPORT.md).

Settings has install guidance, light, dark and system themes, language, currency, JSON backup, CSV export, transaction search, and SMS import instructions.

It is an installable PWA: manifest with maskable icons, screenshots and shortcuts, and a service worker that precaches the app shell. After you open `/app` once online (or install to the home screen), day, month, reports, search, and settings work offline. Data stays in IndexedDB on the device. In-app navigation falls back to cached HTML when there is no network. The approved wordmark lives in `front/public/brand/` and is rendered by `front/src/components/logo.tsx`. `front/src/app/icon.svg` is the favicon and `/icons/{192,512,maskable,maskable-192,apple}` serves the approved PNG icons.

The repository is split into `front/` (Next.js PWA) and `back/` (Express + PostgreSQL for accounts and دَنگی دُنگی). Personal ledger data stays in the browser. Login is required only for دَنگی دُنگی.

## Run

Requires Node 20.9+ to run the app. Automated tests use `tsx --test` and need Node 22+. PostgreSQL is required for the Express API.

Local setup for each side:

- Frontend: [front/README.md](front/README.md)
- Backend: [back/README.md](back/README.md)

```bash
npm --prefix front install
npm --prefix back install
npm run db:setup
npm run dev     # front http://localhost:3000 and back http://127.0.0.1:4000
npm run build && npm start
npm test
npm run typecheck
npm run lint
npm run test:e2e
npm --prefix front run benchmark
```

## Getting bank SMS into the app

Browsers cannot read SMS directly. Dakhl uses on-device pasted SMS and offers an iPhone Shortcut setup guide. See [SMS_INTEGRATION.md](SMS_INTEGRATION.md).

- **Paste**: tap Add, then From bank SMS, and paste the text (or use the clipboard button).
- **Android**: copy the bank message, then paste it in Dakhl. The V1.5 web manifest and Android TWA omit the old share target so message text is not placed in a URL.
- **iPhone**: add Dakhl to the Home Screen from `/app`, install Dakhl-SMS-PWA from the in-app guide, then turn on Message Automation. Shortcut 1.3 reads an incoming SMS through Message Automation, copies an accepted deposit, withdrawal, or balance notice locally, and opens the Home Screen app. Dakhl reads the clipboard only after you tap Read the SMS. Manual copy and paste remains available. Physical iPhone and Automation checks are listed in [docs/IOS_DEVICE_QA.md](docs/IOS_DEVICE_QA.md).

The SMS is parsed in the browser. Amount, currency, income or expense, bank, balance, date and time (Jalali or Gregorian), account digits, a suggested title, and a category are extracted when the message contains them. Nothing is saved until you confirm. Exact duplicate SMS imports are rejected; similar payments are offered for review.

## Persian voice expenses

Open **Add → Voice expenses** in a browser on localhost or HTTPS. Allow microphone access and record up to 60 seconds. Give a full amount and unit for each purchase. For example, say the following in Persian.

> ناهار صد و پنجاه هزار تومان از بانک ملت، تاکسی هشتاد هزار تومان از بانک ملی.

Replay the audio, correct the transcript or individual fields, and confirm or discard each draft. Entries use the selected ledger day. When a matching earlier balance exists, the dashboard shows an estimate after confirmed voice expenses. A newer statement supersedes earlier deductions. If there is no previous balance, the expense can still be recorded. Ambiguous speech can produce incorrect or missing drafts. Check all amounts and banks before saving.

Run the following from the repository root on macOS with Git, a C++ toolchain, curl, shasum and CMake (or Python with pip).

```bash
npm run voice:setup
npm run dev
```

Setup builds [whisper.cpp](https://github.com/ggml-org/whisper.cpp) and downloads the multilingual large-v3 model (about 3 GB) into the ignored `.voice/` directory. After setup, the root dev command starts the engine on loopback. For a frontend started separately, run `npm run dev:voice` in another terminal. Check `http://127.0.0.1:8788/health` for readiness. No cloud API key is required.

The browser sends mono 16 kHz WAV to `/api/voice/transcribe`. The route forwards only audio and speech settings to the server’s `VOICE_ENGINE_URL` (default `http://127.0.0.1:8788`). The browser matches accounts and banks locally. Audio and transcripts are temporary and excluded from IndexedDB and backups. For hosted deployments, run the engine separately on a private network accessible to the frontend server and configure the URL there. Text entry and review still work without the engine.

## Receipt images

Add → From a receipt sends a JPEG, PNG, or WebP image to the same-origin `/api/receipts/extract` proxy. The proxy forwards the image to the independent engine in [`receipt-engine/`](receipt-engine/). The image and OCR text are not stored in IndexedDB or backups. Nothing is saved until you confirm. If the engine is offline, Dakhl offers manual entry and the rest of the app stays available.

Run the engine locally:

```bash
cd receipt-engine
python3 scripts/download-models.py
cargo run --release -- serve --bind 127.0.0.1:8787
```

Set `RECEIPT_ENGINE_URL` if the engine is not on `http://127.0.0.1:8787`. Set `RECEIPT_ENGINE_TOKEN` when the engine requires a bearer token. Accuracy percentages are not claimed until a gold set of real receipts is measured.

## Storage

Financial records live in the IndexedDB database `dakhl` (schema version 2). Language and appearance remain in `dk_lang` and `dk_theme` cookies so the first paint can set locale and theme. Existing cookie ledgers (`dk_tn`, `dk_t0..t2`, `dk_sav`, and related preference cookies) migrate automatically on first V1.5 launch. See [DATA_MODEL.md](DATA_MODEL.md) and [BACKUP_FORMAT.md](BACKUP_FORMAT.md).

## Android TWA for Cafe Bazaar

The Android package is `app.dakhl.twa` and requires Android 7.0 or later. Its launcher opens `/app` on the production origin. Cafe Bazaar reads that origin from `android.support.customtabs.trusted.DEFAULT_URL` and checks the `cafebazaar_twa` entry in [assetlinks.json](front/public/.well-known/assetlinks.json). The Android and Chrome association in the same file uses the SHA-256 fingerprint of the installed APK's signing certificate.

Build the signed APK with Bubblewrap CLI 1.27.0, JDK 17 (`JAVA_HOME`), Android SDK Platform 36 and Build Tools 36.0.0. Set `ANDROID_HOME` if the SDK is installed outside Bubblewrap's default directory. The Bubblewrap configuration must also point to the installed JDK and SDK.

```bash
bash android/build-apk.sh Dakhl-release.apk
```

The script uses `release.p12` and `release.password` from `~/Library/Application Support/Dakhl/signing` on the release Mac. Set `DAKHL_SIGNING_DIR` to use a protected backup. Keep both files outside the repository. Reuse the same signing key and increment `appVersionCode` in [twa-manifest.json](android/twa-manifest.json) for each Bazaar update.

Deploy `/.well-known/assetlinks.json` to the production origin before uploading the signed APK through the Bazaar developer panel. On a device with Chrome or another TWA-capable browser, verify the APK opens `/app` without a browser address bar. Import SMS by copy and paste.
