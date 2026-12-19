import { connection, NextResponse } from "next/server";
import { paymentMode } from "@/lib/plus-config";

const seen = new Set<string>();

export async function POST(request: Request) {
  await connection();
  if (paymentMode() === "disabled") {
    return NextResponse.json({ status: "disabled" }, { status: 403 });
  }
  const signature = request.headers.get("x-dakhl-signature");
  const secret = process.env.DAKHL_PLUS_WEBHOOK_SECRET;
  if (!secret || signature !== secret) {
    return NextResponse.json({ status: "invalid-signature" }, { status: 401 });
  }
  const body = await request.json() as { eventId?: string };
  if (!body.eventId) return NextResponse.json({ status: "invalid" }, { status: 400 });
  if (seen.has(body.eventId)) return NextResponse.json({ status: "duplicate" });
  seen.add(body.eventId);
  return NextResponse.json({ status: "accepted" });
}
