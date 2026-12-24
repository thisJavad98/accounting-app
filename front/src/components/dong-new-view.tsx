"use client";

import { CaretLeft, Image as ImageIcon } from "@phosphor-icons/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { dongFetch, DongApiError, fileUrl } from "@/lib/dong-api";
import { AppLink } from "./app-link";
import { DeferredImage } from "./deferred-image";
import { DongGate } from "./dong-gate";
import { useStore } from "./store";
import { ghostButton, inputClass, primaryButton, secondaryButton } from "./ui";

const MAX_BYTES = 4 * 1024 * 1024;
const TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export function DongNewView() {
  return (
    <DongGate>
      <DongNewBody />
    </DongGate>
  );
}

function DongNewBody() {
  const { t, notify } = useStore();
  const router = useRouter();
  const search = useSearchParams();
  const roomId = search.get("room");
  const editing = Boolean(roomId);
  const fileRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [image, setImage] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [savedImage, setSavedImage] = useState(false);
  const [error, setError] = useState("");
  const [nameError, setNameError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(editing);
  const [limit, setLimit] = useState(false);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    if (!roomId) {
      void dongFetch("/rooms").then((data) => {
        if (data.ownedCount >= 3) setLimit(true);
      }).catch(() => {});
      return;
    }
    void dongFetch(`/rooms/${roomId}`)
      .then((data) => {
        if (!data.room.isOwner) {
          notify(t.dong.ownerOnlyEdit, "error");
          router.replace(`/app/dong/${roomId}`);
          return;
        }
        setName(data.room.name);
        if (data.room.image_path) {
          setSavedImage(true);
          setPreview(fileUrl(`/files/rooms/${roomId}`));
        }
      })
      .catch((err) => {
        if (err instanceof DongApiError && err.status === 404) setMissing(true);
        else setError(t.dong.saveError);
      })
      .finally(() => setLoading(false));
  }, [roomId, notify, router, t.dong.ownerOnlyEdit, t.dong.saveError]);

  function pick(file: File | null) {
    setError("");
    if (!file) return;
    if (!TYPES.has(file.type)) {
      setError(t.dong.imageType);
      return;
    }
    if (file.size > MAX_BYTES) {
      setError(t.dong.imageSize);
      return;
    }
    setImage(file);
    setPreview(URL.createObjectURL(file));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2 || trimmed.length > 40) {
      setNameError(t.dong.roomNameError);
      return;
    }
    setBusy(true);
    setError("");
    setNameError("");
    try {
      if (editing && roomId) {
        await dongFetch(`/rooms/${roomId}`, { method: "PATCH", body: JSON.stringify({ name: trimmed }) });
        if (image) {
          const body = new FormData();
          body.set("image", image);
          await dongFetch(`/rooms/${roomId}/image`, { method: "POST", body });
        }
        notify(t.dong.roomSaved);
        router.replace(`/app/dong/${roomId}`);
        return;
      }
      const data = await dongFetch("/rooms", { method: "POST", body: JSON.stringify({ name: trimmed }) });
      if (image) {
        try {
          const body = new FormData();
          body.set("image", image);
          await dongFetch(`/rooms/${data.room.id}/image`, { method: "POST", body });
        } catch {
          notify(t.dong.createdNoImage, "error");
        }
      }
      router.replace(`/app/dong/${data.room.id}`);
    } catch (err) {
      if (err instanceof DongApiError && err.code === "room_limit") setLimit(true);
      else if (err instanceof DongApiError && err.status === 403 && roomId) {
        notify(t.dong.ownerOnlyEdit, "error");
        router.replace(`/app/dong/${roomId}`);
      } else if (err instanceof DongApiError && (err.code === "unsupported_type" || err.status === 415)) setError(t.dong.imageType);
      else if (err instanceof DongApiError && (err.code === "file_too_large" || err.status === 413)) setError(t.dong.imageSize);
      else setError(t.dong.saveError);
    } finally {
      setBusy(false);
    }
  }

  if (limit && !editing) {
    return (
      <div className="flex flex-col gap-5 px-5 pt-[max(env(safe-area-inset-top),1.5rem)]">
        <div className="flex flex-col items-start gap-3 rounded-2xl border border-dashed border-line px-5 py-7">
          <p className="font-bold">{t.dong.limitTitle}</p>
          <p className="text-sm leading-relaxed text-muted">{t.dong.limitBody}</p>
          <AppLink href="/app/dong" className={primaryButton}>{t.dong.backToDong}</AppLink>
        </div>
      </div>
    );
  }

  if (missing) {
    return (
      <div className="flex flex-col gap-4 px-5 pt-[max(env(safe-area-inset-top),1.5rem)]">
        <p className="text-sm font-semibold text-danger">{t.dong.roomMissing}</p>
        <AppLink href="/app/dong" className={secondaryButton}>{t.dong.backToDong}</AppLink>
      </div>
    );
  }

  return (
    <form className="flex flex-col gap-6 px-5 pt-[max(env(safe-area-inset-top),1.5rem)]" onSubmit={(event) => void submit(event)}>
      <AppLink
        href={editing && roomId ? `/app/dong/${roomId}` : "/app/dong"}
        className="inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-muted"
      >
        <CaretLeft size={16} weight="bold" className="rtl:rotate-180" aria-hidden />
        {editing ? t.dong.roomBack : t.dong.back}
      </AppLink>
      <h1 className="text-2xl font-black tracking-tight">{editing ? t.dong.editTitle : t.dong.createTitle}</h1>
      {loading ? (
        <>
          <div className="h-12 animate-pulse rounded-xl bg-sunken motion-reduce:animate-none" />
          <div className="h-32 animate-pulse rounded-2xl bg-sunken motion-reduce:animate-none" />
        </>
      ) : (
        <>
          <label className="flex flex-col gap-2 text-sm font-medium">
            {t.dong.roomName}
            <input className={inputClass} value={name} aria-invalid={Boolean(nameError)} onChange={(e) => setName(e.target.value)} />
            <span className="text-xs leading-relaxed text-muted">{t.dong.roomNameHelper}</span>
            {nameError && <span className="text-sm text-danger">{nameError}</span>}
          </label>
          <div className="flex flex-col gap-3">
            <p className="text-sm font-medium">{t.dong.roomImage}</p>
            {preview ? (
              <DeferredImage
                skeleton
                src={preview}
                className="min-h-32 max-h-48 w-full rounded-2xl bg-sunken text-brand-ink"
                imgClassName="max-h-48 w-full object-cover"
                fallback={<ImageIcon size={28} weight="duotone" aria-hidden />}
              />
            ) : (
              <div className="grid h-32 place-items-center rounded-2xl bg-sunken text-brand-ink">
                <ImageIcon size={28} weight="duotone" aria-hidden />
              </div>
            )}
            <input ref={fileRef} className="hidden" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => pick(e.target.files?.[0] ?? null)} />
            <button type="button" className={secondaryButton} onClick={() => fileRef.current?.click()}>
              <ImageIcon size={18} aria-hidden />
              {t.dong.pickImage}
            </button>
            {preview && (
              <button
                type="button"
                className={ghostButton}
                onClick={() => {
                  if (savedImage && !image) {
                    notify(t.dong.imageKept);
                    return;
                  }
                  setImage(null);
                  setPreview(savedImage && roomId ? fileUrl(`/files/rooms/${roomId}`) : "");
                }}
              >
                {t.dong.removeImage}
              </button>
            )}
          </div>
          {error && <p className="text-sm font-semibold text-danger" role="alert">{error}</p>}
          <button className={primaryButton} disabled={busy} type="submit">
            {busy ? (editing ? t.dong.editBusy : t.dong.createBusy) : editing ? t.dong.editSubmit : t.dong.createSubmit}
          </button>
        </>
      )}
    </form>
  );
}
