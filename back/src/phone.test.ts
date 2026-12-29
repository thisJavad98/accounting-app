import assert from "node:assert/strict";
import test from "node:test";
import { normalizeCardNumber, normalizeNickname, normalizePassword, normalizePhone } from "./phone.js";
import { customSplit, equalSplit } from "./split.js";

test("normalizes Iranian mobile numbers", () => {
  assert.equal(normalizePhone("09121234567"), "09121234567");
  assert.equal(normalizePhone("۰۹۱۲۱۲۳۴۵۶۷"), "09121234567");
  assert.equal(normalizePhone("+98 912 123 4567"), "09121234567");
  assert.equal(normalizePhone("989121234567"), "09121234567");
  assert.equal(normalizePhone("9121234567"), null);
});

test("normalizes 16-digit card numbers", () => {
  assert.equal(normalizeCardNumber("۶۰۳۷۹۹۱۲۳۴۵۶۷۸۹۰"), "6037991234567890");
  assert.equal(normalizeCardNumber("6037 9912 3456 7890"), "6037991234567890");
  assert.equal(normalizeCardNumber("1234"), null);
});

test("validates nickname and password", () => {
  assert.equal(normalizeNickname("  مینا  "), "مینا");
  assert.equal(normalizeNickname("ا"), null);
  assert.equal(normalizeNickname("a".repeat(40)), "a".repeat(40));
  assert.equal(normalizeNickname("a".repeat(41)), null);
  assert.equal(normalizePassword("12345"), null);
  assert.equal(normalizePassword("123456"), "123456");
});

test("splits amounts equally and keeps the remainder", () => {
  assert.deepEqual(equalSplit(100, ["a", "b", "c"]), [
    { userId: "a", amountRial: 34 },
    { userId: "b", amountRial: 33 },
    { userId: "c", amountRial: 33 },
  ]);
});

test("accepts a custom split that sums to the total", () => {
  assert.deepEqual(
    customSplit(100, [
      { userId: "a", amountRial: 70 },
      { userId: "b", amountRial: 30 },
    ]),
    [
      { userId: "a", amountRial: 70 },
      { userId: "b", amountRial: 30 },
    ],
  );
  assert.throws(() => customSplit(100, [{ userId: "a", amountRial: 40 }]), /share_mismatch/);
});
