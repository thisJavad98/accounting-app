import assert from "node:assert/strict";
import test from "node:test";
import { ORG_PLANS, activationExpiry, canOrgMessage, effectiveOrgPlan, isWithinOrgGroupLimit, orgGroupLimit } from "./plans.js";

test("plan limits match the published tiers", () => {
  assert.equal(orgGroupLimit("free"), 10);
  assert.equal(orgGroupLimit("pro"), 200);
  assert.equal(orgGroupLimit("max"), null);
  assert.equal(ORG_PLANS.pro.priceToman, 199_000);
  assert.equal(ORG_PLANS.max.priceToman, 9_999_000);
  assert.equal(isWithinOrgGroupLimit("free", 9), true);
  assert.equal(isWithinOrgGroupLimit("free", 10), false);
  assert.equal(isWithinOrgGroupLimit("pro", 199), true);
  assert.equal(isWithinOrgGroupLimit("pro", 200), false);
  assert.equal(isWithinOrgGroupLimit("max", 100_000), true);
});

test("only pro and max plans can message groups", () => {
  assert.equal(canOrgMessage("free"), false);
  assert.equal(canOrgMessage("pro"), true);
  assert.equal(canOrgMessage("max"), true);
});

test("an expired paid plan falls back to free", () => {
  const now = Date.parse("2026-12-29T00:00:00Z");
  assert.equal(effectiveOrgPlan("pro", null, now), "pro");
  assert.equal(effectiveOrgPlan("pro", new Date(now + 1000), now), "pro");
  assert.equal(effectiveOrgPlan("pro", new Date(now - 1000), now), "free");
  assert.equal(effectiveOrgPlan("max", new Date(now - 1), now), "free");
  assert.equal(effectiveOrgPlan("free", new Date(now + 1000), now), "free");
});

test("Pro and Max default to 30 days on activation and renewal", () => {
  const now = new Date("2026-12-29T00:00:00Z");
  const period = 30 * 24 * 60 * 60 * 1000;
  const future = new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000);
  for (const plan of ["pro", "max"] as const) {
    assert.equal(activationExpiry(plan, null, undefined, now)?.getTime(), now.getTime() + period);
    assert.equal(activationExpiry(plan, future, undefined, now)?.getTime(), future.getTime() + period);
  }
});

test("activation respects explicit durations and keeps free permanent", () => {
  const now = new Date("2026-12-29T00:00:00Z");
  const future = new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000);
  assert.equal(activationExpiry("pro", future, 7, now)?.getTime(), future.getTime() + 7 * 24 * 60 * 60 * 1000);
  assert.equal(activationExpiry("max", null, null, now), null);
  assert.equal(activationExpiry("pro", future, null, now), null);
  assert.equal(activationExpiry("free", null, undefined, now), null);
  assert.throws(() => activationExpiry("pro", null, 0, now), /invalid_duration/);
});
