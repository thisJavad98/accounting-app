"use client";

import { Camera, Image as ImageIcon, Receipt } from "@phosphor-icons/react";
import { useRef, useState } from "react";
import { convertReceiptImage, MAX_RECEIPT_BYTES } from "@/lib/receipt";
import { DeferredImage } from "./deferred-image";
import { Sheet } from "./sheet";
import { useStore } from "./store";
import { primaryButton, secondaryButton } from "./ui";

export function ReceiptSheet() {
  const { t, closeSheet, receiveReceipt, openSheet } = useStore();
  const copy = t.receipt;
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [filename, setFilename] = useState("receipt.jpg");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function choose(file: File | undefined) {
    if (!file) return;
    setError(null);
    try {
      const converted = await convertReceiptImage(file);
      if (converted.size > MAX_RECEIPT_BYTES) {
        setError(copy.tooLarge);
        return;
      }
      setBlob(converted);
      setFilename(file.name || "receipt.jpg");
      setPreview((current) => {
        if (current) URL.revokeObjectURL(current);
        return URL.createObjectURL(converted);
      });
    } catch {
      setError(copy.convertFailed);
    }
  }

  async function read() {
    if (!blob || busy) return;
    setBusy(true);
    setError(null);
    const result = await receiveReceipt(blob, filename);
    setBusy(false);
    if (result === "ok") return;
    if (result === "duplicate") return;
    setError(copy[result]);
  }

  return (
    <Sheet title={copy.title} description={copy.body} onClose={closeSheet}>
      <div className="flex flex-col gap-4">
        {preview && (
          <DeferredImage
            src={preview}
            className="min-h-40 max-h-64 w-full rounded-2xl bg-sunken text-brand-ink"
            imgClassName="max-h-64 w-full object-contain"
            fallback={<Receipt size={28} weight="duotone" aria-hidden />}
          />
        )}
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" className="sr-only" onChange={(event) => void choose(event.target.files?.[0])} />
        <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="sr-only" onChange={(event) => void choose(event.target.files?.[0])} />
        <button type="button" className={secondaryButton} onClick={() => fileRef.current?.click()}>
          <ImageIcon size={18} aria-hidden />
          {copy.pick}
        </button>
        <button type="button" className={secondaryButton} onClick={() => cameraRef.current?.click()}>
          <Camera size={18} aria-hidden />
          {copy.camera}
        </button>
        {error && (
          <div className="rounded-2xl bg-sunken p-3 text-sm">
            <p role="alert" className="font-semibold text-danger">{error}</p>
            <button type="button" className="mt-2 font-semibold text-brand-ink underline underline-offset-2" onClick={() => openSheet({ type: "tx", id: null })}>
              {copy.manual}
            </button>
          </div>
        )}
        <button type="button" disabled={!blob || busy} className={primaryButton} onClick={() => void read()}>
          {busy ? copy.reading : copy.read}
        </button>
      </div>
    </Sheet>
  );
}
