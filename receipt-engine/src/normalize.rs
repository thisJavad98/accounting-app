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
    let latin = to_latin_digits(input);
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
