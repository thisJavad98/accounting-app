mod invoice;
mod money;

use crate::classify::{classify, is_failed, is_success};
use crate::dates::{extract_date, extract_time};
use crate::normalize::{digits_only, normalize_lines};
use crate::types::{
    CurrencyCode, DocumentType, ExtractResponse, Field, OcrLine, ReceiptStatus, TxKind,
};
use invoice::{extract_items, labeled_total};
use money::{currency_in, extract_amounts, pick_amount};

const BANKS: &[(&str, &str)] = &[
    ("ملی", "بانک ملی ایران"),
    ("ملت", "بانک ملت"),
    ("صادرات", "بانک صادرات"),
    ("تجارت", "بانک تجارت"),
    ("سپه", "بانک سپه"),
    ("پارسیان", "بانک پارسیان"),
    ("پاسارگاد", "بانک پاسارگاد"),
    ("سامان", "بانک سامان"),
    ("کشاورزی", "بانک کشاورزی"),
    ("مسکن", "بانک مسکن"),
    ("رفاه", "بانک رفاه"),
    ("رسالت", "بانک رسالت"),
    ("مهر", "بانک مهر"),
    ("شهر", "بانک شهر"),
    ("آینده", "بانک آینده"),
    ("سینا", "بانک سینا"),
    ("دی", "بانک دی"),
    ("ایران زمین", "بانک ایران زمین"),
    ("خاورمیانه", "بانک خاورمیانه"),
    ("گردشگری", "بانک گردشگری"),
    ("کارآفرین", "بانک کارآفرین"),
    ("اقتصاد نوین", "بانک اقتصاد نوین"),
    ("پست بانک", "پست بانک ایران"),
    ("بلو", "بلوبانک"),
];

pub fn extract_from_text(text: &str, ocr_lines: Vec<OcrLine>) -> ExtractResponse {
    let lines = if ocr_lines.is_empty() {
        normalize_lines(text)
    } else {
        ocr_lines.iter().map(|line| crate::normalize::normalize_text(&line.text)).filter(|line| !line.is_empty()).collect()
    };
    let joined = lines.join("\n");
    let mut response = ExtractResponse::empty(ReceiptStatus::Unreadable);
    response.lines = if ocr_lines.is_empty() {
        lines.iter().map(|line| OcrLine { text: line.clone(), confidence: 1.0 }).collect()
    } else {
        ocr_lines
    };
    if lines.is_empty() {
        response.warnings.push("no_text".into());
        return response;
    }

    response.document_type = classify(&joined);
    let failed = is_failed(&joined);
    response.successful = if failed {
        Field::found(false, 0.95, "keyword")
    } else if is_success(&joined) {
        Field::found(true, 0.9, "keyword")
    } else {
        Field::missing()
    };

    let hits = extract_amounts(&lines);
    let (best, ambiguous) = pick_amount(&hits);
    if let Some(hit) = best {
        response.amount = Field::found(hit.value, if hit.labeled { 0.92 } else { 0.7 }, if hit.labeled { "label" } else { "number" });
        if let Some(currency) = hit.currency.or_else(|| currency_in(&joined)) {
            response.currency = Field::found(currency, 0.9, "label");
        }
        if ambiguous {
            response.warnings.push("ambiguous_amount".into());
            response.amount.confidence = 0.45;
        }
    }

    if response.document_type == DocumentType::Invoice {
        response.items = extract_items(&lines);
        response.subtotal = labeled_total(&lines, &["جمع جزء", "جمع اقلام", "subtotal"]);
        response.tax = labeled_total(&lines, &["مالیات", "ارزش افزوده", "tax"]);
        let total = labeled_total(&lines, &["جمع کل", "مبلغ کل", "قابل پرداخت", "total"]);
        if total.value.is_some() {
            response.amount = total;
        }
        if let (Some(amount), false) = (response.amount.value, response.items.is_empty()) {
            let sum: f64 = response.items.iter().map(|item| item.amount).sum();
            if (sum - amount).abs() > 1.0 && response.tax.value.is_none() {
                response.warnings.push("item_sum_mismatch".into());
            }
        }
    }

    if let Some(date) = extract_date(&joined) {
        response.date = Field::found(date.iso, 0.88, "calendar");
    }
    if let Some(time) = extract_time(&joined) {
        response.time = Field::found(time, 0.84, "clock");
    }

    response.kind = detect_kind(&joined);
    response.bank = detect_bank(&joined);
    response.merchant = detect_merchant(&lines, response.document_type);
    response.card_suffix = detect_card_suffix(&joined);
    response.tracking = detect_tracking(&lines);
    if response.tracking.value.is_none() && response.document_type == DocumentType::Bank {
        response.tracking = fallback_tracking(&lines);
    }

    if failed {
        response.status = ReceiptStatus::Rejected;
        response.warnings.push("failed_receipt".into());
        return response;
    }
    if response.amount.value.is_none() {
        response.status = ReceiptStatus::Unreadable;
        response.warnings.push("missing_amount".into());
        return response;
    }
    if response.currency.value.is_none() {
        response.warnings.push("missing_currency".into());
    }
    if response.date.value.is_none() {
        response.warnings.push("missing_date".into());
    }
    response.status = ReceiptStatus::Ok;
    response
}

fn detect_kind(text: &str) -> Field<TxKind> {
    if ["واریز", "دریافت", "deposit", "credited"].iter().any(|word| text.contains(word))
        && !["برداشت", "خرید", "پرداخت"].iter().any(|word| text.contains(word))
    {
        Field::found(TxKind::Income, 0.8, "keyword")
    } else if ["انتقال بین حساب", "internal transfer"].iter().any(|word| text.contains(word)) {
        Field::found(TxKind::Transfer, 0.75, "keyword")
    } else {
        Field::found(TxKind::Expense, 0.72, "default")
    }
}

fn detect_bank(text: &str) -> Field<String> {
    for (alias, name) in BANKS {
        if text.contains(alias) {
            return Field::found((*name).to_string(), 0.8, "alias");
        }
    }
    Field::missing()
}

fn detect_merchant(lines: &[String], document_type: DocumentType) -> Field<String> {
    for line in lines {
        for label in ["پذیرنده", "فروشگاه", "پذیرنده:", "merchant", "فروشنده"] {
            if let Some(rest) = line.split(label).nth(1) {
                let value = rest.trim_matches(|ch: char| ch == ':' || ch.is_whitespace()).to_string();
                if value.chars().count() >= 2 {
                    return Field::found(value, 0.8, "label");
                }
            }
        }
    }
    if document_type == DocumentType::Invoice || document_type == DocumentType::Pos {
        if let Some(first) = lines.first() {
            if first.chars().count() >= 3 && !first.chars().any(|ch| ch.is_ascii_digit()) {
                return Field::found(first.clone(), 0.55, "header");
            }
        }
    }
    Field::missing()
}

fn longest_digit_run(line: &str) -> String {
    let mut best = String::new();
    let mut current = String::new();
    for ch in crate::normalize::to_latin_digits(line).chars() {
        if ch.is_ascii_digit() {
            current.push(ch);
        } else if current.len() > best.len() {
            best = std::mem::take(&mut current);
        } else {
            current.clear();
        }
    }
    if current.len() > best.len() { current } else { best }
}

fn detect_card_suffix(text: &str) -> Field<String> {
    let digits = digits_only(text);
    let rtl = text.chars().any(|ch| ('\u{0600}'..='\u{06FF}').contains(&ch) && !('۰'..='۹').contains(&ch));
    for line in text.lines() {
        if !line.contains('*') {
            continue;
        }
        let groups: Vec<String> = line
            .split(|ch: char| !ch.is_ascii_digit() && !('۰'..='۹').contains(&ch) && !('٠'..='٩').contains(&ch))
            .map(digits_only)
            .filter(|group| group.len() == 4)
            .collect();
        if groups.len() >= 2 {
            // A Persian receipt draws the masked suffix on the left, so the first
            // visual group is the suffix when the line itself has no Persian label.
            let suffix = if rtl && !line.chars().any(|ch| ('\u{0600}'..='\u{06FF}').contains(&ch)) {
                groups[0].clone()
            } else {
                groups[groups.len() - 1].clone()
            };
            return Field::found(suffix, 0.8, "mask");
        }
        let window = digits_only(line.split('*').nth(1).unwrap_or(""));
        if window.len() >= 4 && line.chars().any(|ch| ('\u{0600}'..='\u{06FF}').contains(&ch)) {
            return Field::found(window[window.len() - 4..].to_string(), 0.8, "mask");
        }
    }
    for token in text.split_whitespace() {
        let value = digits_only(token);
        if value.len() == 16 {
            return Field::found(value[12..].to_string(), 0.7, "pan");
        }
    }
    let _ = digits;
    Field::missing()
}

fn detect_tracking(lines: &[String]) -> Field<String> {
    for line in lines {
        for label in ["پیگیری", "پیگیر", "پیکیری", "پیکیر", "پیگيري", "مرجع", "ارجاع", "reference", "trace", "rrn"] {
            if line.contains(label) {
                let digits = longest_digit_run(line);
                if digits.len() >= 6 {
                    return Field::found(digits.chars().take(18).collect(), 0.82, "label");
                }
            }
        }
    }
    Field::missing()
}

fn fallback_tracking(lines: &[String]) -> Field<String> {
    for line in lines {
        if line.contains('*') || line.contains('/') || line.contains(":") && line.chars().any(|ch| ch.is_ascii_digit()) && line.split(':').count() > 1 && line.split(':').nth(1).is_some_and(|rest| rest.chars().next().is_some_and(|ch| ch.is_ascii_digit())) {
            continue;
        }
        if ["مبلغ", "تاریخ", "ساعت", "کارت", "مانده", "موجودی"].iter().any(|word| line.contains(word)) {
            continue;
        }
        let digits = longest_digit_run(line);
        if (6..=18).contains(&digits.len()) {
            return Field::found(digits, 0.7, "digits");
        }
    }
    Field::missing()
}

pub fn apply_currency_fallback(response: &mut ExtractResponse, fallback: Option<CurrencyCode>) {
    if response.currency.value.is_none() {
        if let Some(currency) = fallback {
            response.currency = Field::found(currency, 0.3, "fallback");
        }
    }
}
