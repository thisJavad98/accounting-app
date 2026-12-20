import { iranianBanks } from "../../../src/lib/sms/banks";
import type { ParsedSms, SmsAnalysis } from "../../../src/lib/sms-parser";

export const SMS_FIXTURE_VERSION = 1;

type Expected = Partial<ParsedSms>;
export type SmsFixture = {
  id: string;
  evidence: "synthetic" | "documented-layout";
  source?: string;
  bankId?: string;
  sms: string;
  sender?: string;
  expected?: Expected;
  rejected?: Extract<SmsAnalysis, { status: "rejected" }>["reason"];
  unsupported?: true;
};

/** All values are invented. The generated examples test the generic parser, not issuer formats. */
const registryFixtures: SmsFixture[] = iranianBanks.flatMap((bank): SmsFixture[] => [
  {
    id: `${bank.id}/withdrawal-fa`, bankId: bank.id, evidence: "synthetic",
    sms: `*${bank.fa}*\r\nبرداشت: ۲٬۶۰۰٬۰۰۱ ریال\nحساب: ****۰۰۰۰\n۱۴۰۵/۰۱/۰۱ ۱۰:۳۰\nمانده: ۳۰٬۰۰۰٬۰۰۰ ریال`,
    expected: { bankId: bank.id, type: "withdrawal", kind: "expense", transactionAmount: 2_600_001, currency: "IRR",
      amountMinor: 2_600_001, amountToman: 260_000.1, balance: 30_000_000, account: "0000", dateStated: true, clock: "10:30" },
  },
  {
    id: `${bank.id}/deposit-en`, bankId: bank.id, evidence: "synthetic",
    sms: `${bank.en.toUpperCase()}\nCredited: 700 IRT\nAccount: ****0010\n2026-03-21 7:50 AM`,
    expected: { bankId: bank.id, type: "deposit", kind: "income", transactionAmount: 700, currency: "IRT",
      amountMinor: 7_000, balance: null, account: "0010", writtenDate: "2026-03-21", clock: "07:50" },
  },
  {
    id: `${bank.id}/purchase-arabic-digits`, bankId: bank.id, evidence: "synthetic",
    sms: `${bank.fa}\nخرید از فروشگاه آزمایشی: ١،٢٥٠ تومان\nشماره کارت: 0000-0000-0000-0001`,
    expected: { bankId: bank.id, type: "purchase", kind: "expense", transactionAmount: 1250,
      currency: "IRT", amountMinor: 12_500, merchant: "فروشگاه آزمایشی", cardIdentifier: "0000000000000001", account: "0001", at: null },
  },
  {
    id: `${bank.id}/balance`, bankId: bank.id, evidence: "synthetic",
    sms: `${bank.fa}\nموجودی قابل برداشت: -۱٬۲۳۰ ریال\nسپرده: ****۰۰۰۲`,
    expected: { bankId: bank.id, type: "balance", balanceOnly: true, kind: null, transactionAmount: null,
      availableBalance: -1230, availableBalanceCurrency: "IRR", balance: -1230, account: "0002", at: null },
  },
]);

const documentedLayouts: SmsFixture[] = [
  {
    id: "mellat/compact-clock", bankId: "mellat", evidence: "documented-layout",
    source: "https://github.com/amir2139/HomiBank",
    sms: "بانک ملت\nبرداشت: 20,000 ریال\nمانده: 60,000 ریال\n0101-11:06",
    expected: { bankId: "mellat", template: "mellat-compact-clock", type: "withdrawal", kind: "expense", transactionAmount: 20_000,
      currency: "IRR", balance: 60_000, writtenDate: "01/01", clock: "11:06", at: null, dateStated: false },
  },
  {
    id: "tejarat/labelled-deposit", bankId: "tejarat", evidence: "documented-layout",
    source: "https://github.com/KooroshAfshoon/Jiring",
    sms: "*بانک تجارت*\nحساب: 0000000000003\nواریز: 500,000 ریال\nاز طریق: شتاب\nمانده: 800,000 ریال\n1405/06/21\n12:52",
    expected: { bankId: "tejarat", template: "tejarat-labelled", type: "deposit", kind: "income", transactionAmount: 500_000,
      currency: "IRR", balance: 800_000, accountIdentifier: "0000000000003", writtenDate: "1405/06/21", clock: "12:52" },
  },
];

const edgeCases: SmsFixture[] = [
  { id: "otp", evidence: "synthetic", sms: "رمز پویا 100001 مبلغ ۲۵۰٬۰۰۰ ریال", rejected: "otp" },
  { id: "promotion", evidence: "synthetic", sms: "بانک ملت\nجشنواره خرید ۲۵۰٬۰۰۰ ریال", rejected: "promotion" },
  { id: "declined", evidence: "synthetic", sms: "بانک ملی\nخرید ناموفق: ۱۰۰٬۰۰۰ ریال\nمانده ۹۰٬۰۰۰ ریال", rejected: "failed" },
  { id: "declined-en", evidence: "synthetic", sms: "Withdrawal declined 12 USD balance 60 USD", rejected: "failed" },
  { id: "installment-reminder", evidence: "synthetic", sms: "یادآوری پرداخت قسط مبلغ ۷۰۰٬۰۰۰ ریال", rejected: "informational" },
  { id: "card-block", evidence: "synthetic", sms: "کارت ****0000 مسدود شد", rejected: "informational" },
  { id: "scheduled", evidence: "synthetic", sms: "Scheduled payment 50 EUR on 2026-06-03", rejected: "informational" },
  { id: "refund", evidence: "synthetic", sms: "استرداد 25 تومان", expected: { type: "refund", kind: "income", transactionAmount: 25, currency: "IRT" } },
  { id: "reversal", evidence: "synthetic", sms: "برگشت وجه به حساب واریز شد: 500 ریال", expected: { type: "reversal", kind: "income", transactionAmount: 500 } },
  { id: "fee", evidence: "synthetic", sms: "کارمزد: 500 ریال", expected: { type: "fee", kind: "expense", transactionAmount: 500 } },
  { id: "salary", evidence: "synthetic", sms: "واریز حقوق: 2,000,000 تومان", expected: { type: "salary", kind: "income", category: "salary" } },
  { id: "installment-payment", evidence: "synthetic", sms: "پرداخت قسط: 2,500 تومان", expected: { type: "installment", kind: "expense" } },
  { id: "loan", evidence: "synthetic", sms: "واریز تسهیلات: 1,000,000 ریال", expected: { type: "loan", kind: "income" } },
  { id: "atm", evidence: "synthetic", sms: "برداشت از خودپرداز: 30,000 ریال", expected: { type: "atm", kind: "expense" } },
  { id: "incoming-transfer", evidence: "synthetic", sms: "انتقال ورودی مبلغ 50,000 ریال", expected: { type: "incoming-transfer", kind: "income" } },
  { id: "outgoing-transfer", evidence: "synthetic", sms: "انتقال خروجی مبلغ 40,000 ریال", expected: { type: "outgoing-transfer", kind: "expense" } },
  { id: "internal-transfer", evidence: "synthetic", sms: "انتقال بین حساب‌های خود 200,000 ریال", expected: { type: "internal-transfer", kind: "transfer" } },
  { id: "card-transfer", evidence: "synthetic", sms: "کارت‌به‌کارت: -10,000 ریال", expected: { type: "card-transfer", kind: "expense", transactionAmount: 10_000 } },
  { id: "ambiguous-card-transfer", evidence: "synthetic", sms: "کارت‌به‌کارت: 10,000 ریال", expected: { type: "card-transfer", kind: null, confidence: "partial" } },
  { id: "ledger-and-available", evidence: "synthetic", sms: "برداشت: 100 ریال\nمانده: 700 ریال\nموجودی قابل برداشت: 500 ریال",
    expected: { transactionAmount: 100, balance: 700, availableBalance: 500 } },
  { id: "conflicting-balances", evidence: "synthetic", sms: "برداشت: 100 ریال\nمانده: 700 ریال\nمانده: 500 ریال",
    expected: { transactionAmount: 100, balance: null, ambiguousBalance: true, confidence: "partial" } },
  { id: "references", evidence: "synthetic", sms: "برداشت: 100 ریال\nمرجع: AA00000\nرهگیری: ZX0000\nحساب: 0000.0012.34\nکارت: ****0099",
    expected: { reference: "AA00000", tracking: "ZX0000", transactionAmount: 100, account: "1234", cardIdentifier: "****0099", dateStated: false } },
  { id: "unknown", evidence: "synthetic", sms: "خرید ۵۰۰ ریال", expected: { bankId: null, bank: "", transactionAmount: 500, currency: "IRR", at: null } },
  { id: "short-credit", evidence: "synthetic", sms: "بانک سامان: واریز 500 IRR", expected: { bankId: "saman", transactionAmount: 500 } },
  { id: "conflicting-issuers", evidence: "synthetic", sms: "بانک ملت\nبرداشت 500 ریال\nبانک سامان", expected: { bankId: null, bankEvidence: "conflict" } },
  { id: "sender", bankId: "saman", evidence: "synthetic", sms: "برداشت 500 ریال", sender: "+989999920000", expected: { bankId: "saman", bankEvidence: "sender" } },
  { id: "melli-documented-sender", bankId: "melli", evidence: "synthetic", sms: "واریز 500 ریال", sender: "30009417", expected: { bankId: "melli", bankEvidence: "sender" } },
  { id: "conflicting-dates", evidence: "synthetic", sms: "برداشت 500 ریال\n10:30\nتاریخ 2026/03/21\nتاریخ 2026/03/22",
    expected: { transactionAmount: 500, dateStated: false, at: null, clock: "10:30" } },
  { id: "unknown-sender", evidence: "synthetic", sms: "برداشت 500 ریال", sender: "000000", expected: { bankId: null, bankEvidence: null } },
  { id: "missing-currency", evidence: "synthetic", sms: "برداشت: 500", expected: { transactionAmount: 500, currency: null, at: null } },
  { id: "ambiguous-amount", evidence: "synthetic", sms: "مبلغ: 100 ریال مبلغ: 200 ریال", expected: { transactionAmount: null, ambiguousAmount: true, confidence: "partial" } },
  { id: "invalid-fraction", evidence: "synthetic", sms: "برداشت 1.00000000000000001 ریال", expected: { transactionAmount: null, amountMinor: null, ambiguousAmount: true } },
  { id: "malformed-number", evidence: "synthetic", sms: "برداشت ١،٢٣ ریال", unsupported: true },
  { id: "malformed-date", evidence: "synthetic", sms: "برداشت 500 ریال 2026/02/30 28:61", expected: { at: null, clock: null, dateStated: false } },
  { id: "card-reference-only", evidence: "synthetic", sms: "خرید با کارت 0000-0000-0000-0001 شماره مرجع: AA12340000", unsupported: true },
  { id: "bank-only", evidence: "synthetic", sms: "بانک ملی ایران", unsupported: true },
  { id: "personal-message", evidence: "synthetic", sms: "قرار هفتهٔ بعد ساعت 12:00 است", unsupported: true },
];

export const smsFixtures = [...registryFixtures, ...documentedLayouts, ...edgeCases];
