import assert from "node:assert/strict";
import { test } from "node:test";
import { CURRENT_RELEASE_ID, RELEASES, unseenReleases } from "./releases";

test("current release is the newest catalog entry", () => {
  assert.equal(CURRENT_RELEASE_ID, RELEASES[0].id);
  assert.ok(RELEASES[0].items.length >= 3);
});

test("first visit shows only the latest release", () => {
  assert.deepEqual(unseenReleases(null).map((release) => release.id), [CURRENT_RELEASE_ID]);
});

test("seen current release hides the modal list", () => {
  assert.deepEqual(unseenReleases(CURRENT_RELEASE_ID), []);
});

test("unknown seen id falls back to the latest release", () => {
  assert.deepEqual(unseenReleases("older-unknown").map((release) => release.id), [CURRENT_RELEASE_ID]);
});
