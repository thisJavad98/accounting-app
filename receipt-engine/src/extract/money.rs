use regex::Regex;
use std::sync::OnceLock;

use crate::types::CurrencyCode;

#[derive(Debug, Clone)]
pub struct AmountHit {
    pub value: f64,
    pub currency: Option<CurrencyCode>,
    pub score: i32,
    pub labeled: bool,
}

pub fn extract_amounts(lines: &[String]) -> Vec<AmountHit> {
    let mut hits = Vec::new();
    for (index, line) in lines.iter().enumerate() {
        let prev = index.checked_sub(1).and_then(|i| lines.get(i)).map(String::as_str).unwrap_or("");
        hits.extend(amounts_in_line(line, prev));
    }
    hits.sort_by(|a, b| b.score.cmp(&a.score).then(b.value.partial_cmp(&a.value).unwrap_or(std::cmp::Ordering::Equal)));
    hits
}

pub fn currency_in(text: &str) -> Option<CurrencyCode> {
    let lower = text.to_lowercase();
    if text.contains("تومان") || lower.contains("irt") || lower.contains("toman") {
        Some(CurrencyCode::Irt)
    } else if text.contains("ریال") || lower.contains("irr") || lower.contains("rial") {
        Some(CurrencyCode::Irr)
    } else if lower.contains("usd") || text.contains('$') || text.contains("دلار") {
        Some(CurrencyCode::Usd)
    } else if lower.contains("eur") || text.contains('€') || text.contains("یورو") {
        Some(CurrencyCode::Eur)
    } else {
        None
    }
}

fn amounts_in_line(line: &str, prev: &str) -> Vec<AmountHit> {
    static NUMBER: OnceLock<Regex> = OnceLock::new();
    let re = NUMBER.get_or_init(|| {
        Regex::new(r"(?:^|[^\d,٬،.])(\d{1,3}(?:[.,٬،]\d{3})+|\d+)(?:[.٫](\d{1,2}))?(?:[^\d,٬،.]|$)").unwrap()
    });
    let context = format!("{prev} {line}");
    let currency = currency_in(&context);
    let labeled = is_amount_label(&context);
    let balance = is_balance_label(&context);
    let identifier = is_identifier_label(&context);
    let mut hits = Vec::new();
    if is_date_or_time_line(line) && !is_amount_label(line) {
        return hits;
    }
    for caps in re.captures_iter(line) {
        let raw = caps.get(1).unwrap().as_str();
        let digits: String = raw.chars().filter(|ch| ch.is_ascii_digit()).collect();
        if digits.len() >= 12 || identifier {
            continue;
        }
        if looks_like_card_or_tracking(line, raw) {
            continue;
        }
        let mut value: f64 = digits.parse().unwrap_or(0.0);
        if let Some(frac) = caps.get(2) {
            if frac.as_str().len() <= 2 && !raw.contains(',') && !raw.contains('٬') {
                let scale = 10f64.powi(frac.as_str().len() as i32);
                value += frac.as_str().parse::<f64>().unwrap_or(0.0) / scale;
            }
        }
        if value <= 0.0 {
            continue;
        }
        let mut score = 0;
        if labeled { score += 8; }
        if currency.is_some() { score += 4; }
        if balance { score -= 10; }
        if digits.len() >= 4 { score += 1; }
        hits.push(AmountHit { value, currency, score, labeled });
    }
    hits
}

fn is_amount_label(text: &str) -> bool {
    ["مبلغ", "مبلغل", "مبلع", "مبل ری", "قابل پرداخت", "جمع کل", "مبلغ کل", "پرداختی", "amount", "total", "paid"]
        .iter()
        .any(|word| text.contains(word))
}

fn is_balance_label(text: &str) -> bool {
    ["مانده", "موجودی", "balance"].iter().any(|word| text.contains(word))
}

fn is_identifier_label(text: &str) -> bool {
    ["کارت", "حساب", "شبا", "پیگیری", "پیگیر", "پیکیری", "پیکیر", "مرجع", "پایانه", "پینه", "card", "iban", "ref", "trace"]
        .iter()
        .any(|word| text.contains(word))
        && !is_amount_label(text)
}

fn is_date_or_time_line(line: &str) -> bool {
    ["تاریخ", "تاریچ", "تارخ", "ساعت", "date", "time"].iter().any(|word| line.contains(word))
        || line.contains('/') && line.chars().filter(|ch| ch.is_ascii_digit()).count() >= 4
}

fn looks_like_card_or_tracking(line: &str, raw: &str) -> bool {
    let digits: String = raw.chars().filter(|ch| ch.is_ascii_digit()).collect();
    digits.len() >= 12 || (line.contains('*') && digits.len() >= 4 && !is_amount_label(line))
}

pub fn pick_amount(hits: &[AmountHit]) -> (Option<AmountHit>, bool) {
    let usable: Vec<_> = hits.iter().filter(|hit| hit.score >= 0).cloned().collect();
    let Some(best) = usable.first().cloned() else { return (None, false); };
    let ambiguous = usable.get(1).is_some_and(|next| {
        next.score >= best.score - 1
            && (next.value - best.value).abs() > 0.009
            && next.value * 10.0 >= best.value
    });
    (Some(best), ambiguous)
}
