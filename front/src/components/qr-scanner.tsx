"use client";

import { Camera, Image as ImageIcon, QrCode } from "@phosphor-icons/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useStore } from "./store";
import { primaryButton, secondaryButton } from "./ui";

type JsQr = (
  data: Uint8ClampedArray,
  width: number,
  height: number,
  options?: { inversionAttempts?: "dontInvert" | "onlyInvert" | "attemptBoth" | "invertFirst" },
) => { data: string } | null;

let jsQrPromise: Promise<JsQr> | null = null;

function loadJsQr() {
  jsQrPromise ??= import("jsqr").then((mod) => {
    const loaded = mod as unknown as { default?: JsQr };
    return loaded.default ?? (loaded as unknown as JsQr);
  });
  return jsQrPromise;
}

type ScannerStatus = "idle" | "starting" | "scanning" | "denied" | "unavailable" | "error";

const MAX_SCAN_SIDE = 720;
const MAX_PHOTO_SIDE = 1200;
const SCAN_INTERVAL_MS = 180;

function createCanvas() {
  return document.createElement("canvas");
}

function drawSource(
  canvas: HTMLCanvasElement,
  source: CanvasImageSource,
  width: number,
  height: number,
  maxSide: number,
) {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  const targetWidth = Math.max(1, Math.round(width * scale));
  const targetHeight = Math.max(1, Math.round(height * scale));
  if (canvas.width !== targetWidth) canvas.width = targetWidth;
  if (canvas.height !== targetHeight) canvas.height = targetHeight;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(source, 0, 0, targetWidth, targetHeight);
  return { context, width: targetWidth, height: targetHeight };
}

async function decodePhoto(file: File) {
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("image"));
      element.src = url;
    });
    const jsQR = await loadJsQr();
    const canvas = createCanvas();
    const drawn = drawSource(canvas, image, image.naturalWidth, image.naturalHeight, MAX_PHOTO_SIDE);
    if (!drawn) return null;
    const pixels = drawn.context.getImageData(0, 0, drawn.width, drawn.height);
    return jsQR(pixels.data, drawn.width, drawn.height, { inversionAttempts: "attemptBoth" });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function QrScanner({ onResult }: { onResult: (value: string) => void }) {
  const { t } = useStore();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const frameRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const onResultRef = useRef(onResult);
  const mountedRef = useRef(true);
  const lastDecodedRef = useRef<string | null>(null);
  const [status, setStatus] = useState<ScannerStatus>("starting");
  const [cameraError, setCameraError] = useState("");
  const [imageError, setImageError] = useState("");
  const [imageBusy, setImageBusy] = useState(false);

  useEffect(() => {
    onResultRef.current = onResult;
  }, [onResult]);

  const stopCamera = useCallback(() => {
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
    const stream = streamRef.current;
    streamRef.current = null;
    stream?.getTracks().forEach((track) => track.stop());
    const video = videoRef.current;
    if (video) {
      video.pause();
      video.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(async () => {
    stopCamera();
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      await Promise.resolve();
      if (mountedRef.current) setStatus("unavailable");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });
      if (!mountedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const video = videoRef.current;
      if (!video) {
        stream.getTracks().forEach((track) => track.stop());
        setStatus("error");
        return;
      }
      streamRef.current = stream;
      video.srcObject = stream;
      video.muted = true;
      video.setAttribute("playsinline", "true");
      await video.play().catch(() => undefined);
      if (!mountedRef.current) {
        stopCamera();
        return;
      }
      setCameraError("");
      setStatus("scanning");
    } catch (error) {
      if (!mountedRef.current) return;
      const name = error instanceof DOMException ? error.name : "";
      if (name === "NotAllowedError" || name === "SecurityError" || name === "PermissionDeniedError") setStatus("denied");
      else if (name === "NotFoundError" || name === "DevicesNotFoundError" || name === "OverconstrainedError") setStatus("unavailable");
      else if (typeof window !== "undefined" && !window.isSecureContext) setStatus("unavailable");
      else {
        setCameraError(t.dong.cameraError);
        setStatus("error");
      }
    }
  }, [stopCamera, t.dong.cameraError]);

  useEffect(() => {
    mountedRef.current = true;
    const timer = window.setTimeout(() => void startCamera(), 0);
    return () => {
      window.clearTimeout(timer);
      mountedRef.current = false;
      stopCamera();
    };
  }, [startCamera, stopCamera]);

  useEffect(() => {
    if (status !== "scanning") return;
    let cancelled = false;
    let lastFrame = 0;
    let raf = 0;
    const canvas = canvasRef.current ?? createCanvas();
    canvasRef.current = canvas;

    void loadJsQr()
      .then((jsQR) => {
        if (cancelled) return;
        const tick = (time: number) => {
          if (cancelled) return;
          raf = requestAnimationFrame(tick);
          if (time - lastFrame < SCAN_INTERVAL_MS) return;
          const video = videoRef.current;
          if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return;
          lastFrame = time;
          const drawn = drawSource(canvas, video, video.videoWidth, video.videoHeight, MAX_SCAN_SIDE);
          if (!drawn) return;
          const pixels = drawn.context.getImageData(0, 0, drawn.width, drawn.height);
          const result = jsQR(pixels.data, drawn.width, drawn.height, { inversionAttempts: "dontInvert" });
          if (!result?.data || result.data === lastDecodedRef.current) return;
          lastDecodedRef.current = result.data;
          onResultRef.current(result.data);
        };
        raf = requestAnimationFrame(tick);
      })
      .catch(() => {
        if (cancelled) return;
        stopCamera();
        setStatus("error");
      });

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [status, stopCamera]);

  async function pickPhoto(event: React.ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file || imageBusy) return;
    stopCamera();
    setStatus("idle");
    setImageError("");
    setImageBusy(true);
    try {
      const result = await decodePhoto(file);
      if (!mountedRef.current) return;
      if (result?.data) onResultRef.current(result.data);
      else setImageError(t.dong.qrNotFound);
    } catch {
      if (mountedRef.current) setImageError(t.dong.qrImageError);
    } finally {
      if (mountedRef.current) setImageBusy(false);
    }
  }

  function retryCamera() {
    setCameraError("");
    setImageError("");
    setStatus("starting");
    void startCamera();
  }

  const cameraMessage = cameraError || (status === "denied"
    ? t.dong.cameraDenied
    : status === "unavailable"
      ? t.dong.cameraUnavailable
      : status === "error"
        ? t.dong.cameraError
        : "");
  const scanning = status === "scanning";

  return (
    <div className="flex flex-col gap-4">
      <div className="relative mx-auto aspect-square w-full max-w-[320px] overflow-hidden rounded-2xl bg-zinc-950">
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className={`size-full object-cover transition-opacity ${scanning ? "opacity-100" : "opacity-0"}`}
        />
        {scanning && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center" aria-hidden>
            <div className="size-44 rounded-2xl border-2 border-white/90 shadow-[0_0_0_9999px_rgb(0_0_0/0.35)]" />
          </div>
        )}
        {!scanning && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center text-white">
            <span className="grid size-14 place-items-center rounded-2xl bg-white/10 text-white">
              <QrCode size={30} weight="duotone" aria-hidden />
            </span>
            <p className="text-sm font-semibold" aria-live="polite">
              {status === "starting"
                ? t.dong.cameraStarting
                : status === "idle"
                  ? t.dong.scanHint
                  : t.dong.scanTitle}
            </p>
          </div>
        )}
      </div>

      {cameraMessage && (
        <p role="alert" className="text-sm font-semibold text-danger">{cameraMessage}</p>
      )}
      {imageError && (
        <p role="alert" className="text-sm font-semibold text-danger">{imageError}</p>
      )}

      <div className="flex flex-col gap-2">
        {!scanning && (
          <button type="button" className={primaryButton} disabled={status === "starting"} onClick={retryCamera}>
            <Camera size={20} aria-hidden />
            {status === "starting" ? t.dong.cameraStarting : status === "idle" ? t.dong.startCamera : t.dong.cameraRetry}
          </button>
        )}
        <input
          ref={fileRef}
          className="sr-only"
          type="file"
          accept="image/*"
          onChange={(event) => void pickPhoto(event)}
        />
        <button
          type="button"
          className={secondaryButton}
          disabled={imageBusy}
          onClick={() => fileRef.current?.click()}
        >
          <ImageIcon size={20} aria-hidden />
          {imageBusy ? t.dong.scanImageBusy : t.dong.scanPickImage}
        </button>
      </div>
    </div>
  );
}
