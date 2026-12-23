import { currencyFractionDigits } from "../finance";
import type { Currency } from "../types";
import { AMOUNT_WORDS, BALANCE_WORDS, EXPENSE_WORDS, GENERIC_TRANSACTION, has, INCOME_WORDS, INTERNAL_TRANSFER } from "./classify";

// The lookarounds stop the hyphens of a card number (6104-3378-…) from being taken for minus signs.
// Dots group thousands only from two groups up (1.250.000), where they cannot be a decimal point.
// A Persian comma is punctuation in «عزیز،6,543,210» and a thousands separator only after a digit.
const NUMBER = /(?<![\d,.])(?<![\d][٬،])([+-][ \t]*)?(\d{1,3}(?:\.\d{3}){2,}|\d{1,3}(?:[,٬، ]\d{3})+|\d+)([.٫]\d+)?([+-]?)(?![\d,٬،٫])/g;
const CURRENCY_AFTER = /^\s*(ریال|تومان|rials?\b|irr\b|tomans?\b|irt\b|usd\b|eur\b|\$|€)/i;
const CURRENCY_BEFORE = /(ریال|تومان|\brials?|\birr|\btomans?|\birt|\busd|\beur|\$|€)\s*$/i;
const AVAILABLE_WORDS = /قابل برداشت|(?:مانده|موجودی)\s+در دسترس|\b(?:available|avail|avl)\b/i;
const ACCOUNT_BEFORE = /(حساب|کارت|account|acct|card|a\/c)\s*(شماره|no\.?|number)?\s*[:：#]?\s*$/i;
type Found = {
  value: number;
  fractionDigits: number;
  dotGroupedValue?: number;
  sign: "+" | "-" | "";
  index: number;
  end: number;
};

export function numbersIn(line: string): Found[] {
  const found: Found[] = [];
  for (const match of line.matchAll(NUMBER)) {
    const digits = match[2].replace(/[,٬،.\s]/g, "");
    if (digits.length > 13) continue;
    const tailSign = line.slice(match.index + match[0].length).match(/^[ \t]+([+-])(?=[ \t]*(?:$|[^\d \t]))/)?.[1];
    const sign = (match[1]?.trim() || match[4] || tailSign || "") as Found["sign"];
    found.push({
      fractionDigits: match[3]?.slice(1).replace(/0+$/, "").length ?? 0,
      value: Number(digits + (match[3]?.replace("٫", ".") ?? "")),
      dotGroupedValue: /^\d{1,3}$/.test(match[2]) && /^\.\d{3}$/.test(match[3] ?? "")
        ? Number(digits + match[3]?.slice(1))
        : undefined,
      sign,
      index: match.index,
      end: match.index + match[0].length,
    });
  }
  return found;
}

function currencyFor(value: string | undefined): Currency | null {
  if (!value) return null;
  if (/^(?:ریال|rials?|irr)$/i.test(value)) return "IRR";
  if (/^(?:تومان|tomans?|irt)$/i.test(value)) return "IRT";
  return /^(?:eur|€)$/i.test(value) ? "EUR" : "USD";
}

type MonetaryCandidate = Pick<Found, "value" | "dotGroupedValue" | "fractionDigits"> & { currency: Currency | null };
type AmountCandidate = MonetaryCandidate & { sign: Found["sign"]; score: number };

export function extractAmounts(lines: string[], allowUnevidenced: boolean) {
  const candidates: AmountCandidate[] = [];
  const balances: MonetaryCandidate[] = [];
  const availableBalances: MonetaryCandidate[] = [];
  let carryBalance: "ledger" | "available" | null = null;
  let carryAmount = false;
  const directions = [...EXPENSE_WORDS, ...INCOME_WORDS];

  for (const line of lines) {
    const numbers = numbersIn(line);
    if (!numbers.length) {
      if (has(line, BALANCE_WORDS)) {
        carryBalance = AVAILABLE_WORDS.test(line) ? "available" : "ledger";
        carryAmount = false;
      } else if (has(line, [...directions, ...AMOUNT_WORDS])) {
        carryBalance = null;
        carryAmount = true;
      }
      continue;
    }

    let reportingBalance = carryBalance;
    let amountLabel = carryAmount;
    carryBalance = null;
    carryAmount = false;
    let cursor = 0;

    for (const number of numbers) {
      const label = line.slice(cursor, number.index);
      const suffix = line.slice(number.end);
      cursor = number.end;
      const explicitAmount = has(label, AMOUNT_WORDS);
      const direction = has(label, directions) || INTERNAL_TRANSFER.test(label) || /کارت\s*به\s*کارت|\btransfer\b/i.test(label);
      if (ACCOUNT_BEFORE.test(label) && !direction && !explicitAmount) continue;
      const balanceLabel = has(label, BALANCE_WORDS);
      if (balanceLabel) reportingBalance = AVAILABLE_WORDS.test(label) ? "available" : "ledger";
      else if (explicitAmount || direction) reportingBalance = null;
      const currency = currencyFor(suffix.match(CURRENCY_AFTER)?.[1] ?? label.match(CURRENCY_BEFORE)?.[1]);

      if (reportingBalance || (numbers.length === 1 && has(suffix, BALANCE_WORDS) && !direction && !explicitAmount)) {
        const sign = number.sign === "-" ? -1 : 1;
        const candidates = reportingBalance === "available" || (!reportingBalance && AVAILABLE_WORDS.test(suffix))
          ? availableBalances : balances;
        if (!balanceLabel && !direction && !explicitAmount && !reportingBalance && !currency) continue;
        candidates.push({
          fractionDigits: number.fractionDigits,
          value: sign * number.value,
          dotGroupedValue: number.dotGroupedValue === undefined ? undefined : sign * number.dotGroupedValue,
          currency,
        });
        reportingBalance = null;
        continue;
      }

      if (number.value <= 0) continue;
      const score = (explicitAmount || amountLabel ? 8 : 0) + (direction ? 4 : 0) +
        (currency ? 4 : 0) + (number.sign ? 3 : 0);
      amountLabel = false;
      if (score || (allowUnevidenced && GENERIC_TRANSACTION.test(label))) {
        candidates.push({ value: number.value, fractionDigits: number.fractionDigits, dotGroupedValue: number.dotGroupedValue, sign: number.sign, currency, score });
      }
    }
    if (has(line.slice(cursor), BALANCE_WORDS)) carryBalance = AVAILABLE_WORDS.test(line) ? "available" : "ledger";
  }

  candidates.sort((a, b) => b.score - a.score);
  return {
    amount: candidates[0],
    balance: balances.length === 1 ? balances[0] : null,
    availableBalance: availableBalances.length === 1 ? availableBalances[0] : null,
    ambiguousBalance: balances.length > 1 || availableBalances.length > 1,
    ambiguousAmount: Boolean(candidates[1] && candidates[1].score >= candidates[0].score - 1),
  };
}

export function monetaryValue(candidate: MonetaryCandidate, currency: Currency | null): number | null {
  if ((currency === "IRR" || currency === "IRT") && candidate.dotGroupedValue !== undefined) {
    return candidate.dotGroupedValue;
  }
  if (currency && candidate.fractionDigits > currencyFractionDigits(currency)) return null;
  return candidate.value;
}
