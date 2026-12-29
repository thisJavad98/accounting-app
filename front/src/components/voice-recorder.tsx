"use client";

import { Microphone, Stop } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { localizeDigits } from "@/lib/format";
import { VOICE_SECONDS, voiceWav } from "@/lib/voice-audio";
import { useStore } from "./store";
import { primaryButton } from "./ui";

type Phase = "idle" | "permission" | "recording" | "processing";

export function VoiceRecorder({ onText }: { onText: (text: string, uncertain: boolean, audio: Blob) => void }) {
  const { settings } = useStore();
  const fa = settings.locale === "fa";
  const [phase, setPhase] = useState<Phase>("idle");
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState("");
  const session = useRef<AbortController | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);

  useEffect(() => () => session.current?.abort(), []);

  async function transcribe(blob: Blob, signal: AbortSignal) {
    setPhase("processing");
    try {
      const wav = await voiceWav(blob);
      if (signal.aborted) return;
      if (!wav) {
        setError(fa ? "صدایی شنیده نشد. کمی نزدیک‌تر به میکروفون صحبت کنید." : "No speech heard. Try moving closer to the microphone.");
        return;
      }
      const result = await fetch("/api/voice/transcribe", {
        method: "POST", body: wav, signal: AbortSignal.any([signal, AbortSignal.timeout(55_000)]),
      });
      if (!result.ok) throw new Error();
      const { text, uncertain } = await result.json();
      if (!signal.aborted) onText(text, !!uncertain, wav);
    } catch {
      if (!signal.aborted) setError(fa ? "تبدیل صدا به متن انجام نشد. دوباره ضبط کنید یا متن را بنویسید." : "Couldn’t transcribe. Record again or type your expenses.");
    } finally {
      if (!signal.aborted) setPhase("idle");
    }
  }

  async function start() {
    setError("");
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError(fa ? "ضبط صدا در این مرورگر در دسترس نیست. از اتصال امن یا ورود متن استفاده کنید." : "Recording unavailable. Use a secure browser connection or enter text.");
      return;
    }
    const controller = new AbortController();
    session.current = controller;
    const { signal } = controller;
    setPhase("permission");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, noiseSuppression: true } });
      const release = () => stream.getTracks().forEach((track) => track.stop());
      if (signal.aborted) return release();
      signal.addEventListener("abort", release, { once: true });
      const mic = new MediaRecorder(stream);
      recorder.current = mic;
      const chunks: Blob[] = [];
      mic.ondataavailable = ({ data }) => chunks.push(data);
      mic.onerror = () => {
        controller.abort();
        setPhase("idle");
        setError(fa ? "ضبط صدا قطع شد. دوباره تلاش کنید." : "Recording interrupted. Try again.");
      };
      mic.onstop = () => {
        clearInterval(timer);
        release();
        if (!signal.aborted) void transcribe(new Blob(chunks, { type: mic.mimeType }), signal);
      };
      mic.start();
      setSeconds(0);
      setPhase("recording");
      const started = Date.now();
      const timer = setInterval(() => {
        const elapsed = Math.floor((Date.now() - started) / 1000);
        setSeconds(elapsed);
        if (elapsed >= VOICE_SECONDS && mic.state === "recording") mic.stop();
      }, 250);
      signal.addEventListener("abort", () => {
        clearInterval(timer);
        if (mic.state === "recording") mic.stop();
      }, { once: true });
    } catch {
      if (signal.aborted) return;
      controller.abort();
      setPhase("idle");
      setError(fa ? "میکروفون در دسترس نیست. دسترسی را در مرورگر بررسی کنید یا متن را بنویسید." : "Check microphone permissions or enter text.");
    }
  }

  const recording = phase === "recording";
  const Icon = recording ? Stop : Microphone;
  return (
    <div className="space-y-3">
      <p className="rounded-2xl bg-sunken p-4 text-sm leading-7" dir="rtl" lang="fa">
        «ناهار صد و پنجاه هزار تومن از بانک ملت، تاکسی هشتاد هزار تومن از بانک ملی.»
      </p>
      <p className="text-sm leading-relaxed text-muted">
        {fa ? "تا نیم دقیقه صحبت کنید. صدا برای تبدیل به متن به سرویس دخل فرستاده می‌شود و در دفتر ذخیره نمی‌شود." :
          "Speak in Persian for up to half a minute. Dakhl sends audio to its transcription service and keeps it out of your ledger."}
      </p>
      <button type="button" className={primaryButton} disabled={phase === "permission" || phase === "processing"}
        onClick={() => {
          if (!recording) void start();
          else if (recorder.current?.state === "recording") recorder.current.stop();
        }}>
        <Icon size={22} weight="fill" aria-hidden />
        <span aria-live="polite">
          {phase === "processing" ? (fa ? "در حال تشخیص گفتار…" : "Transcribing…")
            : phase === "permission" ? (fa ? "در انتظار دسترسی به میکروفون…" : "Waiting for permission…")
            : recording ? (fa ? "پایان ضبط" : "Stop recording") : (fa ? "شروع ضبط" : "Start recording")}
        </span>
        {recording && <bdi dir="ltr" className="tabular-nums">{localizeDigits(`0:${String(seconds).padStart(2, "0")}`, settings.locale)}</bdi>}
      </button>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    </div>
  );
}
