import assert from "node:assert/strict";
import { test } from "node:test";
import { groupInvitePath, inviteDestination, parseGroupInvite } from "./group-invite";
import { SITE_URL } from "./site";

const token = "1234567890abcdef1234567890abcdef1234";

test("extracts an invite from a link or a shared message", () => {
  assert.deepEqual(parseGroupInvite(`${SITE_URL}${groupInvitePath(token)}`), { kind: "dong", token });
  assert.deepEqual(parseGroupInvite(`دعوت گروه\n${SITE_URL}${groupInvitePath(token)}.`), { kind: "dong", token });
  assert.deepEqual(parseGroupInvite(`/app/dong/join/${token}?join=1`), { kind: "dong", token });
  assert.deepEqual(parseGroupInvite(`http://localhost:3000${groupInvitePath(token)}`, "http://localhost:3000"), { kind: "dong", token });
});

test("rejects external lookalike domains, credentials, malformed tokens, and unrelated URLs", () => {
  for (const value of [
    `https://attacker.example${groupInvitePath(token)}`,
    `https://accounting-app-lemon-nine.vercel.app.attacker.example${groupInvitePath(token)}`,
    `https://user:password@accounting-app-lemon-nine.vercel.app${groupInvitePath(token)}`,
    `${SITE_URL}/app/dong/join/short`, `${SITE_URL}/app/dong/${token}`, `${SITE_URL}/app/dong/join/${token}/extra`, "javascript:alert(1)",
  ]) assert.deepEqual(parseGroupInvite(value), null);
});

test("joining intent is preserved on the authentication return URL", () => {
  assert.equal(groupInvitePath(token, true), `/app/dong/join/${token}?join=1`);
});

test("Plus QR codes and copied links preserve the invite type even with identical tokens", () => {
  for (const prefix of ["/plus", "/org", "/app/dong/plus"]) {
    const path = `${prefix}/join/${token}`;
    assert.deepEqual(parseGroupInvite(path), { kind: "plus", token });
    assert.deepEqual(parseGroupInvite(`Cafe: ${SITE_URL}${path}?source=qr`), { kind: "plus", token });
    assert.equal(parseGroupInvite(`https://outside.example${path}`), null);
    assert.equal(parseGroupInvite(path + "/other"), null);
  }
  assert.equal(inviteDestination({ kind: "plus", token }), `/app/dong/plus/join/${token}`);
  assert.equal(inviteDestination({ kind: "dong", token }), groupInvitePath(token, true));
});
