use image::RgbImage;

use crate::digit_templates::{TEMPLATES, TEMPLATE_BYTES, TEMPLATE_HEIGHT, TEMPLATE_WIDTH};

#[derive(Debug, Clone)]
pub struct DigitRun {
    pub text: String,
    pub confidence: f32,
}

struct Component {
    x0: u32,
    y0: u32,
    x1: u32,
    y1: u32,
}

impl Component {
    fn width(&self) -> u32 {
        self.x1.saturating_sub(self.x0).max(1)
    }
    fn height(&self) -> u32 {
        self.y1.saturating_sub(self.y0).max(1)
    }
    fn cx(&self) -> f32 {
        (self.x0 + self.x1) as f32 / 2.0
    }
    fn cy(&self) -> f32 {
        (self.y0 + self.y1) as f32 / 2.0
    }
}

struct Glyph {
    x0: u32,
    ch: char,
    confidence: f32,
}

pub fn read_runs(crop: &RgbImage) -> Vec<DigitRun> {
    if crop.width() < 8 || crop.height() < 8 {
        return Vec::new();
    }
    let binary = binarize(crop);
    let components = find_components(&binary, crop.width(), crop.height());
    if components.len() < 3 {
        return Vec::new();
    }
    let classified: Vec<(Component, u8, f32, f32)> = components
        .into_iter()
        .map(|component| {
            let (digit, score, other) = classify(&binary, crop.width(), &component);
            (component, digit, score, other)
        })
        .collect();

    let anchors: Vec<&(Component, u8, f32, f32)> = classified
        .iter()
        .filter(|(component, digit, score, other)| {
            *digit != 0
                && *score >= 0.80
                && *score - *other >= 0.04
                && component.height() >= 12
                && component.width() >= 4
                && component.width() * 4 <= component.height() * 5
        })
        .collect();
    if anchors.is_empty() {
        return Vec::new();
    }

    let mut heights: Vec<u32> = anchors.iter().map(|(component, _, _, _)| component.height()).collect();
    heights.sort_unstable();
    let median_h = heights[heights.len() / 2].max(1) as f32;
    let mut centers: Vec<f32> = anchors.iter().map(|(component, _, _, _)| component.cy()).collect();
    centers.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    let median_cy = centers[centers.len() / 2];

    let mut used = vec![false; classified.len()];
    let mut glyphs = Vec::new();
    for i in 0..classified.len() {
        if used[i] {
            continue;
        }
        let left = &classified[i].0;
        if left.width() as f32 > median_h * 0.38 || left.height() as f32 > median_h * 0.38 {
            continue;
        }
        for j in i + 1..classified.len() {
            if used[j] {
                continue;
            }
            let right = &classified[j].0;
            if right.width() as f32 > median_h * 0.38 || right.height() as f32 > median_h * 0.38 {
                continue;
            }
            if (left.cx() - right.cx()).abs() <= median_h * 0.22 && (left.cy() - right.cy()).abs() >= median_h * 0.28 {
                used[i] = true;
                used[j] = true;
                glyphs.push(Glyph {
                    x0: left.x0.min(right.x0),
                    ch: ':',
                    confidence: 0.9,
                });
                break;
            }
        }
    }

    for (index, (component, digit, score, other)) in classified.iter().enumerate() {
        if used[index] {
            continue;
        }
        let width = component.width() as f32;
        let height = component.height() as f32;
        if height >= median_h * 1.28 && width <= median_h * 0.72 && *score < 0.76 {
            glyphs.push(Glyph { x0: component.x0, ch: '/', confidence: 0.75 });
            continue;
        }
        if height >= median_h * 0.42
            && height <= median_h * 0.98
            && width >= median_h * 0.42
            && width <= median_h * 1.08
            && (width - height).abs() <= median_h * 0.38
            && *score < 0.80
        {
            glyphs.push(Glyph { x0: component.x0, ch: '*', confidence: 0.7 });
            continue;
        }
        let compact_zero = *digit == 0
            && *score >= 0.84
            && height >= median_h * 0.24
            && width >= median_h * 0.24
            && height <= median_h * 0.64
            && width <= median_h * 0.64
            && (component.cy() - median_cy).abs() <= median_h * 0.22
            && (width - height).abs() <= (median_h * 0.28).max(3.0);
        if compact_zero {
            glyphs.push(Glyph { x0: component.x0, ch: '0', confidence: *score });
            continue;
        }
        let full_digit = *score >= 0.78
            && *score - *other >= 0.03
            && height >= median_h * 0.70
            && height <= median_h * 1.30
            && width <= median_h * 1.20;
        if full_digit {
            glyphs.push(Glyph {
                x0: component.x0,
                ch: char::from(b'0' + *digit),
                confidence: *score,
            });
        }
    }

    glyphs.sort_by_key(|glyph| glyph.x0);
    let mut runs = Vec::new();
    let mut current: Vec<Glyph> = Vec::new();
    for glyph in glyphs {
        if let Some(prev) = current.last() {
            if glyph.x0.saturating_sub(prev.x0) as f32 > median_h * 1.85 {
                push_run(&mut runs, &current);
                current.clear();
            }
        }
        current.push(glyph);
    }
    push_run(&mut runs, &current);
    runs
}

pub fn merge_into_line(ocr: &str, runs: &[DigitRun]) -> String {
    if runs.is_empty() {
        return ocr.to_string();
    }
    let rtl = ocr.chars().any(is_arabic_letter);
    let visual: Vec<String> = runs.iter().map(|run| logical_run(&run.text, rtl)).collect();
    let ocr_digits = digit_string(ocr);
    let visual_digits = digit_string(&visual.join(""));
    if visual_digits.len() < 3 {
        return ocr.to_string();
    }
    let confident = runs.iter().all(|run| run.confidence >= 0.78);
    let replace = visual_digits.len() > ocr_digits.len()
        || (confident && visual_digits.len() == ocr_digits.len() && visual_digits != ocr_digits)
        || (ocr_digits.len() < 3 && visual_digits.len() >= 3);
    if !replace {
        return ocr.to_string();
    }
    let letters = strip_numeric(ocr);
    if letters.is_empty() {
        visual.join(" ")
    } else {
        format!("{} {}", letters, visual.join(" "))
    }
}

fn push_run(runs: &mut Vec<DigitRun>, glyphs: &[Glyph]) {
    if glyphs.is_empty() {
        return;
    }
    let cleaned = clean_run(glyphs);
    let text: String = cleaned.iter().map(|glyph| glyph.ch).collect();
    let digits = text.chars().filter(|ch| ch.is_ascii_digit()).count();
    if digits < 3 {
        return;
    }
    let confidence = cleaned.iter().map(|glyph| glyph.confidence).sum::<f32>() / cleaned.len() as f32;
    runs.push(DigitRun { text, confidence });
}

fn clean_run(glyphs: &[Glyph]) -> Vec<Glyph> {
    let mut kept = Vec::new();
    for (index, glyph) in glyphs.iter().enumerate() {
        if glyph.ch.is_ascii_digit() {
            kept.push(Glyph { x0: glyph.x0, ch: glyph.ch, confidence: glyph.confidence });
            continue;
        }
        let left_digit = glyphs[..index].iter().rev().any(|item| item.ch.is_ascii_digit());
        let right_digit = glyphs[index + 1..].iter().any(|item| item.ch.is_ascii_digit());
        if !left_digit || !right_digit {
            continue;
        }
        if glyph.ch == '*' {
            let left_group = glyphs[..index].iter().rev().take_while(|item| item.ch.is_ascii_digit() || item.ch == '*').filter(|item| item.ch.is_ascii_digit()).count();
            let right_group = glyphs[index + 1..].iter().take_while(|item| item.ch.is_ascii_digit() || item.ch == '*').filter(|item| item.ch.is_ascii_digit()).count();
            if left_group < 4 || right_group < 4 {
                continue;
            }
        }
        kept.push(Glyph { x0: glyph.x0, ch: glyph.ch, confidence: glyph.confidence });
    }
    kept
}

fn logical_run(text: &str, rtl: bool) -> String {
    if !rtl || !text.contains('*') {
        return text.to_string();
    }
    let digits: Vec<&str> = text.split('*').filter(|part| !part.is_empty()).collect();
    if digits.len() == 2 && digits.iter().all(|part| part.chars().all(|ch| ch.is_ascii_digit()) && part.len() == 4) {
        let stars = text.chars().filter(|ch| *ch == '*').count().max(4);
        return format!("{}{}{}", digits[1], "*".repeat(stars), digits[0]);
    }
    text.to_string()
}

fn digit_string(text: &str) -> String {
    text.chars()
        .filter_map(|ch| match ch {
            '0'..='9' => Some(ch),
            '۰'..='۹' => char::from_u32('0' as u32 + (ch as u32 - '۰' as u32)),
            '٠'..='٩' => char::from_u32('0' as u32 + (ch as u32 - '٠' as u32)),
            _ => None,
        })
        .collect()
}

fn strip_numeric(text: &str) -> String {
    let mut out = String::new();
    let mut prev_space = false;
    for ch in text.chars() {
        let numeric = ch.is_ascii_digit()
            || ('۰'..='۹').contains(&ch)
            || ('٠'..='٩').contains(&ch)
            || matches!(ch, ',' | '.' | '٬' | '،' | '/' | ':' | '-' | '*' | '٫');
        if numeric || ch.is_whitespace() {
            if !prev_space && !out.is_empty() {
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

fn is_arabic_letter(ch: char) -> bool {
    ('\u{0600}'..='\u{06FF}').contains(&ch) && !('۰'..='۹').contains(&ch) && !('٠'..='٩').contains(&ch)
}

fn binarize(crop: &RgbImage) -> Vec<u8> {
    let mut gray = Vec::with_capacity((crop.width() * crop.height()) as usize);
    for pixel in crop.pixels() {
        let [r, g, b] = pixel.0;
        gray.push(((r as u16 * 3 + g as u16 * 6 + b as u16) / 10) as u8);
    }
    let threshold = otsu(&gray);
    let dark = gray.iter().filter(|value| **value < threshold).count();
    let invert = dark * 2 > gray.len();
    gray.into_iter()
        .map(|value| {
            let ink = if invert { value >= threshold } else { value < threshold };
            if ink { 0 } else { 255 }
        })
        .collect()
}

fn otsu(gray: &[u8]) -> u8 {
    let mut hist = [0u32; 256];
    for value in gray {
        hist[*value as usize] += 1;
    }
    let total = gray.len() as f32;
    let mut sum = 0f32;
    for (value, count) in hist.iter().enumerate() {
        sum += value as f32 * *count as f32;
    }
    let mut sum_b = 0f32;
    let mut weight_b = 0f32;
    let mut best = 0f32;
    let mut threshold = 127u8;
    for (value, count) in hist.iter().enumerate() {
        weight_b += *count as f32;
        if weight_b == 0.0 {
            continue;
        }
        let weight_f = total - weight_b;
        if weight_f == 0.0 {
            break;
        }
        sum_b += value as f32 * *count as f32;
        let mean_b = sum_b / weight_b;
        let mean_f = (sum - sum_b) / weight_f;
        let between = weight_b * weight_f * (mean_b - mean_f) * (mean_b - mean_f);
        if between > best {
            best = between;
            threshold = value as u8;
        }
    }
    threshold.max(1)
}

fn find_components(binary: &[u8], width: u32, height: u32) -> Vec<Component> {
    let width = width as usize;
    let height = height as usize;
    let mut visited = vec![false; binary.len()];
    let mut out = Vec::new();
    for y in 0..height {
        for x in 0..width {
            let start = y * width + x;
            if visited[start] || binary[start] > 128 {
                continue;
            }
            let mut stack = vec![(x, y)];
            visited[start] = true;
            let mut min_x = x;
            let mut max_x = x;
            let mut min_y = y;
            let mut max_y = y;
            let mut ink = 0u32;
            while let Some((cx, cy)) = stack.pop() {
                ink += 1;
                min_x = min_x.min(cx);
                max_x = max_x.max(cx);
                min_y = min_y.min(cy);
                max_y = max_y.max(cy);
                let neighbors = [
                    (cx.checked_sub(1), Some(cy)),
                    (cx.checked_add(1), Some(cy)),
                    (Some(cx), cy.checked_sub(1)),
                    (Some(cx), cy.checked_add(1)),
                ];
                for (nx, ny) in neighbors {
                    let (Some(nx), Some(ny)) = (nx, ny) else { continue };
                    if nx < width && ny < height {
                        let index = ny * width + nx;
                        if !visited[index] && binary[index] <= 128 {
                            visited[index] = true;
                            stack.push((nx, ny));
                        }
                    }
                }
            }
            if ink >= 8 {
                out.push(Component {
                    x0: min_x as u32,
                    y0: min_y as u32,
                    x1: max_x as u32 + 1,
                    y1: max_y as u32 + 1,
                });
            }
        }
    }
    out
}

fn classify(binary: &[u8], image_width: u32, component: &Component) -> (u8, f32, f32) {
    let glyph = normalize_glyph(binary, image_width, component);
    let mut scores = [-1.0f32; 10];
    for (digit, packed) in TEMPLATES.iter() {
        let score = ncc(&glyph, packed);
        let slot = *digit as usize;
        if score > scores[slot] {
            scores[slot] = score;
        }
    }
    let mut best_digit = 0u8;
    let mut best = -1.0f32;
    let mut other = -1.0f32;
    for (digit, score) in scores.iter().copied().enumerate() {
        if score > best {
            other = best;
            best = score;
            best_digit = digit as u8;
        } else if score > other {
            other = score;
        }
    }
    (best_digit, best, other)
}

fn normalize_glyph(binary: &[u8], image_width: u32, component: &Component) -> Vec<f32> {
    let width = component.width();
    let height = component.height();
    let scale = ((TEMPLATE_WIDTH as f32 - 2.0) / width as f32).min((TEMPLATE_HEIGHT as f32 - 2.0) / height as f32);
    let new_w = ((width as f32 * scale).round() as usize).clamp(1, TEMPLATE_WIDTH);
    let new_h = ((height as f32 * scale).round() as usize).clamp(1, TEMPLATE_HEIGHT);
    let mut canvas = vec![0f32; TEMPLATE_WIDTH * TEMPLATE_HEIGHT];
    let off_x = (TEMPLATE_WIDTH - new_w) / 2;
    let off_y = (TEMPLATE_HEIGHT - new_h) / 2;
    for y in 0..new_h {
        for x in 0..new_w {
            let src_x = component.x0 + ((x as f32 + 0.5) / scale).floor() as u32;
            let src_y = component.y0 + ((y as f32 + 0.5) / scale).floor() as u32;
            let src_x = src_x.min(component.x1.saturating_sub(1));
            let src_y = src_y.min(component.y1.saturating_sub(1));
            if binary[(src_y * image_width + src_x) as usize] <= 128 {
                canvas[(off_y + y) * TEMPLATE_WIDTH + off_x + x] = 1.0;
            }
        }
    }
    canvas
}

fn ncc(glyph: &[f32], packed: &[u8; TEMPLATE_BYTES]) -> f32 {
    let mut dot = 0f32;
    let mut norm_g = 0f32;
    let mut norm_t = 0f32;
    for (index, value) in glyph.iter().copied().enumerate() {
        let bit = (packed[index / 8] >> (7 - (index % 8))) & 1;
        let template = bit as f32;
        dot += value * template;
        norm_g += value * value;
        norm_t += template * template;
    }
    let denom = norm_g.sqrt() * norm_t.sqrt();
    if denom <= 1e-6 { 0.0 } else { dot / denom }
}

#[cfg(test)]
mod tests {
    use super::{logical_run, merge_into_line, DigitRun};

    #[test]
    fn restores_rtl_masked_card_order() {
        assert_eq!(logical_run("1234********6104", true), "6104********1234");
        assert_eq!(logical_run("1234********6104", false), "1234********6104");
    }

    #[test]
    fn replaces_short_ocr_digits_with_visual_amount() {
        let merged = merge_into_line(
            "مبلغ١٣۵ريال",
            &[DigitRun { text: "1250000".into(), confidence: 0.9 }],
        );
        assert!(merged.contains("1250000"), "{merged}");
        assert!(merged.contains("مبلغ"), "{merged}");
    }
}
