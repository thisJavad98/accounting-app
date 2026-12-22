use std::path::PathBuf;

use receipt_engine::ocr::{default_models_dir, OcrEngine};
use receipt_engine::pipeline::extract_from_image;
use receipt_engine::types::{DocumentType, ReceiptStatus};

fn fixture(name: &str) -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("fixtures").join(name)
}

fn engine() -> Option<OcrEngine> {
    let models = default_models_dir();
    if !OcrEngine::models_present(&models) {
        return None;
    }
    OcrEngine::load(&models).ok()
}

#[test]
fn reads_latin_digit_bank_receipt_image() {
    let Some(ocr) = engine() else { return };
    let bytes = std::fs::read(fixture("bank-success.png")).unwrap();
    let result = extract_from_image(&bytes, Some(&ocr)).unwrap();
    assert_eq!(result.status, ReceiptStatus::Ok, "{result:?}");
    assert_eq!(result.document_type, DocumentType::Bank);
    assert_eq!(result.amount.value, Some(1_250_000.0));
    assert_eq!(result.date.value.as_deref(), Some("2026-12-20"));
    assert_eq!(result.time.value.as_deref(), Some("14:39"));
    assert_eq!(result.tracking.value.as_deref(), Some("9988776655"));
}

#[test]
fn reads_persian_digit_bank_receipt_image() {
    let Some(ocr) = engine() else { return };
    let bytes = std::fs::read(fixture("bank-persian.png")).unwrap();
    let result = extract_from_image(&bytes, Some(&ocr)).unwrap();
    assert_eq!(result.status, ReceiptStatus::Ok, "{:?}", result.lines);
    assert_eq!(result.document_type, DocumentType::Bank);
    assert_eq!(result.amount.value, Some(1_250_000.0), "{:?}", result.lines);
    assert_eq!(result.date.value.as_deref(), Some("2026-12-20"), "{:?}", result.lines);
    assert_eq!(result.time.value.as_deref(), Some("14:39"), "{:?}", result.lines);
    assert_eq!(result.tracking.value.as_deref(), Some("9988776655"), "{:?}", result.lines);
    assert_eq!(result.card_suffix.value.as_deref(), Some("1234"), "{:?}", result.lines);
}

#[test]
fn reads_persian_digit_pos_and_invoice_images() {
    let Some(ocr) = engine() else { return };
    let pos = extract_from_image(&std::fs::read(fixture("pos-persian.png")).unwrap(), Some(&ocr)).unwrap();
    assert_eq!(pos.document_type, DocumentType::Pos, "{:?}", pos.lines);
    assert_eq!(pos.amount.value, Some(850_000.0), "{:?}", pos.lines);
    assert_eq!(pos.time.value.as_deref(), Some("18:05"), "{:?}", pos.lines);

    let invoice = extract_from_image(&std::fs::read(fixture("invoice-persian.png")).unwrap(), Some(&ocr)).unwrap();
    assert_eq!(invoice.document_type, DocumentType::Invoice, "{:?}", invoice.lines);
    assert_eq!(invoice.amount.value, Some(55_000.0), "{:?}", invoice.lines);
    assert_eq!(invoice.date.value.as_deref(), Some("2026-12-20"), "{:?}", invoice.lines);
    assert!(invoice.card_suffix.value.is_none(), "{:?}", invoice.card_suffix);
    let bread = invoice.items.iter().find(|item| item.title.contains("نان"));
    assert_eq!(bread.map(|item| item.amount), Some(20_000.0), "{:?}", invoice.items);
}
