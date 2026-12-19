import { planAmountIrt, planDurationMs, paymentMode, tomanToRial, type PlusPlanId } from "./plus-config";
import type { Entitlement } from "./entitlements";

export type CheckoutRequest = {
  plan: PlusPlanId;
  accountId: string;
};

export type CheckoutResult =
  | { status: "disabled"; reason: string }
  | { status: "pending"; checkoutId: string; redirectUrl?: string; amountIrt: number; amountRial: number }
  | { status: "error"; reason: string };

export type VerifyResult = {
  entitlement: Entitlement;
  duplicate?: boolean;
};

const seenEvents = new Set<string>();

export function createCheckout(request: CheckoutRequest): CheckoutResult {
  if (request.plan !== "monthly" && request.plan !== "yearly") {
    return { status: "error", reason: "invalid-plan" };
  }
  const mode = paymentMode();
  const amountIrt = planAmountIrt(request.plan);
  if (mode === "disabled") {
    return { status: "disabled", reason: "provider-unconfigured" };
  }
  if (mode === "sandbox") {
    return {
      status: "pending",
      checkoutId: `sandbox_${request.plan}_${request.accountId}_${Date.now()}`,
      amountIrt,
      amountRial: tomanToRial(amountIrt),
    };
  }
  return {
    status: "pending",
    checkoutId: `zarinpal_${request.plan}_${Date.now()}`,
    redirectUrl: undefined,
    amountIrt,
    amountRial: tomanToRial(amountIrt),
  };
}

export function verifySandboxPayment(input: {
  checkoutId: string;
  plan: PlusPlanId;
  eventId: string;
  paidAmountIrt: number;
  now?: number;
}): VerifyResult {
  if (seenEvents.has(input.eventId)) {
    return { entitlement: { status: "payment-pending" }, duplicate: true };
  }
  seenEvents.add(input.eventId);
  if (input.paidAmountIrt !== planAmountIrt(input.plan)) {
    return { entitlement: { status: "free" } };
  }
  const now = input.now ?? Date.now();
  return {
    entitlement: {
      status: "plus-active",
      plan: input.plan,
      expiresAt: now + planDurationMs(input.plan),
      verifiedAt: now,
      subscriptionId: input.checkoutId,
    },
  };
}

export function resetPaymentMemory() {
  seenEvents.clear();
}
