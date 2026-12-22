import assert from "node:assert/strict";
import { test } from "node:test";
import { shortcutAcceptsSms } from "./sms/shortcut-screen";
import { CONNECTION_SAMPLE } from "./sms/connection";

test("the iPhone Shortcut screen accepts completed bank notices and ignores codes", () => {
  assert.equal(shortcutAcceptsSms(CONNECTION_SAMPLE), true);
  assert.equal(shortcutAcceptsSms("بانک ملت\nواریز: ۱٬۲۵۰٬۰۰۰ ریال\nمانده: ۳٬۴۰۰٬۰۰۰ ریال"), true);
  assert.equal(shortcutAcceptsSms("بانک ملی\nبرداشت ۵۰۰٬۰۰۰ ریال"), true);
  assert.equal(shortcutAcceptsSms("بلو\n۲,۶۰۰,۰۰۰ریال از حساب شما پرید."), true);
  assert.equal(shortcutAcceptsSms("بانک ملت\nمبلغ ۱۰۰۰۰۰ ریال از حساب کسر شد"), true);
  assert.equal(shortcutAcceptsSms("بانک سامان\nموجودی: ۲٬۵۰۰٬۰۰۰ ریال"), true);
  assert.equal(shortcutAcceptsSms("بانک ملی\nرمز پویا مبلغ 500 ریال"), false);
  assert.equal(shortcutAcceptsSms("خرید ناموفق: ۱۰۰٬۰۰۰ ریال"), false);
  assert.equal(shortcutAcceptsSms(""), false);
});
