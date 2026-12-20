import { createServer } from "node:http";

const port = Number(process.env.RECEIPT_ENGINE_PORT ?? 8787);

function json(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
}

function field(value, confidence = 0.9) {
  return { value, confidence, source: "mock" };
}

const server = createServer(async (req, res) => {
  if (req.method === "GET" && req.url === "/health") {
    json(res, 200, { ok: true, ocr: true });
    return;
  }
  if (req.method === "POST" && req.url === "/v1/receipts/extract") {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks).toString("latin1");
    if (body.includes("low-quality")) {
      json(res, 200, {
        status: "lowQuality",
        documentType: "unknown",
        kind: field(null, 0),
        amount: field(null, 0),
        currency: field(null, 0),
        date: field(null, 0),
        time: field(null, 0),
        merchant: field(null, 0),
        bank: field(null, 0),
        cardSuffix: field(null, 0),
        tracking: field(null, 0),
        successful: field(null, 0),
        items: [],
        subtotal: field(null, 0),
        tax: field(null, 0),
        warnings: ["blurry"],
        quality: null,
        lines: [],
        imageSha256: "a".repeat(64),
      });
      return;
    }
    if (body.includes("failed-receipt")) {
      json(res, 200, {
        status: "rejected",
        documentType: "bank",
        kind: field("expense"),
        amount: field(1250000),
        currency: field("irr"),
        date: field("2026-12-20"),
        time: field("14:39"),
        merchant: field(null, 0),
        bank: field("بانک ملت"),
        cardSuffix: field("1234"),
        tracking: field("9988776655"),
        successful: field(false),
        items: [],
        subtotal: field(null, 0),
        tax: field(null, 0),
        warnings: ["failed_receipt"],
        quality: null,
        lines: [{ text: "ناموفق", confidence: 0.9 }],
        imageSha256: "b".repeat(64),
      });
      return;
    }
    json(res, 200, {
      status: "ok",
      documentType: "bank",
      kind: field("expense"),
      amount: field(1250000),
      currency: field("irr"),
      date: field("2026-03-03"),
      time: field("14:39"),
      merchant: field(null, 0),
      bank: field("بانک ملت"),
      cardSuffix: field("1234"),
      tracking: field("9988776655"),
      successful: field(true),
      items: [],
      subtotal: field(null, 0),
      tax: field(null, 0),
      warnings: [],
      quality: { width: 900, height: 1200, blur: 80, brightness: 180, contrast: 40, accepted: true, reasons: [] },
      lines: [{ text: "رسید کارت به کارت", confidence: 0.9 }],
      imageSha256: "c".repeat(64),
    });
    return;
  }
  json(res, 404, { error: "not_found" });
});

server.listen(port, "127.0.0.1");
