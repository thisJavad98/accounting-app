import assert from "node:assert/strict";
import test from "node:test";
import { sessionUser } from "./session-user.js";

const account = {
  id: "test",
  phone: "09000000001",
  nickname: "Test",
  avatar_path: null,
  terms_version: null,
  terms_accepted_at: null,
};
const config = { welcomePhone: account.phone, welcomeMessage: "Personal greeting" };

test("only the configured session receives the greeting, and replacing the number revokes it", () => {
  const other = { ...account, id: "other", phone: "09000000002" };
  const changed = { ...config, welcomePhone: other.phone };
  assert.equal(sessionUser(account, config).welcomeMessage, config.welcomeMessage);
  assert.ok(!("welcomeMessage" in sessionUser(other, config)));
  assert.ok(!("welcomeMessage" in sessionUser(account, changed)));
  assert.equal(sessionUser(other, changed).welcomeMessage, config.welcomeMessage);
});

test("missing, malformed or multiple recipients disable the greeting", () => {
  for (const welcomePhone of [undefined, "", "0900", "*", account.phone + ",09000000002"]) {
    assert.ok(!("welcomeMessage" in sessionUser(account, { ...config, welcomePhone })));
  }
  assert.ok(!("welcomeMessage" in sessionUser(account, { ...config, welcomeMessage: "" })));
});
