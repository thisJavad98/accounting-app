import { connection, NextResponse } from "next/server";
import { createCheckout } from "@/lib/payment-adapter";
import type { PlusPlanId } from "@/lib/plus-config";

export async function POST(request: Request) {
  await connection();
  const body = await request.json() as { plan?: PlusPlanId; accountId?: string };
  if (body.plan !== "monthly" && body.plan !== "yearly") {
    return NextResponse.json({ status: "error", reason: "invalid-plan" }, { status: 400 });
  }
  const result = createCheckout({ plan: body.plan, accountId: body.accountId || "local" });
  return NextResponse.json(result, { status: result.status === "error" ? 400 : 200 });
}
