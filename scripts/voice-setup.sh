#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mkdir -p .voice
if [ ! -d .voice/whisper.cpp ]; then
  git clone --depth 1 --branch v1.9.6 https://github.com/ggml-org/whisper.cpp.git .voice/whisper.cpp
fi
if ! command -v cmake >/dev/null; then
  if [ ! -x .voice/tools/cmake/data/bin/cmake ]; then
    python3 -m pip install --target .voice/tools cmake
  fi
  export PATH="$PWD/.voice/tools/cmake/data/bin:$PATH"
fi
cmake -S .voice/whisper.cpp -B .voice/build -DCMAKE_BUILD_TYPE=Release -DWHISPER_BUILD_TESTS=OFF -DGGML_NATIVE=OFF
cmake --build .voice/build --config Release --target whisper-server -j 4
model=.voice/ggml-large-v3.bin
if [ ! -f "$model" ]; then
  curl -fL --retry 3 -o "$model.part" https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-large-v3.bin
  echo "ad82bf6a9043ceed055076d0fd39f5f186ff8062  $model.part" | shasum -c -
  mv "$model.part" "$model"
fi
