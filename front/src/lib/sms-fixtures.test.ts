import assert from "node:assert/strict";
import { test } from "node:test";
import { smsFixtures } from "../../tests/fixtures/sms/v1";
import { analyzeBankSms, MAX_SMS_LENGTH, parseBankSmsBatch } from "./sms-parser";
import { findBank, iranianBanks } from "./sms/banks";
import { CONNECTION_SAMPLE, newerShortcut, shortcutConfig, shortcutOpensHomeScreen, testSmsConnection } from "./sms/connection";
import { PWA_OPEN_URL } from "./site";
import { redactSmsExample } from "./sms/redact";

for (const fixture of smsFixtures) {
  test(`SMS v1 ${fixture.id} (${fixture.evidence})`, () => {
    const actual = analyzeBankSms(fixture.sms, { sender: fixture.sender });
    if (fixture.rejected) {
      assert.deepEqual(actual, { status: "rejected", reason: fixture.rejected });
    } else if (fixture.unsupported) {
      assert.equal(actual.status, "unsupported");
    } else {
      assert.equal(actual.status, "recognized");
      assert.ok(actual.status === "recognized");
      for (const [field, value] of Object.entries(fixture.expected ?? {})) {
        assert.equal(actual.parsed[field as keyof typeof actual.parsed], value, field);
      }
    }
  });
}

test("all bank IDs and aliases resolve deterministically", () => {
  assert.equal(new Set(iranianBanks.map((bank) => bank.id)).size, iranianBanks.length);
  for (const bank of iranianBanks) {
    for (const name of [bank.fa, bank.en, ...bank.aliases ?? []]) assert.equal(findBank(name)?.id, bank.id, name);
  }
  assert.equal(findBank("بانک قرض الحسنه"), undefined);
});

test("copies the exact synthetic test expectations without making financial changes", () => {
  assert.equal(testSmsConnection(CONNECTION_SAMPLE), "success");
  assert.equal(testSmsConnection(CONNECTION_SAMPLE.replace("۲٬۶۰۰٬۰۰۰", "۲٬۵۰۰٬۰۰۰")), "partial");
  assert.equal(testSmsConnection(""), "failed");
});

test("accepts only configured iCloud share links and compares semantic versions", () => {
  assert.deepEqual(shortcutConfig(undefined, undefined), { link: null, version: null });
  const path = `/shortcuts/${"0".repeat(32)}`;
  assert.equal(shortcutConfig(`https://www.icloud.com${path}?sms=bad`, "1.0.0").link, null);
  assert.equal(shortcutConfig(`https://www.icloud.com.example.test${path}`, "1.0.0").link, null);
  assert.equal(shortcutConfig(`https://www.icloud.com${path}`, "1.0.0").version, "1.0.0");
  assert.equal(newerShortcut("1.11.0", "1.9.9"), true);
  assert.equal(newerShortcut("1.9.0", "1.9.9"), false);
  assert.equal(newerShortcut("2.0.0", "2.0.0"), false);
  assert.equal(shortcutOpensHomeScreen("1.0.0"), false);
  assert.equal(shortcutOpensHomeScreen("1.1.0"), true);
  assert.equal(shortcutOpensHomeScreen("1.2.0"), true);
  assert.equal(shortcutOpensHomeScreen("1.3.0"), true);
  assert.equal(shortcutOpensHomeScreen(null), false);
  assert.equal(PWA_OPEN_URL, "webapp://accounting-app-lemon-nine.vercel.app/app");
  assert.equal(PWA_OPEN_URL.includes("sms"), false);
});

test("bounds malformed messages and keeps rejection isolated within a batch", () => {
  assert.equal(analyzeBankSms("1".repeat(MAX_SMS_LENGTH + 1)).status, "unsupported");
  const valid = "بانک ملت\nبرداشت: 2,600,000 ریال\nمانده: 5000000 ریال";
  assert.equal(parseBankSmsBatch(`بانک ملی\nرمز پویا مبلغ 500 ریال\n\n${valid}`).length, 1);
  assert.equal(parseBankSmsBatch(`${valid}\nموجودی قابل برداشت 3000000 ریال\n\n${valid}`).length, 2);
});

test("prepares a redacted draft without raw account, tracking and merchant values", () => {
  const clean = redactSmsExample("1234\nمرجع: AA00009\nنام مشتری: نام آزمایشی\nپذیرنده: فروشگاه نمونه\nhttps://example.test/receipt");
  for (const privateValue of ["1234", "AA00009", "نام آزمایشی", "فروشگاه نمونه", "example.test"]) {
    assert.equal(clean.includes(privateValue), false);
  }
});
