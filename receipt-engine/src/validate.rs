use crate::types::{ExtractResponse, ReceiptStatus};

pub fn cross_check(response: &mut ExtractResponse) {
    if let (Some(amount), Some(currency)) = (response.amount.value, response.currency.value) {
        let scale_ok = match currency {
            crate::types::CurrencyCode::Irr => amount.fract() == 0.0,
            crate::types::CurrencyCode::Irt => ((amount * 10.0).round() - amount * 10.0).abs() < 0.001,
            crate::types::CurrencyCode::Usd | crate::types::CurrencyCode::Eur => {
                ((amount * 100.0).round() - amount * 100.0).abs() < 0.001
            }
        };
        if !scale_ok {
            response.warnings.push("invalid_precision".into());
            response.amount.confidence *= 0.5;
        }
        if amount <= 0.0 {
            response.status = ReceiptStatus::Unreadable;
            response.warnings.push("missing_amount".into());
        }
    }
    if response.warnings.iter().any(|warning| warning == "ambiguous_amount") {
        response.amount.confidence = response.amount.confidence.min(0.45);
    }
}
