import assert from "node:assert/strict";
import { test } from "node:test";
import { groupInvitePath, parseGroupInvite } from "./group-invite";
import { SITE_URL } from "./site";

const token = "1234567890abcdef1234567890abcdef1234";

test("extracts an invite from a link or a shared message", () => {
  assert.equal(parseGroupInvite(`${SITE_URL}${groupInvitePath(token)}`), token);
  assert.equal(parseGroupInvite(`دعوت گروه\n${SITE_URL}${groupInvitePath(token)}.`), token);
  assert.equal(parseGroupInvite(`/app/dong/join/${token}?join=1`), token);
  assert.equal(parseGroupInvite(`http://localhost:3000${groupInvitePath(token)}`, "http://localhost:3000"), token);
});

test("rejects external lookalike domains, credentials, malformed tokens, and unrelated URLs", () => {
  for (const value of [
    `https://attacker.example${groupInvitePath(token)}`,
    `https://accounting-app-lemon-nine.vercel.app.attacker.example${groupInvitePath(token)}`,
    `https://user:password@accounting-app-lemon-nine.vercel.app${groupInvitePath(token)}`,
    `${SITE_URL}/app/dong/join/short`, `${SITE_URL}/app/dong/${token}`, `${SITE_URL}/app/dong/join/${token}/extra`, "javascript:alert(1)",
  ]) assert.equal(parseGroupInvite(value), null);
});

test("joining intent is preserved on the authentication return URL", () => {
  assert.equal(groupInvitePath(token, true), `/app/dong/join/${token}?join=1`);
});
