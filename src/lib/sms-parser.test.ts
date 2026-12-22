import assert from "node:assert/strict";
import { test } from "node:test";
import { dayKey, todayKey } from "./dates";
import { detectSmsInventoryPreview } from "./inventory";
import { intakeSms } from "./sms-intake";
import { looksLikeBankSms, parseBankSms, parseBankSmsBatch } from "./sms-parser";

const jalali = new Intl.DateTimeFormat("en-US-u-ca-persian-nu-latn", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
}).formatToParts(new Date());
const part = (type: string) => jalali.find((p) => p.type === type)?.value;
/** Today written the way an Iranian bank writes it, so the tests do not expire. */
const TODAY = `${part("year")}/${part("month")}/${part("day")}`;

const read = (sms: string) => {
  const parsed = parseBankSms(sms);
  assert.ok(parsed, `could not read: ${sms}`);
  return parsed;
};

test("reads an amount that shares its line with the balance", () => {
  const parsed = read("برداشت 1,250,000 ریال مانده 3,400,000");
  assert.equal(parsed.amount, 1_250_000);
  assert.equal(parsed.balance, 3_400_000);
  assert.equal(parsed.kind, "expense");
});

test("a one-line deposit is income, not an expense", () => {
  const parsed = read("واریز 50,000,000 ریال مانده 61,000,000");
  assert.equal(parsed.kind, "income");
  assert.equal(parsed.amount, 50_000_000);
});

test("a card number is not mistaken for the amount", () => {
  const parsed = read("خرید از کارت 0000-0000-0000-5678 مبلغ 1,250,000\nمانده 3,400,000");
  assert.equal(parsed.amount, 1_250_000);
});

test("a reference number is not mistaken for a date", () => {
  const parsed = read("برداشت:1,250,000\nپیگیری:123456-07-19\nمانده:3,400,000");
  assert.equal(parsed.at, null);
  assert.equal(parsed.dateStated, false);
});

for (const [label, written] of [
  ["year first", TODAY],
  ["day first", TODAY.split("/").reverse().join("/")],
  ["two-digit year", TODAY.slice(2)],
  ["dashes", TODAY.replace(/\//g, "-")],
] as const) {
  test(`a date written ${label} lands on today`, () => {
    const parsed = read(`برداشت:1,250,000\n${written} 14:23\nمانده:3,400,000`);
    assert.equal(parsed.dateStated, true);
    assert.equal(dayKey(new Date(parsed.at ?? 0)), todayKey());
  });
}

test("a bare clock time is not treated as a stated date", async () => {
  const parsed = read("برداشت 1,250,000 ساعت 14:23:51 مانده 3,400,000");
  assert.equal(parsed.dateStated, false);
  assert.equal(parsed.at, null);
  assert.equal(parsed.clock, "14:23");
  const result = await intakeSms("برداشت 1,250,000 ساعت 14:23:51 مانده 3,400,000", "IRT", []);
  assert.ok(result.status === "ready");
  assert.equal(result.review.missingDate, true);
  assert.equal(result.review.missingTime, false);
});

test("takes the merchant as the title", () => {
  assert.equal(read("خرید از دیجی کالا\nمبلغ 2,400,000 ریال\nمانده 9,100,000").suggestedTitle, "دیجی کالا");
  assert.equal(read("purchase 1,250,000 IRR at Starbucks. balance 3,400,000").suggestedTitle, "Starbucks");
  assert.equal(read("خرید از کارت 0000-0000-0000-5678 مبلغ 1,250,000").suggestedTitle, "");
});

test("reads an amount the SMS names with no word the parser knows", () => {
  const parsed = read("تراکنش کارت شما 1,250,000\nمانده 3,400,000");
  assert.equal(parsed.amount, 1_250_000);
  assert.equal(parsed.balance, 3_400_000);
});

test("reads thousands grouped with dots", () => {
  const parsed = read("تراکنش کارت شما 1.250.000 ریال\nمانده 3.400.000 ریال");
  assert.equal(parsed.amount, 1_250_000);
  assert.equal(parsed.balance, 3_400_000);
});

test("text that never mentions money is not an SMS, numbers or not", () => {
  assert.equal(parseBankSms("یادداشت جلسه فردا ساعت 10:30 اتاق 1,250,000"), null);
  assert.equal(parseBankSms("https://example.com/order/1250000"), null);
  assert.equal(looksLikeBankSms("یادداشت جلسه فردا"), false);
  assert.equal(looksLikeBankSms("برداشت 1,250,000 ریال"), true);
});

const OLD_SMS = "برداشت 1,250,000 در 2020/01/15 ساعت 14:23 مانده 3,400,000";

test("an SMS the bank dated on an earlier day keeps that day", async () => {
  const result = await intakeSms(OLD_SMS, "IRT", []);
  assert.equal(result.status, "old");
  assert.ok(result.status === "old");
  assert.equal(dayKey(new Date(result.tx.at)), "2020-01-15");
});

test("an old SMS already saved is a duplicate, not offered again", async () => {
  const first = await intakeSms(OLD_SMS, "IRT", []);
  assert.ok(first.status === "old");
  assert.equal((await intakeSms(OLD_SMS, "IRT", [first.tx])).status, "duplicate");
});

test("an SMS with no date at all is taken as new", async () => {
  const result = await intakeSms("برداشت: 1,250,000\nمانده: 3,400,000", "IRT", []);
  assert.equal(result.status, "ready");
});

test("the same undated SMS read twice is a duplicate", async () => {
  const sms = "بانک ملت\nبرداشت: 1,250,000\nمانده: 3,400,000";
  const first = await intakeSms(sms, "IRT", []);
  assert.equal(first.status, "ready");
  assert.ok(first.status === "ready");
  assert.equal((await intakeSms(sms, "IRT", [first.tx])).status, "duplicate");
});

test("retains rial values even with a toman display preference", async () => {
  const result = await intakeSms("برداشت 1,250,000 ریال مانده 3,400,000", "IRT", []);
  assert.ok(result.status === "ready");
  assert.equal(result.tx.originalCurrency, "IRR");
  assert.equal(result.tx.balanceCurrency, "IRR");
  assert.equal(result.tx.amount, 1_250_000);
  assert.equal(result.tx.balance, 3_400_000);
});

test("detects balance-only inventory SMS and multi-line balance", () => {
  const parsed = read("بانک سامان\nموجودی قابل برداشت:\n45,000,000 ریال");
  assert.equal(parsed.bank, "بانک سامان");
  assert.equal(parsed.balance, 45_000_000);
  assert.equal(parsed.amount, 0);
  assert.equal(parsed.balanceOnly, true);
});

test("a batch retains each detected balance for separate confirmation", async () => {
  const messages = [
    "بانک ملت\nبرداشت: 1,000,000 ریال\nمانده: 20,000,000 ریال",
    "بانک سامان\nواریز: 5,000,000 ریال\nموجودی: 35,000,000 ریال",
    "بانک ملت\nبرداشت: 2,000,000 ریال\nمانده: 18,000,000 ریال",
  ];
  const multiSms = [...messages, messages[0]].join("\r\n\r\n");
  assert.equal(parseBankSmsBatch(multiSms).length, 4);
  assert.equal(detectSmsInventoryPreview(multiSms, "IRT").rawCount, 4);
  const result = await intakeSms(multiSms, "IRT", []);
  assert.ok(result.status === "ready");
  assert.equal(result.extra?.length, 2);
});

test("reads an online payment receipt with a Persian month name", () => {
  const parsed = read(`بانک سامان
خرید اینترنتی
مبلغ :۶٬۹۰۱٬۲۳۴ ریال
زمان : یکشنبه، ۳ آبان ۱۴۰۵ ۱۴:۳۹
شرکت پرداخت : پرداخت فروشگاه آزمایشی
شماره پایانه : ۰۰۰۰۰۱۲۳
پرداخت از کارت : ‎۰۰۰۰  ۰۰۰۰  ۰۰۰۰  ۱۲۳۴
شماره پیگیری : ۰۰۰۱۰۰
شماره مرجع : ۰۰۰۰۰۰۰۰۰۲۰۰`);

  assert.equal(parsed.kind, "expense");
  assert.equal(parsed.amount, 6_901_234);
  assert.equal(parsed.currency, "IRR");
  assert.equal(parsed.dateStated, true);
  assert.equal(dayKey(new Date(parsed.at ?? 0)), "2026-10-25");
  assert.equal(new Date(parsed.at ?? 0).getHours(), 14);
  assert.equal(new Date(parsed.at ?? 0).getMinutes(), 39);
  assert.equal(parsed.account, "1234");
  assert.equal(parsed.suggestedTitle, "پرداخت فروشگاه آزمایشی");
  assert.equal(parsed.category, "shopping");
  assert.match(parsed.bank, /سامان/);
});


test("maps Persian and Arabic variants, spaces and decimals without rounding", () => {
  const parsed = read("بانك ملت\rواريز\t١ ٢٣٤ تومان\rمانده ۹۰٫۹۹ USD");
  assert.equal(parsed.kind, "income");
  assert.equal(parsed.currency, "IRT");
  assert.equal(parsed.amount, 1234);
  assert.equal(parsed.balanceCurrency, "USD");
  assert.equal(parsed.balance, 90.99);
  assert.equal(parsed.bank, "بانک ملت");
});

test("recognizes explicitly internal transfers and keeps external transfers as a debit", () => {
  assert.equal(read("انتقال بین حساب‌های خود 200,000 ریال").kind, "transfer");
  assert.equal(read("بانک ملت\nانتقال از حساب ****1234 مبلغ 200,000 ریال").kind, "expense");
  assert.equal(read("انتقال از حساب ****1234 مبلغ 200,000 ریال").account, "1234");
});

test("handles refunds and reversals that identify the credited amount", () => {
  assert.equal(read("Test Bank\nRefund $14.99, balance $42.11").kind, "income");
  const reversal = read("استرداد ۱۰۱ تومان");
  assert.equal(reversal.kind, "income");
  assert.equal(reversal.currency, "IRT");
  assert.equal(reversal.balance, null);
});

test("can parse a zero or negative reported balance", () => {
  assert.equal(read("موجودی 0 ریال").balance, 0);
  assert.equal(read("برداشت 50 EUR\nمانده -5.20 EUR").balance, -5.20);
});

test("leaves missing currency and transaction direction for confirmation", async () => {
  const result = await intakeSms("مبلغ 240000", "EUR", []);
  assert.ok(result.status === "ready");
  assert.equal(result.review.missingCurrency, true);
  assert.equal(result.review.missingKind, true);
  assert.equal(result.review.missingDate, true);
  assert.equal(result.review.missingTime, true);
  assert.equal(result.tx.bank, "");
  assert.equal(result.tx.balance, null);
  assert.equal(result.tx.smsAt, undefined);
});

test("rejects malformed or non-financial SMS and does not convert account references into amounts", () => {
  assert.equal(parseBankSms("رمز یکبارمصرف 123456 مبلغ 1,250,000 ریال"), null);
  assert.equal(parseBankSms("Verification code 118999 for your USD payment"), null);
  assert.equal(parseBankSms("انسداد حساب در ساعت 07:10"), null);
  assert.equal(parseBankSms("خرید از کارت 0000-0000-0000-1234 پیگیری: ABC1234"), null);
  assert.equal(parseBankSms("برداشت 1,23 ریال"), null);
  assert.equal(parseBankSms("واریز\nشماره پیگیری 123456789123"), null);
  const partial = read("برداشت نامشخص\nمانده 2,000 ریال");
  assert.equal(partial.balanceOnly, false);
  assert.equal(partial.ambiguousAmount, true);
});

test("does not assign impossible calendar dates or clock times", () => {
  const parsed = read("برداشت ۵۰۰ ریال 2026/02/30 28:61");
  assert.equal(parsed.at, null);
  assert.equal(parsed.timeStated, false);
  assert.equal(parsed.dateStated, false);
  assert.equal(read("واریز 500 ریال 1404/12/31").dateStated, false);
  const knownDate = read("برداشت 500 ریال 2026-02-28");
  assert.equal(knownDate.dateStated, true);
  assert.equal(knownDate.timeStated, false);
});

test("requires amount confirmation when two candidates have equal evidence", async () => {
  const result = await intakeSms("مبلغ 400 ریال مبلغ 700 ریال", "IRT", []);
  assert.ok(result.status === "ready");
  assert.equal(result.review.ambiguousAmount, true);
});

test("exact fingerprints survive serialization, preference changes, and transaction edits", async () => {
  const original = "بانك ملت\r\nبرداشت: ۱٬۲۵۰٬۰۰۰ ريال\nحساب: ****۱۲۳۴";
  const equivalent = "بانک ملت\nبرداشت: 1,250,000 ریال\nحساب: ****1234";
  const first = await intakeSms(original, "IRR", []);
  assert.ok(first.status === "ready");
  const restored = JSON.parse(JSON.stringify([{ ...first.tx, title: "Sample", at: Date.now() }]));
  assert.equal((await intakeSms(equivalent, "USD", restored)).status, "duplicate");
  assert.equal(first.tx.smsAccountSuffix, "1234");
  assert.equal(first.tx.accountId, undefined);
  assert.match(first.tx.smsFingerprint ?? "", /^[a-f0-9]{64}$/);
});

test("offers a legacy lookalike for review and distinguishes repeats by reference", async () => {
  const firstMessage = "بانک ملت\nبرداشت: 50001 ریال\nحساب 1234\n2026/05/07 10:30\nپیگیری: AA100";
  const first = await intakeSms(firstMessage, "IRT", []);
  assert.ok(first.status === "old");
  const repeat = await intakeSms(firstMessage.replace("AA100", "AA200"), "EUR", [first.tx]);
  assert.ok(repeat.status === "old");
  assert.equal(repeat.review.potentialDuplicate, false);
  const legacy = { ...first.tx, smsFingerprint: undefined, source: "legacy" as const, amount: 5000.1, originalCurrency: "IRT" as const };
  const legacyReview = await intakeSms(firstMessage, "USD", [legacy]);
  assert.ok(legacyReview.status === "old");
  assert.equal(legacyReview.review.potentialDuplicate, true);
  const otherAccount = await intakeSms(firstMessage.replace("1234", "3456"), "IRT", [first.tx]);
  assert.ok(otherAccount.status === "old");
  assert.equal(otherAccount.review.potentialDuplicate, false);
});

test("reads a twelve-hour clock and preserves stated seconds", () => {
  const parsed = read("Debited USD 12.75 on 2026/02/28 at 3:21:17 PM");
  assert.equal(parsed.clock, "15:21");
  assert.equal(new Date(parsed.at ?? 0).getSeconds(), 17);
});

test("blank lines between transaction, date and balance do not split one SMS", () => {
  const entries = parseBankSmsBatch("پرداخت 100 ریال\n\n2026/03/01 10:11\n\nمانده 200 ریال");
  assert.equal(entries.length, 1);
  assert.equal(entries[0].parsed.amount, 100);
  assert.equal(entries[0].parsed.balance, 200);
  assert.equal(entries[0].parsed.dateStated, true);
});

test("reads a single dot thousands group with explicit Iranian units", () => {
  const parsed = read("برداشت ۱.۲۵۰ ریال مانده ۴.۳۰۰");
  assert.equal(parsed.amount, 1250);
  assert.equal(parsed.balance, 4300);
  assert.equal(read("واریز ۱.۲ تومان").amount, 1.2);
});

test("links unique registered accounts and leaves ambiguous same-bank suffixes for review", async () => {
  const raw = "بانک ملی ایران\nموجودی: 1000 ریال\nحساب ****0000\n2026/03/21 12:00";
  const accounts = [
    { id: "personal", name: "Synthetic personal account", bank: "بانک ملی", identifier: "0000", currency: "IRT" as const },
    { id: "expenses", name: "Synthetic spending account", bank: "Bank Melli Iran", identifier: "0001", currency: "IRR" as const },
  ];
  const matched = await intakeSms(raw, "IRT", [], accounts);
  assert.ok(matched.status === "old");
  assert.equal(matched.tx.accountId, "personal");
  const ambiguous = await intakeSms(raw, "IRT", [], [...accounts, { ...accounts[0], id: "ambiguous" }]);
  assert.ok(ambiguous.status === "old");
  assert.equal(ambiguous.tx.accountId, undefined);
});

test("a later SMS updates the same bank balance and a new bank is added", async () => {
  const { computeBankInventories } = await import("./inventory");
  const { summarizeTransactions } = await import("./finance");
  const accounts = ["0010", "0011"].map((identifier) => ({
    id: identifier, name: `Synthetic ${identifier}`, bank: "بانک ملت", identifier, currency: "IRR" as const,
  }));
  const newer = "بانک ملت\nحساب ****0010\nموجودی 300 ریال\n2026/03/21 09:00";
  const older = newer.replace("300", "200").replace("09:00", "08:00");
  const otherSuffix = newer.replace("300", "400").replace("0010", "0011");
  const unknownSuffix = newer.replace("300", "800").replace("09:00", "10:00").replace("حساب ****0010\n", "");
  const otherBank = "بانک ملی\nموجودی 150 ریال\n2026/03/21 11:00";
  const entries = await Promise.all([newer, older, otherSuffix, unknownSuffix, otherBank].map((raw) => intakeSms(raw, "IRT", [], accounts)));
  const transactions = entries.flatMap((entry) => entry.status === "old" ? [entry.tx] : []);
  assert.equal(transactions.length, 5);
  const summary = computeBankInventories(transactions, "IRR", accounts);
  assert.equal(summary.items.length, 2);
  assert.equal(summary.items.find((item) => item.bank.includes("ملت"))?.balance, 800);
  assert.equal(summary.items.find((item) => item.bank.includes("ملی"))?.balance, 150);
  assert.equal(summary.totals.get("IRR"), BigInt(950));
  assert.deepEqual(summarizeTransactions(transactions, "IRR"), []);
});

test("a balance SMS matches the only account of that bank without creating another", async () => {
  const accounts = [
    { id: "mellat", name: "ملت", bank: "بانک ملت", currency: "IRR" as const },
  ];
  const matched = await intakeSms("بانک ملت\nموجودی 900 ریال\n2026/03/21 12:00", "IRT", [], accounts);
  assert.ok(matched.status === "old");
  assert.equal(matched.tx.accountId, "mellat");
  const fresh = await intakeSms("بانک سامان\nموجودی 700 ریال\n2026/03/21 12:00", "IRT", [], accounts);
  assert.ok(fresh.status === "old");
  assert.equal(fresh.tx.accountId, undefined);
  assert.match(fresh.tx.bank, /سامان/);
});

const bluDeposit = `واریز پول
کاربر عزیز،6,543,210 ریال به حساب شما نشست.
موجودی: 24,947,164 ریال
۰:۱۱
۱۴۰۵.۱۰.۰۱
بلو`;

const bluRound = `برداشت رُند
کاربر عزیز، 4,730,000 ریال از حساب شما پرید.
و 20,000 ریال هم رند شد.
موجودی: 18,403,954 ریال
۲۱:۰۷
۱۴۰۵.۰۹.۳۰
بلو`;

const samanPurchase = `بانك سامان
برداشت مبلغ 13,578,160 خريدکالا
از \u202a1000-200-3000001-2
مانده 317,418,253
1405/9/30
23:19:11`;

const samanDeposit = `بانك سامان
واريز مبلغ  2,500,000ريال
به \u202a1000-200-3000001-2
مانده 360,814,413
1405/9/30
14:07`;

test("reads a Blu deposit whose amount is glued to the Persian comma", () => {
  const parsed = read(bluDeposit);
  assert.equal(parsed.kind, "income");
  assert.equal(parsed.type, "deposit");
  assert.equal(parsed.amount, 6_543_210);
  assert.equal(parsed.ambiguousAmount, false);
  assert.equal(parsed.currency, "IRR");
  assert.equal(parsed.balance, 24_947_164);
  assert.equal(parsed.balanceCurrency, "IRR");
  assert.equal(parsed.bankId, "blu");
  assert.equal(parsed.suggestedTitle, "واریز پول");
  assert.equal(parsed.writtenDate, "1405.10.01");
  assert.equal(parsed.clock, "00:11");
  assert.equal(dayKey(new Date(parsed.at ?? 0)), "2026-12-22");
});

test("keeps the Blu round-up separate from the withdrawal that left the account", () => {
  const parsed = read(bluRound);
  assert.equal(parsed.kind, "expense");
  assert.equal(parsed.type, "withdrawal");
  assert.equal(parsed.amount, 4_730_000);
  assert.equal(parsed.ambiguousAmount, false);
  assert.equal(parsed.currency, "IRR");
  assert.equal(parsed.balance, 18_403_954);
  assert.equal(parsed.bankId, "blu");
  assert.equal(parsed.clock, "21:07");
  assert.equal(dayKey(new Date(parsed.at ?? 0)), "2026-12-21");
});

test("reads a Saman purchase that omits the currency word and a deposit with the account line", () => {
  const purchase = read(samanPurchase);
  assert.equal(purchase.kind, "expense");
  assert.equal(purchase.type, "purchase");
  assert.equal(purchase.category, "shopping");
  assert.equal(purchase.amount, 13_578_160);
  assert.equal(purchase.ambiguousAmount, false);
  assert.equal(purchase.currency, null);
  assert.equal(purchase.balance, 317_418_253);
  assert.equal(purchase.balanceCurrency, null);
  assert.equal(purchase.bankId, "saman");
  assert.equal(purchase.account, "0012");
  assert.equal(purchase.accountIdentifier, "100020030000012");
  assert.equal(purchase.clock, "23:19");
  assert.equal(new Date(purchase.at ?? 0).getSeconds(), 11);
  assert.equal(dayKey(new Date(purchase.at ?? 0)), "2026-12-21");

  const deposit = read(samanDeposit);
  assert.equal(deposit.kind, "income");
  assert.equal(deposit.type, "deposit");
  assert.equal(deposit.amount, 2_500_000);
  assert.equal(deposit.currency, "IRR");
  assert.equal(deposit.balance, 360_814_413);
  assert.equal(deposit.balanceCurrency, "IRR");
  assert.equal(deposit.bankId, "saman");
  assert.equal(deposit.account, "0012");
  assert.equal(deposit.clock, "14:07");
  assert.equal(dayKey(new Date(deposit.at ?? 0)), "2026-12-21");
});

test("a pasted Blu and Saman thread keeps each bank with its own notice", () => {
  const batch = parseBankSmsBatch([bluDeposit, bluRound, samanPurchase, samanDeposit].join("\n"));
  assert.deepEqual(batch.map((entry) => entry.parsed.bankId), ["blu", "blu", "saman", "saman"]);
  assert.deepEqual(batch.map((entry) => entry.parsed.amount), [6_543_210, 4_730_000, 13_578_160, 2_500_000]);
  assert.deepEqual(batch.map((entry) => entry.parsed.kind), ["income", "expense", "expense", "income"]);
});

test("a short brand still opens the next notice when that notice does not sign off with it", () => {
  const batch = parseBankSmsBatch(`برداشت 10,000 ریال
مانده 20,000 ریال
1405/10/01
14:07
بلو
برداشت پول
کاربر عزیز، 3,000 ریال از حساب شما پرید.
موجودی: 17,000 ریال
15:01
1405/10/01`);
  assert.equal(batch.length, 2);
  assert.equal(batch[0].parsed.bankId, null);
  assert.equal(batch[0].parsed.amount, 10_000);
  assert.equal(batch[1].parsed.bankId, "blu");
  assert.equal(batch[1].parsed.amount, 3_000);
});

test("a Persian comma still groups thousands when it follows a digit", () => {
  const parsed = read("برداشت 6،543،210 ریال مانده 1،000،000 ریال");
  assert.equal(parsed.amount, 6_543_210);
  assert.equal(parsed.balance, 1_000_000);
  assert.equal(parsed.ambiguousAmount, false);
});
