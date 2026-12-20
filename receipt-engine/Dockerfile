FROM rust:1.92-trixie AS build
WORKDIR /app
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl python3 \
    && rm -rf /var/lib/apt/lists/*
COPY Cargo.toml Cargo.lock ./
COPY src ./src
COPY tests ./tests
COPY fixtures ./fixtures
COPY scripts ./scripts
COPY models ./models
RUN python3 scripts/download-models.py
RUN cargo build --release --locked

FROM debian:trixie-slim
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates libstdc++6 libgomp1 \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --system --uid 10001 --home /app --shell /usr/sbin/nologin receipt
WORKDIR /app
COPY --from=build /app/target/release/receipt-engine /usr/local/bin/receipt-engine
COPY --from=build /app/models /app/models
ENV PORT=80
ENV RECEIPT_MODELS_DIR=/app/models
ENV RUST_LOG=info
USER receipt
EXPOSE 80
CMD ["receipt-engine", "serve"]
