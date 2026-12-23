import { MAX_SMS_LENGTH, normalizeSms } from "./normalize";

/** Prepare a conservative structural example. Free text can still contain private details. */
export function redactSmsExample(raw: string) {
  return normalizeSms(raw.slice(0, MAX_SMS_LENGTH))
    .replace(/https?:\/\/[^\s]+|[\w.%+-]+@[\w.-]+\.[a-z]{2,}/giu, "[…]")
    .replace(/\bIR[\d -]{8,}/giu, "IR[…]")
    .replace(/(?:شماره|کد)?\s*(پیگیری|رهگیری|مرجع|پایانه|شناسه(?:\s+(?:تراکنش|پرداخت|ملی))?|tracking|reference|ref|rrn|terminal)\s*[:#-]?\s*[a-z\d-]+/giu, "$1 […]")
    .replace(/(?:نام(?: دارنده| مشتری)?|پذیرنده|فروشگاه|بابت|merchant|holder|name)\s*[:：]\s*[^\n]*/giu, "[…]")
    .replace(/(?:^|\n)(?:جناب|خانم|آقای|مشتری|dear)\s+[^\n]*/giu, "\n[…]")
    .replace(/[^\n:،,.]{2,50}\s+عزیز/gu, "[…]")
    .replace(/\d/g, "0").trim();
}
