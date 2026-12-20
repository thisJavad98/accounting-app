import { connection, NextResponse } from "next/server";

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"]);

function engineUrl() {
  return (process.env.RECEIPT_ENGINE_URL ?? "http://127.0.0.1:8787").replace(/\/$/, "");
}

function looksLikeImage(bytes: Uint8Array) {
  const jpeg = bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const png = bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  const webp = bytes.length > 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
    && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
  return jpeg || png || webp;
}

export async function POST(request: Request) {
  await connection();
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }
  const image = form.get("image");
  if (!(image instanceof File)) return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  if (image.size > MAX_IMAGE_BYTES) return NextResponse.json({ error: "too_large" }, { status: 413 });
  const bytes = new Uint8Array(await image.arrayBuffer());
  if (!looksLikeImage(bytes) && !ALLOWED.has(image.type)) {
    return NextResponse.json({ error: "unsupported_type" }, { status: 400 });
  }

  const body = new FormData();
  const filename = image.name && image.name.length <= 120 ? image.name : "receipt.jpg";
  body.set("image", new Blob([bytes], { type: image.type || "image/jpeg" }), filename);
  try {
    const token = process.env.RECEIPT_ENGINE_TOKEN;
    const response = await fetch(`${engineUrl()}/v1/receipts/extract`, {
      method: "POST",
      body,
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(60_000),
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      return NextResponse.json(payload ?? { error: "engine_unavailable" }, { status: response.status === 503 ? 503 : 502 });
    }
    return NextResponse.json(payload, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "engine_unavailable" }, { status: 503 });
  }
}
