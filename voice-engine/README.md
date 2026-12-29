# Dakhl voice engine

Hosted whisper.cpp server used by `/api/voice/transcribe`. It accepts mono
16 kHz WAV through the frontend proxy, checks `VOICE_ENGINE_TOKEN` when set,
and forwards `/inference` to whisper.cpp with the quantized `base-persian-q8_0`
fine-tuned Persian model. The base-size model keeps recordings within the
container's CPU and timeout budget while preserving Persian amounts and bank names.

Health: `GET /health`

The frontend route sends `Authorization: Bearer $VOICE_ENGINE_TOKEN`. Set the
same secret on both Vercel projects. The audio is not stored or logged.
