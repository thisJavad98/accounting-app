use image::DynamicImage;
use sha2::{Digest, Sha256};

use crate::error::EngineError;
use crate::extract::extract_from_text;
use crate::ocr::OcrEngine;
use crate::quality::assess;
use crate::types::{ExtractResponse, ReceiptStatus};
use crate::validate::cross_check;

pub const MAX_IMAGE_BYTES: usize = 8 * 1024 * 1024;

pub fn extract_from_image(bytes: &[u8], ocr: Option<&OcrEngine>) -> Result<ExtractResponse, EngineError> {
    if bytes.len() > MAX_IMAGE_BYTES {
        return Err(EngineError::TooLarge);
    }
    if !looks_like_image(bytes) {
        return Err(EngineError::UnsupportedType);
    }
    let image = image::load_from_memory(bytes).map_err(|_| EngineError::Decode)?;
    extract_from_decoded(bytes, image, ocr)
}

pub fn extract_from_decoded(
    bytes: &[u8],
    image: DynamicImage,
    ocr: Option<&OcrEngine>,
) -> Result<ExtractResponse, EngineError> {
    let quality = assess(&image);
    let hash = hex_sha256(bytes);
    if !quality.accepted {
        let mut response = ExtractResponse::empty(ReceiptStatus::LowQuality);
        response.quality = Some(quality.clone());
        response.warnings.extend(quality.reasons);
        response.image_sha256 = Some(hash);
        return Ok(response);
    }
    let ocr = ocr.ok_or(EngineError::OcrUnavailable)?;
    let lines = ocr.recognize(&image)?;
    let text = lines.iter().map(|line| line.text.as_str()).collect::<Vec<_>>().join("\n");
    let mut response = extract_from_text(&text, lines);
    response.quality = Some(quality);
    response.image_sha256 = Some(hash);
    if response.lines.is_empty() {
        response.status = ReceiptStatus::Unreadable;
        response.warnings.push("no_text".into());
    }
    cross_check(&mut response);
    Ok(response)
}

pub fn extract_from_plain_text(text: &str) -> ExtractResponse {
    let mut response = extract_from_text(text, Vec::new());
    cross_check(&mut response);
    response
}

fn looks_like_image(bytes: &[u8]) -> bool {
    bytes.starts_with(&[0xFF, 0xD8, 0xFF])
        || bytes.starts_with(&[0x89, b'P', b'N', b'G'])
        || (bytes.len() > 12 && &bytes[0..4] == b"RIFF" && &bytes[8..12] == b"WEBP")
}

fn hex_sha256(bytes: &[u8]) -> String {
    let digest = Sha256::digest(bytes);
    digest.iter().map(|byte| format!("{byte:02x}")).collect()
}
