use receipt_engine::extract_from_plain_text;
use receipt_engine::types::{DocumentType, ReceiptStatus};

#[test]
fn json_contract_uses_camel_case_fields() {
    let result = extract_from_plain_text(
        "رسید کارت به کارت\nمبلغ: 1250000 ریال\nتاریخ: 1405/09/29\nساعت: 14:39\nوضعیت: موفق",
    );
    let json = serde_json::to_value(&result).unwrap();
    assert_eq!(json["status"], "ok");
    assert_eq!(json["documentType"], "bank");
    assert_eq!(json["amount"]["value"], 1_250_000.0);
    assert_eq!(json["currency"]["value"], "irr");
    assert_eq!(json["date"]["value"], "2026-12-20");
    assert_eq!(json["time"]["value"], "14:39");
    assert!(json.get("document_type").is_none());
    assert!(json["lines"].is_array());
    assert_eq!(result.status, ReceiptStatus::Ok);
    assert_eq!(result.document_type, DocumentType::Bank);
}

#[test]
fn failed_receipt_is_rejected_in_json() {
    let result = extract_from_plain_text("پرداخت ناموفق مبلغ 500000 ریال");
    let json = serde_json::to_value(&result).unwrap();
    assert_eq!(json["status"], "rejected");
    assert!(json["warnings"].as_array().unwrap().iter().any(|item| item == "failed_receipt"));
}
