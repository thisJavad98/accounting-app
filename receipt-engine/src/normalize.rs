pub fn to_latin_digits(input: &str) -> String {
    input
        .chars()
        .map(|ch| match ch {
            '۰'..='۹' => char::from_u32('0' as u32 + (ch as u32 - '۰' as u32)).unwrap_or(ch),
            '٠'..='٩' => char::from_u32('0' as u32 + (ch as u32 - '٠' as u32)).unwrap_or(ch),
            'ي' => 'ی',
            'ك' => 'ک',
            'ة' => 'ه',
            '\u{200c}' | '\u{200f}' | '\u{200e}' => ' ',
            other => other,
        })
        .collect()
}

pub fn normalize_text(input: &str) -> String {
    let latin = repair_ocr_letters(&to_latin_digits(input));
    let mut out = String::with_capacity(latin.len());
    let mut prev_space = false;
    for ch in latin.chars() {
        if ch.is_whitespace() {
            if !prev_space {
                out.push(' ');
                prev_space = true;
            }
        } else {
            out.push(ch);
            prev_space = false;
        }
    }
    out.trim().to_string()
}

pub fn normalize_lines(text: &str) -> Vec<String> {
    text.lines()
        .map(normalize_text)
        .filter(|line| !line.is_empty())
        .collect()
}

pub fn digits_only(input: &str) -> String {
    to_latin_digits(input).chars().filter(|ch| ch.is_ascii_digit()).collect()
}

fn repair_ocr_letters(input: &str) -> String {
    const REPLACEMENTS: &[(&str, &str)] = &[
        ("موقق", "موفق"),
        ("پاینه", "پایانه"),
        ("پاینة", "پایانه"),
        ("پینه", "پایانه"),
        ("مبل ریال", "مبلغ ریال"),
        ("مبل ری", "مبلغ ریال"),
        ("رسيل", "رسید"),
        ("رسیل", "رسید"),
        ("گارت", "کارت"),
        ("تاريچ", "تاریخ"),
        ("تاریچ", "تاریخ"),
        ("تارخ", "تاریخ"),
        ("مبلغل", "مبلغ"),
        ("مبلع", "مبلغ"),
        ("ریل", "ریال"),
        ("فكتور", "فاکتور"),
        ("فکتور", "فاکتور"),
        ("فروشکاه", "فروشگاه"),
        ("جمع كل", "جمع کل"),
    ];
    let mut out = input.to_string();
    for (from, to) in REPLACEMENTS {
        if out.contains(from) {
            out = out.replace(from, to);
        }
    }
    repair_clock_label(&out)
}

fn repair_clock_label(input: &str) -> String {
    let mut out = String::new();
    let chars: Vec<char> = input.chars().collect();
    let mut index = 0;
    while index < chars.len() {
        if chars[index] == 'س' && chars.get(index + 1) == Some(&'ا') && chars.get(index + 2) == Some(&'ت') {
            let next = chars.get(index + 3).copied();
            let prev = index.checked_sub(1).and_then(|i| chars.get(i)).copied();
            let boundary_before = prev.is_none_or(|ch| !is_persian_letter(ch));
            let boundary_after = next.is_none_or(|ch| !is_persian_letter(ch));
            if boundary_before && boundary_after {
                out.push_str("ساعت");
                index += 3;
                continue;
            }
        }
        out.push(chars[index]);
        index += 1;
    }
    out
}

fn is_persian_letter(ch: char) -> bool {
    ('\u{0600}'..='\u{06FF}').contains(&ch) && !ch.is_ascii_digit() && !('۰'..='۹').contains(&ch) && !('٠'..='٩').contains(&ch)
}
