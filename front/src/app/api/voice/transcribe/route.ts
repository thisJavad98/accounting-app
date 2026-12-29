import { validVoiceWav } from "@/lib/voice-audio";

const headers = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  const size = Number(request.headers.get("content-length"));
  if (size > 2_000_000) return new Response(null, { status: 413 });
  if (!size || request.headers.get("content-type") !== "audio/wav") return new Response(null, { status: 400 });
  const bytes = await request.arrayBuffer();
  if (!validVoiceWav(bytes)) return new Response(null, { status: 400 });

  const body = new FormData();
  body.set("file", new Blob([bytes], { type: "audio/wav" }), "voice.wav");
  body.set("language", "fa");
  body.set("response_format", "verbose_json");
  body.set("temperature", "0");
  try {
    const engine = process.env.VOICE_ENGINE_URL || "http://127.0.0.1:8788";
    const token = process.env.VOICE_ENGINE_TOKEN;
    const result = await fetch(new URL("/inference", engine), {
      method: "POST", body, cache: "no-store",
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(240_000)]),
    });
    if (!result.ok) throw new Error();
    const data = await result.json();
    if (typeof data.text !== "string" || data.text.length > 4000) throw new Error();
    const uncertain = data.segments?.some((part: { avg_logprob: number; no_speech_prob: number }) =>
      part.avg_logprob < -0.8 || part.no_speech_prob > 0.6);
    return Response.json({ text: data.text.trim(), uncertain }, { headers });
  } catch {
    return Response.json({ error: "unavailable" }, { status: 503, headers });
  }
}
