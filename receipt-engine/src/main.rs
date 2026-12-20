use std::net::SocketAddr;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::Instant;

use axum::extract::{DefaultBodyLimit, Multipart, State};
use axum::http::{HeaderMap, StatusCode};
use axum::response::IntoResponse;
use axum::routing::{get, post};
use axum::{Json, Router};
use clap::{Parser, Subcommand};
use receipt_engine::error::EngineError;
use receipt_engine::ocr::{default_models_dir, OcrEngine};
use receipt_engine::pipeline::{extract_from_image, extract_from_plain_text, MAX_IMAGE_BYTES};
use serde::Serialize;
use tower_http::limit::RequestBodyLimitLayer;
use tracing::{info, warn};

#[derive(Parser)]
#[command(name = "receipt-engine", about = "Independent receipt OCR engine")]
struct Cli {
    #[command(subcommand)]
    command: Option<Command>,
}

#[derive(Subcommand)]
enum Command {
    Serve {
        #[arg(long)]
        bind: Option<String>,
    },
    Extract {
        #[arg(long)]
        image: Option<PathBuf>,
        #[arg(long)]
        text_file: Option<PathBuf>,
    },
}

#[derive(Clone)]
struct AppState {
    ocr: Option<Arc<OcrEngine>>,
}

#[derive(Serialize)]
struct Health {
    ok: bool,
    ocr: bool,
}

fn init_runtime() {
    // Keep CLI JSON on stdout. OCR text is never logged.
    let _ = std::env::set_var("ORT_LOGGING_LEVEL", "3");
    let _ = std::env::set_var("ORT_LOG_SEVERITY_LEVEL", "3");
    tracing_subscriber::fmt()
        .with_writer(std::io::stderr)
        .with_env_filter(tracing_subscriber::EnvFilter::from_default_env().add_directive("info".parse().unwrap()))
        .with_target(false)
        .init();
}

#[tokio::main]
async fn main() {
    init_runtime();

    let cli = Cli::parse();
    match cli.command.unwrap_or(Command::Serve { bind: None }) {
        Command::Serve { bind } => serve(&resolve_bind(bind)).await,
        Command::Extract { image, text_file } => extract_cli(image, text_file),
    }
}

async fn serve(bind: &str) {
    let models = default_models_dir();
    let ocr = if OcrEngine::models_present(&models) {
        match OcrEngine::load(&models) {
            Ok(engine) => {
                info!("ocr models loaded");
                Some(Arc::new(engine))
            }
            Err(_) => {
                warn!("ocr models could not be loaded");
                None
            }
        }
    } else {
        warn!("ocr models are missing");
        None
    };
    let state = AppState { ocr };
    let app = Router::new()
        .route("/health", get(health))
        .route("/v1/receipts/extract", post(extract))
        .layer(DefaultBodyLimit::max(MAX_IMAGE_BYTES + 1024 * 64))
        .layer(RequestBodyLimitLayer::new(MAX_IMAGE_BYTES + 1024 * 64))
        .with_state(state);
    let addr: SocketAddr = bind.parse().expect("invalid bind address");
    info!("receipt engine listening");
    let listener = tokio::net::TcpListener::bind(addr).await.expect("bind failed");
    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown_signal())
        .await
        .expect("server failed");
}

fn resolve_bind(bind: Option<String>) -> String {
    if let Some(bind) = bind.filter(|value| !value.is_empty()) {
        return bind;
    }
    if let Ok(port) = std::env::var("PORT") {
        if !port.is_empty() {
            return format!("0.0.0.0:{port}");
        }
    }
    "127.0.0.1:8787".into()
}

fn request_authorized(headers: &HeaderMap) -> bool {
    let Ok(expected) = std::env::var("RECEIPT_ENGINE_TOKEN") else {
        return true;
    };
    if expected.is_empty() {
        return true;
    }
    headers
        .get(axum::http::header::AUTHORIZATION)
        .and_then(|value| value.to_str().ok())
        .is_some_and(|value| value == format!("Bearer {expected}"))
}

async fn shutdown_signal() {
    let mut terminate = tokio::signal::unix::signal(tokio::signal::unix::SignalKind::terminate())
        .expect("install SIGTERM handler");
    terminate.recv().await;
}

async fn health(State(state): State<AppState>) -> Json<Health> {
    Json(Health { ok: true, ocr: state.ocr.is_some() })
}

async fn extract(State(state): State<AppState>, headers: HeaderMap, mut multipart: Multipart) -> impl IntoResponse {
    if !request_authorized(&headers) {
        return error_response(EngineError::Unauthorized);
    }
    let started = Instant::now();
    let request_id = uuid::Uuid::new_v4();
    let mut image = None;
    while let Ok(Some(field)) = multipart.next_field().await {
        if field.name() == Some("image") || field.file_name().is_some() {
            match field.bytes().await {
                Ok(bytes) => image = Some(bytes.to_vec()),
                Err(_) => return error_response(EngineError::InvalidRequest),
            }
        }
    }
    let Some(bytes) = image else {
        return error_response(EngineError::InvalidRequest);
    };
    match extract_from_image(&bytes, state.ocr.as_deref()) {
        Ok(result) => {
            info!(
                request_id = %request_id,
                status = ?result.status,
                document = ?result.document_type,
                elapsed_ms = started.elapsed().as_millis() as u64,
                "extract complete"
            );
            (StatusCode::OK, Json(result)).into_response()
        }
        Err(error) => {
            warn!(request_id = %request_id, code = error.body().error, "extract failed");
            error_response(error)
        }
    }
}

fn extract_cli(image: Option<PathBuf>, text_file: Option<PathBuf>) {
    if let Some(path) = text_file {
        let text = std::fs::read_to_string(path).expect("text file");
        println!("{}", serde_json::to_string_pretty(&extract_from_plain_text(&text)).unwrap());
        return;
    }
    let Some(path) = image else {
        eprintln!("provide --image or --text-file");
        std::process::exit(2);
    };
    let bytes = std::fs::read(path).expect("image file");
    let models = default_models_dir();
    let ocr = OcrEngine::load(&models).ok();
    match extract_from_image(&bytes, ocr.as_ref()) {
        Ok(result) => println!("{}", serde_json::to_string_pretty(&result).unwrap()),
        Err(error) => {
            eprintln!("{}", error.body().error);
            std::process::exit(1);
        }
    }
}

fn error_response(error: EngineError) -> axum::response::Response {
    (error.status(), Json(error.body())).into_response()
}
