"use client";

import { ClipboardText, QrCode, UsersThree } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { dongFetch, DongApiError, fileUrl } from "@/lib/dong-api";
import { clearPendingGroupInvite, inviteDestination, parseGroupInvite } from "@/lib/group-invite";
import { useAuth } from "./auth-provider";
import { DeferredImage } from "./deferred-image";
import { QrScanner } from "./qr-scanner";
import { Sheet } from "./sheet";
import { useStore } from "./store";
import { inputClass, primaryButton, secondaryButton } from "./ui";

type InvitePreview = {
  token: string;
  id: string;
  name: string;
  owner_nickname: string;
  image_path: string | null;
  isMember?: boolean;
};

type Mode = "link" | "scan" | "confirm";

export function GroupInviteSheet({ initial = "", initialScan = false }: { initial?: string; initialScan?: boolean }) {
  const { t, closeSheet } = useStore();
  const router = useRouter();
  const { user } = useAuth();
  const [mode, setMode] = useState<Mode>(initialScan ? "scan" : "link");
  const [text, setText] = useState(initial);
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  const [scanError, setScanError] = useState("");
  const [scanKey, setScanKey] = useState(0);
  const [previewToken, setPreviewToken] = useState("");
  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [previewStatus, setPreviewStatus] = useState<"loading" | "ready" | "error">("loading");
  const [previewError, setPreviewError] = useState("");
  const [previewAttempt, setPreviewAttempt] = useState(0);
  const [joinBusy, setJoinBusy] = useState(false);
  const [joinError, setJoinError] = useState("");

  useEffect(() => {
    if (!previewToken) return;
    let alive = true;
    void dongFetch(`/invites/${encodeURIComponent(previewToken)}`)
      .then((data) => {
        if (!alive) return;
        setPreview({ ...data.invite, token: previewToken });
        setPreviewStatus("ready");
      })
      .catch((err) => {
        if (!alive) return;
        setPreviewStatus("error");
        setPreviewError(err instanceof DongApiError && err.status === 404 ? t.dong.inviteMissing : t.dong.scanPreviewError);
      });
    return () => { alive = false; };
  }, [previewToken, previewAttempt, t.dong.inviteMissing, t.dong.scanPreviewError]);

  function open(raw: string) {
    const invite = parseGroupInvite(raw, location.origin || undefined);
    if (!invite) { setError(t.dong.invalidInviteLink); return; }
    closeSheet();
    router.push(inviteDestination(invite));
  }

  async function paste() {
    setReading(true);
    setError("");
    try {
      const raw = await navigator.clipboard.readText();
      setText(raw);
      open(raw);
    } catch { setError(t.dong.inviteClipboardDenied); }
    finally { setReading(false); }
  }

  function startScan() {
    setError("");
    setScanError("");
    setScanKey((value) => value + 1);
    setMode("scan");
  }

  function handleScan(raw: string) {
    const invite = parseGroupInvite(raw, location.origin || undefined);
    if (!invite) {
      setScanError(t.dong.qrInvalid);
      return;
    }
    if (invite.kind === "plus" || !user) {
      closeSheet();
      router.push(inviteDestination(invite));
      return;
    }
    setScanError("");
    setPreview(null);
    setPreviewToken(invite.token);
    setPreviewStatus("loading");
    setPreviewError("");
    setJoinError("");
    setMode("confirm");
  }

  function scanAgain() {
    setPreview(null);
    setPreviewToken("");
    setPreviewError("");
    setJoinError("");
    setScanError("");
    setScanKey((value) => value + 1);
    setMode("scan");
  }

  function retryPreview() {
    setPreviewError("");
    setPreviewStatus("loading");
    setPreviewAttempt((value) => value + 1);
  }

  async function confirmJoin() {
    if (!preview || joinBusy) return;
    setJoinBusy(true);
    setJoinError("");
    try {
      if (preview.isMember) {
        clearPendingGroupInvite();
        closeSheet();
        router.push(`/app/dong/${preview.id}`);
        return;
      }
      const data = await dongFetch(`/invites/${encodeURIComponent(preview.token)}/join`, { method: "POST" });
      clearPendingGroupInvite();
      closeSheet();
      router.push(`/app/dong/${data.roomId}`);
    } catch (err) {
      if (err instanceof DongApiError && err.status === 404) {
        setPreviewStatus("error");
        setPreviewError(t.dong.inviteMissing);
      } else {
        setJoinError(t.dong.joinFailed);
      }
    } finally {
      setJoinBusy(false);
    }
  }

  const title = mode === "scan"
    ? t.dong.scanTitle
    : mode === "confirm"
      ? t.dong.scanConfirmTitle
      : t.dong.joinWithLink;
  const description = mode === "scan"
    ? t.dong.scanHint
    : mode === "confirm"
      ? t.dong.scanConfirmHint
      : t.dong.pasteInviteHint;

  return (
    <Sheet title={title} description={description} onClose={closeSheet}>
      {mode === "link" && (
        <div className="flex flex-col gap-4">
          <button type="button" className={secondaryButton} onClick={startScan}>
            <QrCode size={20} aria-hidden />
            {t.dong.scanQr}
          </button>
          <div className="flex items-center gap-3 text-xs font-semibold text-muted">
            <span className="h-px flex-1 bg-line" aria-hidden />
            {t.dong.scanOr}
            <span className="h-px flex-1 bg-line" aria-hidden />
          </div>
          <form className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); open(text); }}>
            <button type="button" className={secondaryButton} disabled={reading} onClick={() => void paste()}>
              <ClipboardText size={20} aria-hidden />{t.dong.openCopiedInvite}
            </button>
            <label className="flex flex-col gap-2 text-sm font-medium">
              {t.dong.invite}
              <textarea className={`${inputClass} resize-none`} dir="auto" rows={3} maxLength={4096} value={text}
                onChange={(event) => { setText(event.target.value); setError(""); }} />
            </label>
            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
            <button type="submit" className={primaryButton} disabled={reading || !text.trim()}>{t.dong.join}</button>
          </form>
        </div>
      )}

      {mode === "scan" && (
        <div className="flex flex-col gap-4">
          <QrScanner key={scanKey} onResult={handleScan} />
          {scanError && <p role="alert" className="text-sm font-semibold text-danger">{scanError}</p>}
          <button
            type="button"
            className="inline-flex min-h-10 items-center justify-center text-sm font-semibold text-brand-ink"
            onClick={() => { setMode("link"); setScanError(""); }}
          >
            {t.dong.joinWithLink}
          </button>
        </div>
      )}

      {mode === "confirm" && (
        <div className="flex flex-col gap-4">
          {previewStatus === "loading" && (
            <div className="flex flex-col gap-3" aria-live="polite">
              <div className="h-32 animate-pulse rounded-2xl bg-sunken motion-reduce:animate-none" />
              <div className="h-7 w-40 animate-pulse rounded-2xl bg-sunken motion-reduce:animate-none" />
              <p className="text-sm leading-relaxed text-muted">{t.dong.scanPreviewLoading}</p>
            </div>
          )}

          {previewStatus === "error" && (
            <div className="flex flex-col gap-3 rounded-2xl bg-sunken p-4">
              <p role="alert" className="text-sm font-semibold text-danger">{previewError || t.dong.scanPreviewError}</p>
              <button type="button" className={secondaryButton} onClick={retryPreview}>{t.dong.retry}</button>
              <button
                type="button"
                className="inline-flex min-h-10 items-center justify-center text-sm font-semibold text-brand-ink"
                onClick={scanAgain}
              >
                {t.dong.scanAgain}
              </button>
            </div>
          )}

          {previewStatus === "ready" && preview && (
            <>
              {preview.image_path ? (
                <DeferredImage
                  skeleton
                  src={fileUrl(`/files/invites/${encodeURIComponent(preview.token)}`)}
                  className="min-h-32 max-h-44 w-full rounded-2xl bg-sunken text-brand-ink"
                  imgClassName="max-h-44 w-full object-cover"
                  fallback={<UsersThree size={32} weight="duotone" aria-hidden />}
                />
              ) : (
                <div className="grid h-32 place-items-center rounded-2xl bg-sunken text-brand-ink">
                  <UsersThree size={32} weight="duotone" aria-hidden />
                </div>
              )}
              <div>
                <p className="text-xl font-black">{preview.name}</p>
                <p className="mt-1 text-sm leading-relaxed text-muted">{t.dong.invitedBy(preview.owner_nickname)}</p>
              </div>
              {joinError && <p role="alert" className="text-sm font-semibold text-danger">{joinError}</p>}
              <button type="button" className={primaryButton} disabled={joinBusy} onClick={() => void confirmJoin()}>
                {joinBusy ? t.dong.joinBusy : preview.isMember ? t.dong.openGroup : t.dong.join}
              </button>
              <button
                type="button"
                className="inline-flex min-h-10 items-center justify-center text-sm font-semibold text-brand-ink disabled:opacity-45"
                disabled={joinBusy}
                onClick={scanAgain}
              >
                {t.dong.scanAgain}
              </button>
            </>
          )}
        </div>
      )}
    </Sheet>
  );
}
