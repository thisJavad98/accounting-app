/** Light on-device screen used by the iPhone Shortcut before it copies a bank SMS. */
export const SHORTCUT_EXCLUSION =
  "(?i)رمز[\\s‌]*(?:پویا|یک[\\s‌]*بار[\\s‌]*مصرف|دوم|خرید)|کد[\\s‌]*(?:ت[اأ]یید|ورود|فعال[\\s‌]*سازی|احراز)|ناموفق|ت[اأ]یید نشد|انجام نشد|قرعه[\\s‌]*کشی|جشنواره|تخفیف|سررسید|یادآوری|\\b(?:otp|verification code|security code|failed|declined|unsuccessful|promotion|special offer|scheduled|pending)\\b";

export const SHORTCUT_FINANCIAL =
  "(?i)برداشت|و[اآ]ر[یي]ز|خرید|پرداخت|دریافت|مانده|موجود[یي]|قابل برداشت|انتقال|کارت[\\s‌]*به[\\s‌]*کارت|کارمزد|استرداد|برگشت وجه|قسط|تسهیلات|کسر|پرید|کم شد|نشست|اضافه شد|سود|حقوق|مبلغ|تراکنش|\\b(?:withdrawal|debit(?:ed)?|credit(?:ed)?|deposit|purchase|payment|balance|transfer|refund|salary|fee)\\b";

export const SHORTCUT_MONEY =
  "(?i)[0-9۰-۹٠-٩](?:[0-9۰-۹٠-٩.,،٬٫ ]{0,26}[0-9۰-۹٠-٩])?[+−-]?[ \\t]*(?:ر[یي]ال|تومان|IRR\\b|IRT\\b|rials?\\b|tomans?\\b)|(?:مبلغ|برداشت|و[اآ]ر[یي]ز|مانده|موجود[یي]|amount|withdrawal|deposit|balance)[ \\t]*[:：]?[ \\t]*[+−-]?[0-9۰-۹٠-٩](?:[.,،٬٫ ]?[0-9۰-۹٠-٩]){2,12}(?![0-9۰-۹٠-٩])";

function shortcutPattern(source: string): RegExp {
  // Shortcuts uses ICU patterns with a leading (?i). JavaScript needs the i flag instead.
  return new RegExp(source.replace(/^\(\?i\)/, ""), "i");
}

export function shortcutAcceptsSms(raw: string): boolean {
  const text = raw.trim();
  if (!text) return false;
  if (shortcutPattern(SHORTCUT_EXCLUSION).test(text)) return false;
  if (!shortcutPattern(SHORTCUT_FINANCIAL).test(text)) return false;
  return shortcutPattern(SHORTCUT_MONEY).test(text);
}
