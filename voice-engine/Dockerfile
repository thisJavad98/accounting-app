FROM debian:bookworm-slim AS build
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates git cmake build-essential \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /src
RUN git clone --depth 1 --branch v1.9.6 https://github.com/ggml-org/whisper.cpp.git .
RUN cmake -B build -DCMAKE_BUILD_TYPE=Release \
      -DBUILD_SHARED_LIBS=OFF \
      -DWHISPER_BUILD_TESTS=OFF -DWHISPER_BUILD_EXAMPLES=ON -DGGML_NATIVE=OFF \
    && cmake --build build --config Release --target whisper-server -j 4

FROM node:22-bookworm-slim
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl libgomp1 \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --system --uid 10001 --user-group --home-dir /app --shell /usr/sbin/nologin dakhl
WORKDIR /app
COPY --from=build /src/build/bin/whisper-server /usr/local/bin/whisper-server
RUN curl -fL --retry 3 --silent --show-error \
      -o /app/model.bin \
      https://huggingface.co/armantee/whisper-base-persian-ggml/resolve/main/ggml-base-persian-q8_0.bin \
    && echo "a8bcb0746be5c9741ba8d1c87c89cccb6fa1452e7878275071f5165a7c43f4a7  /app/model.bin" | sha256sum -c -
COPY server.mjs /app/server.mjs
ENV PORT=80
ENV VOICE_MODEL=/app/model.bin
ENV WHISPER_PORT=8788
ENV WHISPER_THREADS=1
USER dakhl
EXPOSE 80
CMD ["node", "/app/server.mjs"]
