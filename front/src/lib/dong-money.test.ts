import assert from "node:assert/strict";
import { test } from "node:test";
import { detectCardBank } from "./card-bank";
import { formatCardDisplay, formatCardInput } from "./dong-money";

test("groups card digits in fours", () => {
  assert.equal(formatCardDisplay("6037991234567890", "en"), "6037-9912-3456-7890");
  assert.equal(formatCardDisplay("۶۰۳۷۹۹۱۲۳۴۵۶۷۸۹۰", "fa"), "۶۰۳۷-۹۹۱۲-۳۴۵۶-۷۸۹۰");
  assert.equal(formatCardInput("603799123456789099", "en"), "6037-9912-3456-7890");
  assert.equal(formatCardInput("6037-9912-3456", "en"), "6037-9912-3456");
});

test("identifies a published card BIN and leaves unknown prefixes unnamed", () => {
  assert.equal(detectCardBank("6037991234567890")?.id, "melli");
  assert.equal(detectCardBank("6104330000000000")?.fa, "بانک ملت");
  assert.equal(detectCardBank("6219861111111111")?.id, "saman");
  assert.equal(detectCardBank("6037"), null);
  assert.equal(detectCardBank("1111111111111111"), null);
});
