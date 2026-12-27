import assert from "node:assert/strict";
import test from "node:test";
import { isDongiPath, needsTermsAcceptance } from "./terms";

test("logged-in users without current terms acceptance need the gate", () => {
  assert.equal(needsTermsAcceptance(null), false);
  assert.equal(needsTermsAcceptance({ termsAccepted: true }), false);
  assert.equal(needsTermsAcceptance({ termsAccepted: false }), true);
  assert.equal(needsTermsAcceptance({}), true);
});

test("the terms gate belongs to Dongi Dongi routes only", () => {
  assert.equal(isDongiPath("/app/dong"), true);
  assert.equal(isDongiPath("/app/dong/new"), true);
  assert.equal(isDongiPath("/app/dong/join/abc"), true);
  assert.equal(isDongiPath("/app"), false);
  assert.equal(isDongiPath("/app/settings"), false);
  assert.equal(isDongiPath("/app/profile"), false);
  assert.equal(isDongiPath("/app/login"), false);
});
