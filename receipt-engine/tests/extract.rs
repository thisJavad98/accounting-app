use receipt_engine::extract_from_plain_text;
use receipt_engine::types::{DocumentType, ReceiptStatus};

#[test]
fn reads_bank_receipt_fields() {
    let text = "\
رسید کارت به کارت
بانک ملت
مبلغ: 1,250,000 ریال
تاریخ: 1405/09/29
ساعت: 14:39
شماره پیگیری: 9988776655
کارت: 6104-****-****-1234
وضعیت: موفق
";
    let result = extract_from_plain_text(text);
    assert_eq!(result.status, ReceiptStatus::Ok);
    assert_eq!(result.document_type, DocumentType::Bank);
    assert_eq!(result.amount.value, Some(1_250_000.0));
    assert_eq!(result.date.value.as_deref(), Some("2026-12-20"));
    assert_eq!(result.time.value.as_deref(), Some("14:39"));
    assert_eq!(result.card_suffix.value.as_deref(), Some("1234"));
    assert_eq!(result.tracking.value.as_deref(), Some("9988776655"));
}

#[test]
fn rejects_failed_receipts() {
    let result = extract_from_plain_text("پرداخت ناموفق مبلغ 500000 ریال");
    assert_eq!(result.status, ReceiptStatus::Rejected);
}

#[test]
fn reads_pos_and_invoice_totals() {
    let pos = extract_from_plain_text("پایانه فروش\nرسید مشتری\nمبلغ 850000 ریال\n1405/09/29 18:05");
    assert_eq!(pos.document_type, DocumentType::Pos);
    assert_eq!(pos.amount.value, Some(850_000.0));

    let invoice = extract_from_plain_text(
        "فاکتور فروشگاه نمونه\nنان 20000 ریال\nشیر 30000 ریال\nمالیات 5000 ریال\nجمع کل 55000 ریال",
    );
    assert_eq!(invoice.document_type, DocumentType::Invoice);
    assert_eq!(invoice.amount.value, Some(55_000.0));
}

#[test]
fn leaves_ambiguous_amounts_flagged() {
    let result = extract_from_plain_text("مبلغ 100000 ریال\nمبلغ 200000 ریال");
    assert!(result.warnings.iter().any(|warning| warning == "ambiguous_amount"));
}

#[test]
fn ignores_tiny_ocr_digit_noise_beside_a_labeled_amount() {
    let result = extract_from_plain_text("مبلغ5ریال 1,250,000\nتاریخ: 1405/09/29");
    assert_eq!(result.amount.value, Some(1_250_000.0));
    assert!(!result.warnings.iter().any(|warning| warning == "ambiguous_amount"));
}

#[test]
fn does_not_treat_jalali_dates_as_amounts() {
    let result = extract_from_plain_text("مبلغ 1250000 ریال\nتاریخ: 1405/09/29\nساعت 18،39");
    assert_eq!(result.amount.value, Some(1_250_000.0));
    assert_eq!(result.date.value.as_deref(), Some("2026-12-20"));
    assert_eq!(result.time.value.as_deref(), Some("18:39"));
}

#[test]
fn reads_compact_jalali_dates_and_misread_pos_labels() {
    let bank = extract_from_plain_text("رسید کارت به کارت\nمبلغ 1250000 ریال\nتاریخ 14050929\nساعت 14:39");
    assert_eq!(bank.date.value.as_deref(), Some("2026-12-20"));
    assert_eq!(bank.amount.value, Some(1_250_000.0));

    let pos = extract_from_plain_text(
        "پایانه فروش\nرسید مشتری\nمبل ری 850000\nتاریخ 14050929\nساعت 18:05\nپینه 12345678\nوضعیت موفق",
    );
    assert_eq!(pos.document_type, DocumentType::Pos);
    assert_eq!(pos.amount.value, Some(850_000.0));
    assert_eq!(pos.date.value.as_deref(), Some("2026-12-20"));
    assert_eq!(pos.time.value.as_deref(), Some("18:05"));
}

#[test]
fn repairs_common_persian_ocr_letter_mistakes() {
    let pos = extract_from_plain_text("پاینه فروش\nرسيل مشترك\nمبلغ ۸۵۰۰۰۰ ریل\nساعت ۱۸:۰۵");
    assert_eq!(pos.document_type, DocumentType::Pos);
    assert_eq!(pos.amount.value, Some(850_000.0));
    assert_eq!(pos.time.value.as_deref(), Some("18:05"));

    let bank = extract_from_plain_text("رسید گارت به گارت\nمبلغ ۱۲۵۰۰۰۰ ریال\nوضعیت موقق");
    assert_eq!(bank.document_type, DocumentType::Bank);
    assert_eq!(bank.amount.value, Some(1_250_000.0));
    assert_eq!(bank.successful.value, Some(true));
}
