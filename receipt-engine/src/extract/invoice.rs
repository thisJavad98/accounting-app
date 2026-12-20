use super::money::{currency_in, extract_amounts};
use crate::types::{Field, InvoiceItem};

pub fn extract_items(lines: &[String]) -> Vec<InvoiceItem> {
    let mut items = Vec::new();
    for line in lines {
        if is_total_line(line) || currency_in(line).is_none() && !line.chars().any(|ch| ch.is_ascii_digit()) {
            continue;
        }
        if is_total_line(line) {
            continue;
        }
        let hits = extract_amounts(&[line.clone()]);
        let Some(best) = hits.first() else { continue };
        if best.score < 0 {
            continue;
        }
        let title = line
            .replace(&best.value.to_string(), "")
            .replace("ریال", "")
            .replace("تومان", "")
            .trim()
            .trim_matches(|ch: char| ch.is_ascii_digit() || ".,٬، ".contains(ch))
            .to_string();
        if title.chars().count() < 2 {
            continue;
        }
        items.push(InvoiceItem { title, amount: best.value });
    }
    items
}

pub fn labeled_total(lines: &[String], labels: &[&str]) -> Field<f64> {
    for line in lines {
        if labels.iter().any(|label| line.contains(label)) {
            if let Some(hit) = extract_amounts(&[line.clone()]).into_iter().next() {
                return Field::found(hit.value, 0.86, "label");
            }
        }
    }
    Field::missing()
}

fn is_total_line(line: &str) -> bool {
    ["جمع کل", "مبلغ کل", "قابل پرداخت", "مالیات", "تخفیف", "total", "tax", "subtotal"]
        .iter()
        .any(|word| line.contains(word))
}
