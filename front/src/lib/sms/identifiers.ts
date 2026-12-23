const IDENTIFIER = /(?:پرداخت از کارت|(?:شماره[ \t]+)?(?:حساب|کارت|سپرده)|\b(?:account|acct|card|deposit account)\b|a\/c)[ \t]*(?:شماره|منتهی به|پایان|ending in|no\.?|number)?[ \t]*[:：#]?[ \t]*(?:[x*•·-]+[ \t]*)?(?:\d{4}(?:[ .-]+[\dx*•·]{4}){2,5}|[\dx*•·]{0,28}\d(?:[\dx*•·.-]{2,28})\d)(?![\d,٬،٫])/giu;
// Saman prints the deposit account on its own line: «از 1000-200-3000001-2».
const NUMBERED_ACCOUNT = /(?:^|\n)[ \t]*(?:از|به)[ \t]+(\d{4}-\d{3}-\d{7}-\d)(?![\d-])/g;
const REFERENCE = /((?:(?:شماره|کد)[ \t]+)?(?:پیگیری|رهگیری|مرجع|پایانه|ارجاع|شناسه[ \t]+(?:تراکنش|پرداخت|واریز|ملی)|\b(?:terminal|tracking|reference|ref|rrn|trace)\b))[ \t]*(?:number|no\.?|id|code)?[ \t]*[:：#-]?[ \t]*((?=[\p{L}\d-]{0,63}\d)[\p{L}\d-]{1,64})(?![\p{L}\d])/giu;
const IBAN = /(?:شبا[ \t]*[:：#]?[ \t]*)?\bIR\d{2}(?:[ \t-]?\d{4}){5}[ \t-]?\d{2}\b/giu;

export function extractIdentifiers(text: string) {
  const accountIds = new Set<string>();
  const cardIds = new Set<string>();
  let reference: string | null = null;
  let tracking: string | null = null;

  const rest = text.replace(IBAN, (match) => {
    accountIds.add(match.replace(/[^\d]/g, ""));
    return " ";
  }).replace(IDENTIFIER, (match) => {
    const identifier = match.replace(/^[^\d*x•·]+/iu, "").replace(/[\s.-]/g, "").toLowerCase();
    (/کارت|\bcard\b/i.test(match) ? cardIds : accountIds).add(identifier);
    return " ";
  }).replace(NUMBERED_ACCOUNT, (_match, value: string) => {
    accountIds.add(value.replace(/-/g, ""));
    return " ";
  }).replace(REFERENCE, (match, label: string, value: string) => {
    if (/پیگیری|رهگیری|tracking|trace/i.test(label)) tracking = tracking !== null && tracking !== value ? "" : value;
    else if (!/پایانه|terminal|ملی/i.test(label)) reference = reference !== null && reference !== value ? "" : value;
    return " ";
  });

  const accountIdentifier = accountIds.size === 1 ? [...accountIds][0] : null;
  const cardIdentifier = cardIds.size === 1 ? [...cardIds][0] : null;
  const accountAmbiguous = accountIds.size > 1 || cardIds.size > 1;
  const digits = (accountIdentifier ?? cardIdentifier ?? "").replace(/\D/g, "");
  return { rest, accountIdentifier, cardIdentifier, accountAmbiguous, account: !accountAmbiguous && digits.length >= 4 ? digits.slice(-4) : "", reference: reference || null, tracking: tracking || null };
}
