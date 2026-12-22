# Receipt engine

Independent Rust service that reads a receipt image and returns structured fields. Dakhl talks to it through a same-origin proxy. The engine does not store images or write OCR text to logs.

## Setup

```bash
python3 scripts/download-models.py
cargo run --release -- serve --bind 127.0.0.1:8787
```

Health: `GET /health`

Extract: `POST /v1/receipts/extract` with multipart field `image`.

If `PORT` is set, `serve` binds `0.0.0.0:$PORT`. If `RECEIPT_ENGINE_TOKEN` is set, extract requires `Authorization: Bearer <token>`. Health stays open.

A container image can be built from the `Dockerfile`. The image downloads the pinned models during the build and listens on `$PORT`.

CLI without the HTTP server:

```bash
cargo run --release -- extract --text-file fixtures/bank-success.txt
cargo run --release -- extract --image path/to/receipt.jpg
```

Models stay in `models/` and are not committed. The download script checks SHA-256 checksums. Set `RECEIPT_MODELS_DIR` to override the directory.

A synthetic fixture can be rendered with:

```bash
python3 scripts/make-fixture.py
```

On macOS the fixture uses Core Text so Persian letters are shaped. `fixtures/bank-success.png` uses Latin digits. `fixtures/bank-persian.png`, `fixtures/pos-persian.png`, and `fixtures/invoice-persian.png` use Persian digits. After the line OCR pass, a glyph reader re-reads Persian, Arabic-Indic, and Latin digits so small Persian zeros are kept.

## Tests

```bash
cargo test
cargo run -- extract --text-file fixtures/bank-success.txt
cargo run -- extract --image fixtures/bank-success.png
```

Accuracy percentages are not claimed until a gold set of real receipts is measured.
