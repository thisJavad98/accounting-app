import { connection, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifySandboxPayment } from "@/lib/payment-adapter";
import { PLUS_COOKIE, signEntitlementCookie } from "@/lib/plus-cookie";
import { paymentMode, planAmountIrt, type PlusPlanId } from "@/lib/plus-config";

export async function POST(request: Request) {
  await connection();
  if (paymentMode() !== "sandbox") {
    return NextResponse.json({ status: "disabled" }, { status: 403 });
  }
  const body = await request.json() as { checkoutId?: string; plan?: PlusPlanId; eventId?: string };
  if (!body.checkoutId || !body.eventId || (body.plan !== "monthly" && body.plan !== "yearly")) {
    return NextResponse.json({ status: "error" }, { status: 400 });
  }
  const result = verifySandboxPayment({
    checkoutId: body.checkoutId,
    plan: body.plan,
    eventId: body.eventId,
    paidAmountIrt: planAmountIrt(body.plan),
  });
  if (result.entitlement.status === "plus-active") {
    const signed = await signEntitlementCookie(result.entitlement);
    if (signed) {
      (await cookies()).set(PLUS_COOKIE, signed, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: process.env.NODE_ENV === "production",
        maxAge: 60 * 60 * 24 * 400,
      });
    }
  }
  return NextResponse.json(result);
}
