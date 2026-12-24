import assert from "node:assert/strict";
import { test } from "node:test";
import { notificationDay, parsePushPreferences, pushEndpointAllowed, pushPayload } from "./push-policy.js";

test("subscription endpoints accept supported push providers and reject local or attacker hosts", () => {
  for (const endpoint of ["https://fcm.googleapis.com/fcm/send/token", "https://updates.push.services.mozilla.com/wpush/v2/token", "https://web.push.apple.com/token"]) assert.equal(pushEndpointAllowed(endpoint), true);
  for (const endpoint of ["http://fcm.googleapis.com/token", "https://fcm.googleapis.com.attacker.test/", "https://127.0.0.1/", "https://localhost/", "https://example.com/", "https://user:pass@web.push.apple.com/token", "https://web.push.apple.com:444/token"]) assert.equal(pushEndpointAllowed(endpoint), false);
});

test("all notification preferences require explicit booleans", () => {
  assert.equal(parsePushPreferences({ chat: true }), null);
  assert.equal(parsePushPreferences({ chat: "false", debt: true, daily: true, releases: true }), null);
  assert.deepEqual(parsePushPreferences({ chat: false, debt: false, daily: true, releases: true }), { chat: false, debt: false, daily: true, releases: true });
});

test("daily reminder dates follow the Tehran calendar day at midnight", () => {
  assert.equal(notificationDay(new Date("2026-12-24T20:29:59Z")), "2026-12-24");
  assert.equal(notificationDay(new Date("2026-12-24T20:30:00Z")), "2026-12-25");
});

test("notification destinations open the relevant flow in both languages", () => {
  for (const locale of ["fa", "en"]) {
    assert.equal(pushPayload("chat", locale, { roomId: "group", roomName: "Trip" }).url, "/app/dong/group?tab=chat");
    assert.equal(pushPayload("debt", locale, { roomId: "group" }).url, "/app/dong/group");
    assert.equal(pushPayload("daily", locale).url, "/app#add-expense");
    assert.equal(pushPayload("release", locale).url, "/app#release-notes");
  }
});
