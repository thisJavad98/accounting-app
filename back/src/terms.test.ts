import assert from "node:assert/strict";
import test from "node:test";
import { hasAcceptedTerms, TERMS_VERSION } from "./terms.js";

test("terms acceptance requires the current version and a recorded time", () => {
  assert.equal(hasAcceptedTerms({ terms_version: TERMS_VERSION, terms_accepted_at: "2026-12-26T00:00:00.000Z" }), true);
  assert.equal(hasAcceptedTerms({ terms_version: null, terms_accepted_at: null }), false);
  assert.equal(hasAcceptedTerms({ terms_version: TERMS_VERSION, terms_accepted_at: null }), false);
  assert.equal(hasAcceptedTerms({ terms_version: "2026-01-01", terms_accepted_at: "2026-01-01T00:00:00.000Z" }), false);
});
