use image::{DynamicImage, GenericImageView, GrayImage};

use crate::types::QualityReport;

const MIN_SIDE: u32 = 240;
const MIN_BLUR: f32 = 18.0;
const MIN_BRIGHTNESS: f32 = 28.0;
const MAX_BRIGHTNESS: f32 = 253.0;
const MIN_CONTRAST: f32 = 12.0;
const WASHED_BRIGHTNESS: f32 = 246.0;
const WASHED_CONTRAST: f32 = 10.0;

pub fn assess(image: &DynamicImage) -> QualityReport {
    let (width, height) = image.dimensions();
    let gray = image.to_luma8();
    let brightness = mean(&gray);
    let contrast = stddev(&gray, brightness);
    let blur = laplacian_variance(&gray);
    let mut reasons = Vec::new();
    if width.min(height) < MIN_SIDE {
        reasons.push("too_small".into());
    }
    if blur < MIN_BLUR {
        reasons.push("blurry".into());
    }
    if brightness < MIN_BRIGHTNESS {
        reasons.push("too_dark".into());
    }
    if brightness > MAX_BRIGHTNESS {
        reasons.push("too_bright".into());
    }
    if contrast < MIN_CONTRAST {
        reasons.push("low_contrast".into());
    }
    if brightness > WASHED_BRIGHTNESS && contrast < WASHED_CONTRAST {
        reasons.push("washed_out".into());
    }
    QualityReport {
        width,
        height,
        blur,
        brightness,
        contrast,
        accepted: reasons.is_empty(),
        reasons,
    }
}

fn mean(image: &GrayImage) -> f32 {
    let mut sum = 0u64;
    for pixel in image.pixels() {
        sum += pixel.0[0] as u64;
    }
    sum as f32 / (image.width() * image.height()).max(1) as f32
}

fn stddev(image: &GrayImage, mean: f32) -> f32 {
    let mut sum = 0f32;
    for pixel in image.pixels() {
        let delta = pixel.0[0] as f32 - mean;
        sum += delta * delta;
    }
    (sum / (image.width() * image.height()).max(1) as f32).sqrt()
}

fn laplacian_variance(image: &GrayImage) -> f32 {
    let width = image.width() as i32;
    let height = image.height() as i32;
    if width < 3 || height < 3 {
        return 0.0;
    }
    let mut values = Vec::with_capacity(((width - 2) * (height - 2)) as usize);
    for y in 1..height - 1 {
        for x in 1..width - 1 {
            let c = image.get_pixel(x as u32, y as u32).0[0] as f32;
            let lap = -4.0 * c
                + image.get_pixel((x - 1) as u32, y as u32).0[0] as f32
                + image.get_pixel((x + 1) as u32, y as u32).0[0] as f32
                + image.get_pixel(x as u32, (y - 1) as u32).0[0] as f32
                + image.get_pixel(x as u32, (y + 1) as u32).0[0] as f32;
            values.push(lap);
        }
    }
    let mean = values.iter().sum::<f32>() / values.len() as f32;
    values.iter().map(|value| {
        let delta = value - mean;
        delta * delta
    }).sum::<f32>() / values.len() as f32
}

#[cfg(test)]
mod tests {
    use super::*;
    use image::{Rgb, RgbImage};

    #[test]
    fn rejects_tiny_blank_images() {
        let image = DynamicImage::ImageRgb8(RgbImage::from_pixel(80, 80, Rgb([250, 250, 250])));
        let report = assess(&image);
        assert!(!report.accepted);
        assert!(report.reasons.iter().any(|reason| reason == "too_small"));
    }

    #[test]
    fn accepts_white_receipt_with_dark_text() {
        let mut image = RgbImage::from_pixel(640, 900, Rgb([252, 252, 252]));
        for y in 80..820 {
            for x in 60..580 {
                if y % 48 < 10 {
                    image.put_pixel(x, y, Rgb([20, 20, 20]));
                }
            }
        }
        let report = assess(&DynamicImage::ImageRgb8(image));
        assert!(report.accepted, "{report:?}");
        assert!(report.brightness > 200.0);
        assert!(report.contrast >= MIN_CONTRAST);
    }
}
