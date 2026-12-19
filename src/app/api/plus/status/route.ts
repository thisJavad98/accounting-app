import { connection, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { PLUS_COOKIE, readEntitlementCookie } from "@/lib/plus-cookie";
import { paymentMode } from "@/lib/plus-config";

export async function GET() {
  await connection();
  if (paymentMode() !== "sandbox") {
    return NextResponse.json({ status: "free" });
  }
  const cookie = (await cookies()).get(PLUS_COOKIE)?.value;
  const entitlement = await readEntitlementCookie(cookie);
  return NextResponse.json(entitlement ?? { status: "free" });
}
