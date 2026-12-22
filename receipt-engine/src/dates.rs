use regex::Regex;
use std::sync::OnceLock;

const JALALI_MONTHS: &[(&str, u32)] = &[
    ("فروردین", 1), ("اردیبهشت", 2), ("خرداد", 3), ("تیر", 4), ("مرداد", 5), ("شهریور", 6),
    ("مهر", 7), ("آبان", 8), ("آذر", 9), ("دی", 10), ("بهمن", 11), ("اسفند", 12),
];

#[derive(Debug, Clone)]
pub struct ParsedDate {
    pub iso: String,
    pub written: String,
}

pub fn extract_date(text: &str) -> Option<ParsedDate> {
    named_date(text).or_else(|| numeric_date(text)).or_else(|| compact_jalali_date(text))
}

pub fn extract_time(text: &str) -> Option<String> {
    static TIME: OnceLock<Regex> = OnceLock::new();
    let colon = TIME.get_or_init(|| Regex::new(r"(?:^|[^\d])([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?").unwrap());
    if let Some(caps) = colon.captures(text) {
        let hour: u32 = caps[1].parse().ok()?;
        let minute: u32 = caps[2].parse().ok()?;
        return Some(format!("{hour:02}:{minute:02}"));
    }
    static LABELED: OnceLock<Regex> = OnceLock::new();
    let labeled = LABELED.get_or_init(|| Regex::new(r"ساعت[:\s]*([01]?\d|2[0-3])[:.،,]([0-5]\d)").unwrap());
    if let Some(caps) = labeled.captures(text) {
        let hour: u32 = caps[1].parse().ok()?;
        let minute: u32 = caps[2].parse().ok()?;
        return Some(format!("{hour:02}:{minute:02}"));
    }
    static COMPACT: OnceLock<Regex> = OnceLock::new();
    let compact = COMPACT.get_or_init(|| Regex::new(r"ساعت[:\s]*([01]\d|2[0-3])([0-5]\d)(?:[^\d]|$)").unwrap());
    let caps = compact.captures(text)?;
    let hour: u32 = caps[1].parse().ok()?;
    let minute: u32 = caps[2].parse().ok()?;
    Some(format!("{hour:02}:{minute:02}"))
}

fn named_date(text: &str) -> Option<ParsedDate> {
    for (name, month) in JALALI_MONTHS {
        let pattern = format!(r"(?:^|[^\d])(\d{{1,2}})\s+{name}\s+(\d{{2,4}})(?:[^\d]|$)");
        let re = Regex::new(&pattern).ok()?;
        if let Some(caps) = re.captures(text) {
            let day: u32 = caps[1].parse().ok()?;
            let mut year: i32 = caps[2].parse().ok()?;
            if year < 100 {
                year += 1400;
            }
            return jalali_iso(year, *month, day, caps[0].to_string());
        }
    }
    None
}

fn compact_jalali_date(text: &str) -> Option<ParsedDate> {
    if !["تاریخ", "تاریچ", "تارخ", "date"].iter().any(|word| text.contains(word)) {
        return None;
    }
    static DATE: OnceLock<Regex> = OnceLock::new();
    let re = DATE.get_or_init(|| Regex::new(r"(?:^|[^\d])(1[3-5]\d{2})(\d{2})(\d{2})(?:[^\d]|$)").unwrap());
    for caps in re.captures_iter(text) {
        let year: i32 = caps[1].parse().ok()?;
        let month: u32 = caps[2].parse().ok()?;
        let day: u32 = caps[3].parse().ok()?;
        if let Some(parsed) = jalali_iso(year, month, day, caps[0].to_string()) {
            return Some(parsed);
        }
    }
    None
}

fn numeric_date(text: &str) -> Option<ParsedDate> {
    static DATE: OnceLock<Regex> = OnceLock::new();
    let re = DATE.get_or_init(|| Regex::new(r"(?:^|[^\d])(\d{1,4})[/.\-](\d{1,2})[/.\-](\d{1,4})(?:[^\d]|$)").unwrap());
    for caps in re.captures_iter(text) {
        let a: i32 = caps[1].parse().ok()?;
        let b: u32 = caps[2].parse().ok()?;
        let c: i32 = caps[3].parse().ok()?;
        if let Some(parsed) = interpret_numeric(a, b, c, caps[0].to_string()) {
            return Some(parsed);
        }
    }
    None
}

fn interpret_numeric(a: i32, b: u32, c: i32, written: String) -> Option<ParsedDate> {
    if (1300..=1599).contains(&a) {
        return jalali_iso(a, b, c as u32, written);
    }
    if (1900..=2100).contains(&a) {
        return gregorian_iso(a, b, c as u32, written);
    }
    if (1300..=1599).contains(&c) {
        return jalali_iso(c, b, a as u32, written);
    }
    if (1900..=2100).contains(&c) {
        return gregorian_iso(c, b, a as u32, written);
    }
    None
}

fn jalali_iso(year: i32, month: u32, day: u32, written: String) -> Option<ParsedDate> {
    if !(1..=12).contains(&month) || !(1..=31).contains(&day) {
        return None;
    }
    if month > 6 && day > 30 {
        return None;
    }
    if month == 12 && day > 30 {
        return None;
    }
    let (gy, gm, gd) = jalali_to_gregorian(year, month, day);
    Some(ParsedDate { iso: format!("{gy:04}-{gm:02}-{gd:02}"), written })
}

fn gregorian_iso(year: i32, month: u32, day: u32, written: String) -> Option<ParsedDate> {
    if !(1..=12).contains(&month) || day < 1 || day > month_len(year, month) {
        return None;
    }
    Some(ParsedDate { iso: format!("{year:04}-{month:02}-{day:02}"), written })
}

fn month_len(year: i32, month: u32) -> u32 {
    match month {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 if (year % 4 == 0 && year % 100 != 0) || year % 400 == 0 => 29,
        2 => 28,
        _ => 0,
    }
}

pub fn jalali_to_gregorian(jy: i32, jm: u32, jd: u32) -> (i32, u32, u32) {
    let jy = jy + 1595;
    let mut days = -355668 + 365 * jy + (jy / 33) * 8 + ((jy % 33) + 3) / 4 + jd as i32
        + if jm < 7 { (jm as i32 - 1) * 31 } else { (jm as i32 - 7) * 30 + 186 };
    let mut gy = 400 * (days / 146097);
    days %= 146097;
    if days > 36524 {
        days -= 1;
        gy += 100 * (days / 36524);
        days %= 36524;
        if days >= 365 {
            days += 1;
        }
    }
    gy += 4 * (days / 1461);
    days %= 1461;
    if days > 365 {
        gy += (days - 1) / 365;
        days = (days - 1) % 365;
    }
    let mut gd = days + 1;
    let leap = (gy % 4 == 0 && gy % 100 != 0) || gy % 400 == 0;
    let month_days = [31, if leap { 29 } else { 28 }, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    let mut gm = 0usize;
    while gm < 12 && gd > month_days[gm] {
        gd -= month_days[gm];
        gm += 1;
    }
    (gy, (gm as u32) + 1, gd as u32)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_jalali_numeric_and_named_dates() {
        let numeric = extract_date("تاریخ 1405/09/29").unwrap();
        assert_eq!(numeric.iso, "2026-12-20");
        let named = extract_date("29 آذر 1405").unwrap();
        assert_eq!(named.iso, "2026-12-20");
        let compact = extract_date("تاریخ 14050929").unwrap();
        assert_eq!(compact.iso, "2026-12-20");
        assert!(extract_date("پیگیری 14050929").is_none());
    }

    #[test]
    fn rejects_impossible_dates() {
        assert!(extract_date("1405/13/40").is_none());
    }
}
