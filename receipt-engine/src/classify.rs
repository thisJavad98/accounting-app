use crate::types::DocumentType;

pub fn classify(text: &str) -> DocumentType {
    let invoice = score(text, &[
        "فاکتور", "فکتور", "فكتور", "صورتحساب", "صورت حساب", "جمع کل", "جمع كل", "مالیات", "تخفیف", "invoice", "subtotal", "qty", "تعداد",
    ]);
    let pos = score(text, &[
        "پایانه", "پاینه", "پینه", "پایانه فروش", "رسید مشتری", "رسید پذیرنده", "رسيل", "رسیل", "مشتری", "مشترك",
        "pos", "terminal", "خرید با کارت", "شاپرک",
    ]);
    let bank = score(text, &[
        "کارت به کارت", "گارت", "رسید پرداخت", "رسید انتقال", "شماره پیگیری", "کد پیگیری", "موفق", "موقق", "انتقال وجه",
        "حواله", "ساتنا", "پایا", "اینترنت بانک", "همراه بانک", "بانک",
    ]);
    if invoice >= 2 && invoice >= pos && invoice >= bank {
        DocumentType::Invoice
    } else if pos >= 2 && pos >= bank {
        DocumentType::Pos
    } else if bank >= 1 {
        DocumentType::Bank
    } else if pos >= 1 {
        DocumentType::Pos
    } else if invoice >= 1 {
        DocumentType::Invoice
    } else {
        DocumentType::Unknown
    }
}

pub fn is_failed(text: &str) -> bool {
    const FAILED: &[&str] = &[
        "ناموفق", "تایید نشد", "تأیید نشد", "انجام نشد", "رد شد", "موجودی ناکافی", "عدم موفقیت",
        "failed", "declined", "unsuccessful", "rejected", "insufficient",
    ];
    FAILED.iter().any(|word| text.contains(word))
}

pub fn is_success(text: &str) -> bool {
    const OK: &[&str] = &["موفق", "موقق", "انجام شد", "successful", "approved", "completed"];
    OK.iter().any(|word| text.contains(word))
}

fn score(text: &str, words: &[&str]) -> usize {
    words.iter().filter(|word| text.contains(*word)).count()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn classifies_bank_pos_and_invoice() {
        assert_eq!(classify("رسید کارت به کارت شماره پیگیری 123 موفق"), DocumentType::Bank);
        assert_eq!(classify("پایانه فروش رسید مشتری شاپرک"), DocumentType::Pos);
        assert_eq!(classify("پاینه فروش رسيل مشترك"), DocumentType::Pos);
        assert_eq!(classify("فاکتور فروش جمع کل مالیات تعداد"), DocumentType::Invoice);
        assert_eq!(classify("فكتور فروشگاه جمع كل مالیات"), DocumentType::Invoice);
    }
}
