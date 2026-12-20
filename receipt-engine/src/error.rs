use axum::http::StatusCode;
use serde::Serialize;

#[derive(Debug, thiserror::Error)]
pub enum EngineError {
    #[error("image is too large")]
    TooLarge,
    #[error("unsupported image type")]
    UnsupportedType,
    #[error("image could not be decoded")]
    Decode,
    #[error("ocr models are not loaded")]
    OcrUnavailable,
    #[error("ocr failed")]
    OcrFailed,
    #[error("invalid request")]
    InvalidRequest,
    #[error("unauthorized")]
    Unauthorized,
}

#[derive(Serialize)]
pub struct ErrorBody {
    pub error: &'static str,
    pub message: &'static str,
}

impl EngineError {
    pub fn status(&self) -> StatusCode {
        match self {
            Self::TooLarge => StatusCode::PAYLOAD_TOO_LARGE,
            Self::UnsupportedType | Self::Decode | Self::InvalidRequest => StatusCode::BAD_REQUEST,
            Self::OcrUnavailable => StatusCode::SERVICE_UNAVAILABLE,
            Self::OcrFailed => StatusCode::UNPROCESSABLE_ENTITY,
            Self::Unauthorized => StatusCode::UNAUTHORIZED,
        }
    }

    pub fn body(&self) -> ErrorBody {
        match self {
            Self::TooLarge => ErrorBody { error: "too_large", message: "Image exceeds the size limit." },
            Self::UnsupportedType => ErrorBody { error: "unsupported_type", message: "Use a JPEG, PNG, or WebP image." },
            Self::Decode => ErrorBody { error: "decode", message: "The image could not be read." },
            Self::OcrUnavailable => ErrorBody { error: "ocr_unavailable", message: "OCR models are not loaded." },
            Self::OcrFailed => ErrorBody { error: "ocr_failed", message: "Text could not be read from the image." },
            Self::InvalidRequest => ErrorBody { error: "invalid_request", message: "The request is missing an image." },
            Self::Unauthorized => ErrorBody { error: "unauthorized", message: "A valid engine token is required." },
        }
    }
}
