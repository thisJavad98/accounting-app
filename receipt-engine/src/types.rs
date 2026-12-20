use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum DocumentType {
    Bank,
    Pos,
    Invoice,
    Unknown,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum ReceiptStatus {
    Ok,
    Rejected,
    Unreadable,
    LowQuality,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum CurrencyCode {
    Irr,
    Irt,
    Usd,
    Eur,
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum TxKind {
    Expense,
    Income,
    Transfer,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Field<T> {
    pub value: Option<T>,
    pub confidence: f32,
    pub source: String,
}

impl<T> Field<T> {
    pub fn missing() -> Self {
        Self { value: None, confidence: 0.0, source: "none".into() }
    }

    pub fn found(value: T, confidence: f32, source: impl Into<String>) -> Self {
        Self { value: Some(value), confidence, source: source.into() }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InvoiceItem {
    pub title: String,
    pub amount: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct QualityReport {
    pub width: u32,
    pub height: u32,
    pub blur: f32,
    pub brightness: f32,
    pub contrast: f32,
    pub accepted: bool,
    pub reasons: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OcrLine {
    pub text: String,
    pub confidence: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExtractResponse {
    pub status: ReceiptStatus,
    pub document_type: DocumentType,
    pub kind: Field<TxKind>,
    pub amount: Field<f64>,
    pub currency: Field<CurrencyCode>,
    pub date: Field<String>,
    pub time: Field<String>,
    pub merchant: Field<String>,
    pub bank: Field<String>,
    pub card_suffix: Field<String>,
    pub tracking: Field<String>,
    pub successful: Field<bool>,
    pub items: Vec<InvoiceItem>,
    pub subtotal: Field<f64>,
    pub tax: Field<f64>,
    pub warnings: Vec<String>,
    pub quality: Option<QualityReport>,
    pub lines: Vec<OcrLine>,
    pub image_sha256: Option<String>,
}

impl ExtractResponse {
    pub fn empty(status: ReceiptStatus) -> Self {
        Self {
            status,
            document_type: DocumentType::Unknown,
            kind: Field::missing(),
            amount: Field::missing(),
            currency: Field::missing(),
            date: Field::missing(),
            time: Field::missing(),
            merchant: Field::missing(),
            bank: Field::missing(),
            card_suffix: Field::missing(),
            tracking: Field::missing(),
            successful: Field::missing(),
            items: Vec::new(),
            subtotal: Field::missing(),
            tax: Field::missing(),
            warnings: Vec::new(),
            quality: None,
            lines: Vec::new(),
            image_sha256: None,
        }
    }
}
