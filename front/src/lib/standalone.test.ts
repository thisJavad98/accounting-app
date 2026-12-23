import assert from "node:assert/strict";
import { test } from "node:test";
import { isStandaloneApp } from "./standalone";

test("standalone detection stays false without a browser window", () => {
  assert.equal(isStandaloneApp(), false);
});
