use std::path::{Path, PathBuf};
use std::sync::Mutex;

use image::{imageops, DynamicImage, RgbImage};
use ndarray::Array4;
use ort::environment::Environment;
use ort::session::Session;
use ort::value::TensorRef;

use crate::error::EngineError;
use crate::types::OcrLine;

const DET_LONG: u32 = 960;
const REC_HEIGHT: u32 = 48;
const REC_MAX_WIDTH: u32 = 960;

pub struct OcrEngine {
    env: Environment,
    inner: Mutex<OcrSessions>,
}

struct OcrSessions {
    det: Session,
    fa_rec: Session,
    latin_rec: Session,
    fa_dict: Vec<String>,
    latin_dict: Vec<String>,
}

#[derive(Clone, Copy)]
struct Quad {
    x0: u32,
    y0: u32,
    x1: u32,
    y1: u32,
}

impl OcrEngine {
    pub fn load(models_dir: &Path) -> Result<Self, EngineError> {
        let env = ort::init().with_name("receipt-engine").build().map_err(|_| EngineError::OcrUnavailable)?;
        let det = load_session(&env, &models_dir.join("det.onnx"))?;
        let fa_rec = load_session(&env, &models_dir.join("fa_rec.onnx"))?;
        let latin_rec = load_session(&env, &models_dir.join("latin_rec.onnx"))?;
        let fa_dict = load_dict(&models_dir.join("fa_dict.txt"))?;
        let latin_dict = load_dict(&models_dir.join("latin_dict.txt"))?;
        Ok(Self {
            env,
            inner: Mutex::new(OcrSessions { det, fa_rec, latin_rec, fa_dict, latin_dict }),
        })
    }

    pub fn models_present(models_dir: &Path) -> bool {
        ["det.onnx", "fa_rec.onnx", "latin_rec.onnx", "fa_dict.txt", "latin_dict.txt"]
            .iter()
            .all(|name| models_dir.join(name).is_file())
    }

    pub fn recognize(&self, image: &DynamicImage) -> Result<Vec<OcrLine>, EngineError> {
        let _ = &self.env;
        let mut sessions = self.inner.lock().map_err(|_| EngineError::OcrFailed)?;
        let rgb = image.to_rgb8();
        let mut lines = recognize_oriented(&mut sessions, &rgb)?;
        if lines.is_empty() || mostly_vertical(&detect(&mut sessions.det, &rgb)?) {
            for turns in 1..4 {
                let rotated = rotate_rgb(&rgb, turns);
                let retry = recognize_oriented(&mut sessions, &rotated)?;
                if retry.len() > lines.len() {
                    lines = retry;
                }
                if lines.len() >= 3 {
                    break;
                }
            }
        }
        Ok(lines)
    }
}

fn recognize_oriented(sessions: &mut OcrSessions, rgb: &RgbImage) -> Result<Vec<OcrLine>, EngineError> {
    let boxes = detect(&mut sessions.det, rgb)?;
    let mut lines = Vec::new();
    for quad in boxes {
        let crop = crop_box(rgb, quad);
        if crop.width() < 4 || crop.height() < 4 {
            continue;
        }
        let fa_dict = sessions.fa_dict.clone();
        let latin_dict = sessions.latin_dict.clone();
        let fa = recognize_crop(&mut sessions.fa_rec, &fa_dict, &crop)?;
        let latin = recognize_crop(&mut sessions.latin_rec, &latin_dict, &crop)?;
        let restored = restore_logical_arabic(&fa.0);
        if std::env::var_os("RECEIPT_OCR_DEBUG").is_some() {
            eprintln!(
                "box {}x{}-{}x{} fa={:?}/{:.3} restored={:?} latin={:?}/{:.3}",
                quad.x0, quad.y0, quad.x1, quad.y1, fa.0, fa.1, restored, latin.0, latin.1
            );
        }
        let chosen = merge_recognitions((restored, fa.1), latin);
        let visual = crate::digits::read_runs(&crop);
        let repaired = crate::digits::merge_into_line(&chosen.0, &visual);
        if std::env::var_os("RECEIPT_OCR_DEBUG").is_some() {
            let visual_text: Vec<&str> = visual.iter().map(|run| run.text.as_str()).collect();
            eprintln!("  visual={visual_text:?} merged={repaired:?}");
        }
        let chosen = (repaired, chosen.1);
        if !chosen.0.trim().is_empty() {
            lines.push((quad, chosen));
        }
    }
    sort_reading_order(&mut lines);
    Ok(group_lines(lines))
}

fn mostly_vertical(boxes: &[Quad]) -> bool {
    if boxes.len() < 3 {
        return false;
    }
    let vertical = boxes.iter().filter(|quad| quad.y1.saturating_sub(quad.y0) > quad.x1.saturating_sub(quad.x0) * 3 / 2).count();
    vertical * 2 > boxes.len()
}

fn rotate_rgb(image: &RgbImage, turns: u32) -> RgbImage {
    match turns % 4 {
        1 => imageops::rotate90(image),
        2 => imageops::rotate180(image),
        3 => imageops::rotate270(image),
        _ => image.clone(),
    }
}

fn load_session(env: &Environment, path: &Path) -> Result<Session, EngineError> {
    Session::builder(env)
        .and_then(|mut builder| builder.commit_from_file(path))
        .map_err(|_| EngineError::OcrUnavailable)
}

fn load_dict(path: &Path) -> Result<Vec<String>, EngineError> {
    let raw = std::fs::read_to_string(path).map_err(|_| EngineError::OcrUnavailable)?;
    Ok(raw.lines().map(|line| line.to_string()).collect())
}

fn detect(session: &mut Session, image: &RgbImage) -> Result<Vec<Quad>, EngineError> {
    let (resized, scale_x, scale_y, pad_w, pad_h) = resize_for_det(image);
    let input = det_tensor(&resized);
    let outputs = session
        .run(ort::inputs![TensorRef::from_array_view(input.view()).map_err(|_| EngineError::OcrFailed)?])
        .map_err(|_| EngineError::OcrFailed)?;
    let array = outputs[0].try_extract_array::<f32>().map_err(|_| EngineError::OcrFailed)?;
    let view = array.view();
    let shape = view.shape();
    if std::env::var_os("RECEIPT_OCR_DEBUG").is_some() {
        eprintln!("det shape {shape:?} image {}x{}", image.width(), image.height());
    }
    let (height, width) = match shape {
        [1, 1, h, w] => (*h, *w),
        [1, h, w] => (*h, *w),
        _ => return Err(EngineError::OcrFailed),
    };
    let mut prob = vec![0f32; height * width];
    for y in 0..height {
        for x in 0..width {
            prob[y * width + x] = match shape.len() {
                4 => view[[0, 0, y, x]],
                _ => view[[0, y, x]],
            };
        }
    }
    let mut boxes = db_boxes(&prob, width, height);
    let map_scale_x = pad_w as f32 / width.max(1) as f32;
    let map_scale_y = pad_h as f32 / height.max(1) as f32;
    for quad in &mut boxes {
        quad.x0 = ((quad.x0 as f32 * map_scale_x) / scale_x.max(0.0001)).round() as u32;
        quad.x1 = ((quad.x1 as f32 * map_scale_x) / scale_x.max(0.0001)).round() as u32;
        quad.y0 = ((quad.y0 as f32 * map_scale_y) / scale_y.max(0.0001)).round() as u32;
        quad.y1 = ((quad.y1 as f32 * map_scale_y) / scale_y.max(0.0001)).round() as u32;
        quad.x0 = quad.x0.min(image.width().saturating_sub(1));
        quad.x1 = quad.x1.min(image.width());
        quad.y0 = quad.y0.min(image.height().saturating_sub(1));
        quad.y1 = quad.y1.min(image.height());
    }
    boxes.retain(|quad| quad.x1 > quad.x0 + 2 && quad.y1 > quad.y0 + 2);
    if std::env::var_os("RECEIPT_OCR_DEBUG").is_some() {
        eprintln!("det boxes {}", boxes.len());
        for quad in &boxes {
            eprintln!("  det {} {} {} {}", quad.x0, quad.y0, quad.x1, quad.y1);
        }
    }
    Ok(boxes)
}

fn resize_for_det(image: &RgbImage) -> (RgbImage, f32, f32, u32, u32) {
    let (width, height) = image.dimensions();
    let long = width.max(height).max(1);
    let scale = (DET_LONG as f32 / long as f32).min(1.0);
    let new_w = ((width as f32 * scale).round() as u32).max(32);
    let new_h = ((height as f32 * scale).round() as u32).max(32);
    let pad_w = ((new_w + 31) / 32) * 32;
    let pad_h = ((new_h + 31) / 32) * 32;
    let resized = imageops::resize(image, new_w, new_h, imageops::FilterType::Triangle);
    let mut canvas = RgbImage::from_pixel(pad_w, pad_h, image::Rgb([0, 0, 0]));
    imageops::overlay(&mut canvas, &resized, 0, 0);
    (canvas, new_w as f32 / width as f32, new_h as f32 / height as f32, pad_w, pad_h)
}

fn det_tensor(image: &RgbImage) -> Array4<f32> {
    let (width, height) = image.dimensions();
    let mut tensor = Array4::<f32>::zeros((1, 3, height as usize, width as usize));
    let mean = [0.485, 0.456, 0.406];
    let std = [0.229, 0.224, 0.225];
    for y in 0..height {
        for x in 0..width {
            let pixel = image.get_pixel(x, y).0;
            // PaddleOCR det uses BGR.
            let bgr = [pixel[2], pixel[1], pixel[0]];
            for c in 0..3 {
                tensor[[0, c, y as usize, x as usize]] = (bgr[c] as f32 / 255.0 - mean[c]) / std[c];
            }
        }
    }
    tensor
}

fn db_boxes(prob: &[f32], width: usize, height: usize) -> Vec<Quad> {
    let mut visited = vec![false; prob.len()];
    let mut boxes = Vec::new();
    for y in 0..height {
        for x in 0..width {
            let idx = y * width + x;
            if visited[idx] || prob[idx] < 0.3 {
                continue;
            }
            let mut stack = vec![(x, y)];
            visited[idx] = true;
            let mut min_x = x;
            let mut max_x = x;
            let mut min_y = y;
            let mut max_y = y;
            let mut sum = 0f32;
            let mut count = 0usize;
            while let Some((cx, cy)) = stack.pop() {
                sum += prob[cy * width + cx];
                count += 1;
                min_x = min_x.min(cx);
                max_x = max_x.max(cx);
                min_y = min_y.min(cy);
                max_y = max_y.max(cy);
                for (nx, ny) in neighbors(cx, cy, width, height) {
                    let nidx = ny * width + nx;
                    if !visited[nidx] && prob[nidx] >= 0.3 {
                        visited[nidx] = true;
                        stack.push((nx, ny));
                    }
                }
            }
            if count < 12 {
                continue;
            }
            let score = sum / count as f32;
            if score < 0.6 {
                continue;
            }
            let pad_x = (((max_x - min_x + 1) as f32) * 0.15).round() as usize;
            let pad_y = (((max_y - min_y + 1) as f32) * 0.2).round() as usize;
            boxes.push(Quad {
                x0: min_x.saturating_sub(pad_x) as u32,
                y0: min_y.saturating_sub(pad_y) as u32,
                x1: (max_x + pad_x + 1).min(width) as u32,
                y1: (max_y + pad_y + 1).min(height) as u32,
            });
        }
    }
    boxes
}

fn neighbors(x: usize, y: usize, width: usize, height: usize) -> Vec<(usize, usize)> {
    let mut out = Vec::with_capacity(4);
    if x > 0 { out.push((x - 1, y)); }
    if y > 0 { out.push((x, y - 1)); }
    if x + 1 < width { out.push((x + 1, y)); }
    if y + 1 < height { out.push((x, y + 1)); }
    out
}

fn crop_box(image: &RgbImage, quad: Quad) -> RgbImage {
    let x = quad.x0.min(image.width().saturating_sub(1));
    let y = quad.y0.min(image.height().saturating_sub(1));
    let w = quad.x1.saturating_sub(x).max(1).min(image.width() - x);
    let h = quad.y1.saturating_sub(y).max(1).min(image.height() - y);
    imageops::crop_imm(image, x, y, w, h).to_image()
}

fn recognize_crop(session: &mut Session, dict: &[String], crop: &RgbImage) -> Result<(String, f32), EngineError> {
    let input = rec_tensor(crop);
    let outputs = session
        .run(ort::inputs![TensorRef::from_array_view(input.view()).map_err(|_| EngineError::OcrFailed)?])
        .map_err(|_| EngineError::OcrFailed)?;
    let array = outputs[0].try_extract_array::<f32>().map_err(|_| EngineError::OcrFailed)?;
    let view = array.view();
    let shape = view.shape();
    let (steps, classes) = match shape {
        [1, t, c] => (*t, *c),
        [t, c] => (*t, *c),
        _ => return Err(EngineError::OcrFailed),
    };
    if std::env::var_os("RECEIPT_OCR_DEBUG").is_some() {
        let mut preview = Vec::new();
        for t in 0..steps.min(12) {
            let mut best_i = 0usize;
            let mut best_v = f32::MIN;
            for c in 0..classes {
                let value = if shape.len() == 3 { view[[0, t, c]] } else { view[[t, c]] };
                if value > best_v {
                    best_v = value;
                    best_i = c;
                }
            }
            preview.push(format!("{best_i}:{best_v:.2}"));
        }
        eprintln!("rec shape {shape:?} dict {} preview {}", dict.len(), preview.join(","));
    }
    let mut text = String::new();
    let mut conf_sum = 0f32;
    let mut conf_n = 0usize;
    let mut prev = 0usize;
    let mut logits = vec![0f32; classes];
    for t in 0..steps {
        for c in 0..classes {
            logits[c] = if shape.len() == 3 { view[[0, t, c]] } else { view[[t, c]] };
        }
        let probs = if logits.iter().any(|value| *value < 0.0 || *value > 1.01) {
            softmax(&logits)
        } else {
            logits.clone()
        };
        let mut best_i = 0usize;
        let mut best_v = f32::MIN;
        for (index, value) in probs.iter().copied().enumerate() {
            if value > best_v {
                best_v = value;
                best_i = index;
            }
        }
        if best_i != 0 && best_i != prev {
            if let Some(ch) = dict.get(best_i - 1) {
                text.push_str(ch);
                conf_sum += best_v;
                conf_n += 1;
            } else if best_i == dict.len() + 1 {
                text.push(' ');
                conf_sum += best_v;
                conf_n += 1;
            }
        }
        prev = best_i;
    }
    let confidence = if conf_n == 0 { 0.0 } else { conf_sum / conf_n as f32 };
    if std::env::var_os("RECEIPT_OCR_DEBUG").is_some() {
        eprintln!("  decoded {:?} conf {:.3} chars {}", text, confidence, conf_n);
    }
    Ok((text, confidence))
}

fn softmax(values: &[f32]) -> Vec<f32> {
    let max = values.iter().copied().fold(f32::NEG_INFINITY, f32::max);
    let mut exp: Vec<f32> = values.iter().map(|value| (value - max).exp()).collect();
    let sum: f32 = exp.iter().sum::<f32>().max(1e-12);
    for value in &mut exp {
        *value /= sum;
    }
    exp
}

fn rec_tensor(crop: &RgbImage) -> Array4<f32> {
    let (width, height) = crop.dimensions();
    let ratio = width as f32 / height.max(1) as f32;
    let resized_w = ((REC_HEIGHT as f32 * ratio).ceil() as u32).clamp(8, REC_MAX_WIDTH);
    let canvas_w = resized_w.max(320).min(REC_MAX_WIDTH);
    let resized = imageops::resize(crop, resized_w, REC_HEIGHT, imageops::FilterType::Triangle);
    // PaddleOCR pads the unused right side with zeros after normalization.
    let mut tensor = Array4::<f32>::zeros((1, 3, REC_HEIGHT as usize, canvas_w as usize));
    for y in 0..REC_HEIGHT {
        for x in 0..resized_w {
            let pixel = resized.get_pixel(x, y).0;
            let bgr = [pixel[2], pixel[1], pixel[0]];
            for c in 0..3 {
                tensor[[0, c, y as usize, x as usize]] = (bgr[c] as f32 / 255.0 - 0.5) / 0.5;
            }
        }
    }
    tensor
}

fn is_arabic_letter(ch: char) -> bool {
    ('\u{0600}'..='\u{06FF}').contains(&ch) && !('۰'..='۹').contains(&ch) && !('٠'..='٩').contains(&ch)
}

fn is_digit_char(ch: char) -> bool {
    ch.is_ascii_digit() || ('۰'..='۹').contains(&ch) || ('٠'..='٩').contains(&ch)
}

fn is_ltr_run_char(ch: char) -> bool {
    is_digit_char(ch) || ch.is_ascii_alphanumeric() || matches!(ch, ',' | '.' | '٬' | '،' | '/' | ':' | '-')
}

fn restore_visual_rtl(text: &str) -> String {
    // CTC reads the crop left-to-right. Reverse the string, then restore LTR runs
    // such as amounts, dates, and Latin tracking codes.
    let mut reversed: Vec<char> = text.chars().rev().collect();
    let mut index = 0;
    while index < reversed.len() {
        if is_ltr_run_char(reversed[index]) {
            let start = index;
            index += 1;
            while index < reversed.len() && is_ltr_run_char(reversed[index]) {
                index += 1;
            }
            reversed[start..index].reverse();
        } else {
            index += 1;
        }
    }
    reversed.into_iter().collect()
}

fn restore_logical_arabic(text: &str) -> String {
    let arabic = text.chars().filter(|ch| is_arabic_letter(*ch)).count();
    if arabic < 2 {
        text.to_string()
    } else {
        restore_visual_rtl(text)
    }
}

fn sort_reading_order(lines: &mut [(Quad, (String, f32))]) {
    lines.sort_by_key(|(quad, _)| quad.y0 / 12);
    let mut start = 0;
    while start < lines.len() {
        let band = lines[start].0.y0 / 12;
        let mut end = start + 1;
        while end < lines.len() && lines[end].0.y0 / 12 == band {
            end += 1;
        }
        let arabic = lines[start..end]
            .iter()
            .map(|(_, (text, _))| text.chars().filter(|ch| is_arabic_letter(*ch)).count())
            .sum::<usize>();
        let latin = lines[start..end]
            .iter()
            .map(|(_, (text, _))| text.chars().filter(|ch| ch.is_ascii_alphabetic()).count())
            .sum::<usize>();
        if arabic >= latin {
            lines[start..end].sort_by_key(|(quad, _)| std::cmp::Reverse(quad.x0));
        } else {
            lines[start..end].sort_by_key(|(quad, _)| quad.x0);
        }
        start = end;
    }
}

fn digit_count(text: &str) -> usize {
    text.chars().filter(|ch| is_digit_char(*ch)).count()
}

fn looks_like_clock(text: &str) -> bool {
    let latin: String = text.chars().map(|ch| match ch {
        '۰'..='۹' => char::from_u32('0' as u32 + (ch as u32 - '۰' as u32)).unwrap_or(ch),
        other => other,
    }).collect();
    latin.contains(':') && digit_count(&latin) >= 3 && digit_count(&latin) <= 6
}

fn merge_recognitions(fa: (String, f32), latin: (String, f32)) -> (String, f32) {
    let arabic = fa.0.chars().filter(|ch| is_arabic_letter(*ch)).count();
    let latin_digits = if looks_like_clock(&latin.0) {
        latin.0.trim().to_string()
    } else if arabic >= 2 && digit_count(&latin.0) >= 3 {
        restore_visual_rtl(latin.0.trim())
    } else {
        latin.0.trim().to_string()
    };
    if arabic >= 2 && digit_count(&latin_digits) >= 3 && digit_count(&latin_digits) > digit_count(&fa.0) {
        let merged = format!("{} {}", fa.0.trim(), latin_digits);
        return (merged, fa.1.max(latin.1));
    }
    pick_script(fa, (latin_digits, latin.1))
}

fn pick_script(fa: (String, f32), latin: (String, f32)) -> (String, f32) {
    let fa_digits = fa.0.chars().filter(|ch| ch.is_ascii_digit() || ('۰'..='۹').contains(ch)).count();
    let latin_letters = latin.0.chars().filter(|ch| ch.is_ascii_alphabetic()).count();
    let fa_letters = fa.0.chars().filter(|ch| ('\u{0600}'..='\u{06FF}').contains(ch)).count();
    if fa_letters >= 2 && fa.1 + 0.05 >= latin.1 {
        fa
    } else if latin_letters + fa_digits >= 3 && latin.1 > fa.1 {
        latin
    } else if fa.1 >= latin.1 {
        fa
    } else {
        latin
    }
}

fn group_lines(items: Vec<(Quad, (String, f32))>) -> Vec<OcrLine> {
    let mut lines: Vec<OcrLine> = Vec::new();
    let mut current_y = None;
    let mut current_text = String::new();
    let mut current_conf = 0f32;
    let mut current_n = 0usize;
    for (quad, (text, conf)) in items {
        if current_y.is_some_and(|y| quad.y0.abs_diff(y) > 14) {
            if !current_text.trim().is_empty() {
                lines.push(OcrLine {
                    text: current_text.trim().to_string(),
                    confidence: current_conf / current_n.max(1) as f32,
                });
            }
            current_text.clear();
            current_conf = 0.0;
            current_n = 0;
        }
        if !current_text.is_empty() {
            current_text.push(' ');
        }
        current_text.push_str(text.trim());
        current_conf += conf;
        current_n += 1;
        current_y = Some(quad.y0);
    }
    if !current_text.trim().is_empty() {
        lines.push(OcrLine {
            text: current_text.trim().to_string(),
            confidence: current_conf / current_n.max(1) as f32,
        });
    }
    lines
}

pub fn default_models_dir() -> PathBuf {
    std::env::var_os("RECEIPT_MODELS_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("models"))
}

#[cfg(test)]
mod tests {
    use super::restore_logical_arabic;

    #[test]
    fn restores_reversed_persian_ocr() {
        assert_eq!(restore_logical_arabic("تلم كناب"), "بانك ملت");
        assert_eq!(restore_logical_arabic("1405/09/29:خيرات"), "تاريخ1405/09/29:");
        assert_eq!(restore_logical_arabic("1234********6104:تراک"), "کارت6104:********1234");
    }
}
