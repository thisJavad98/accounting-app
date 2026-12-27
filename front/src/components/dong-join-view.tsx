"use client";

import { UsersThree } from "@phosphor-icons/react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { dongFetch, DongApiError, fileUrl } from "@/lib/dong-api";
import { clearPendingGroupInvite, groupInvitePath, rememberGroupInvite } from "@/lib/group-invite";
import { isStandaloneApp } from "@/lib/standalone";
import { PWA_OPEN_URL, SITE_URL } from "@/lib/site";
import { AppLink } from "./app-link";
import { DeferredImage } from "./deferred-image";
import { needsTermsAcceptance } from "@/lib/terms";
import { useAuth } from "./auth-provider";
import { useStore } from "./store";
import { inputClass, primaryButton, secondaryButton } from "./ui";

const subscribePlatform = () => () => {};

export function DongJoinView() {
  const { token } = useParams<{ token: string }>();
  return <DongJoinBody key={token} token={token} />;
}

function DongJoinBody({ token }: { token: string }) {
  const { t } = useStore();
  const { user, ready, refresh } = useAuth();
  const router = useRouter();
  const search = useSearchParams();
  const [invite, setInvite] = useState<{ token: string; id: string; name: string; owner_nickname: string; image_path: string | null; isMember?: boolean } | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState<"loading" | "ready" | "missing" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const iosBrowser = useSyncExternalStore(subscribePlatform,
    () => !isStandaloneApp() && (/iPhone|iPad|iPod/i.test(navigator.userAgent) || (/Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1)),
    () => false);
  const [copied, setCopied] = useState(false);
  const joining = useRef(false);
  const autoAttempt = useRef<string | null>(null);
  const next = groupInvitePath(token, true);

  useEffect(() => {
    if (isStandaloneApp()) clearPendingGroupInvite();
    else rememberGroupInvite(token);
  }, [token]);

  useEffect(() => {
    let alive = true;
    void dongFetch(`/invites/${encodeURIComponent(token)}`)
      .then((data) => {
        if (!alive) return;
        setInvite({ ...data.invite, token });
        setStatus("ready");
      })
      .catch((err) => {
        if (!alive) return;
        if (err instanceof DongApiError && err.status === 404) {
          clearPendingGroupInvite();
          setStatus("missing");
        } else {
          setStatus("error");
          setError(!navigator.onLine ? t.dong.inviteOffline : t.dong.joinFailed);
        }
      });
    return () => { alive = false; };
  }, [token, attempt, t.dong.inviteOffline, t.dong.joinFailed]);

  const join = useCallback(async () => {
    if (joining.current) return;
    joining.current = true;
    setBusy(true);
    setError("");
    try {
      const data = await dongFetch(`/invites/${encodeURIComponent(token)}/join`, { method: "POST" });
      clearPendingGroupInvite();
      router.replace(`/app/dong/${data.roomId}`);
    } catch (err) {
      if (err instanceof DongApiError && err.status === 401) {
        await refresh();
        router.replace(`/app/login?next=${encodeURIComponent(next)}`);
        return;
      }
      setError(t.dong.joinFailed);
    } finally {
      joining.current = false;
      setBusy(false);
    }
  }, [token, next, router, refresh, t.dong.joinFailed]);

  useEffect(() => {
    if (!ready || !user || needsTermsAcceptance(user) || !invite || invite.token !== token || status !== "ready") return;
    const requested = search.get("join") === "1";
    if (invite.isMember && (requested || isStandaloneApp())) {
      clearPendingGroupInvite();
      router.replace(`/app/dong/${invite.id}`);
      return;
    }
    const key = `${token}:${user.id}`;
    if (requested && autoAttempt.current !== key) {
      autoAttempt.current = key;
      void join();
    }
  }, [ready, user, invite, status, token, search, router, join]);

  async function copyForPwa() {
    setError("");
    try {
      const origin = process.env.NODE_ENV === "production" ? SITE_URL : location.origin;
      await navigator.clipboard.writeText(new URL(groupInvitePath(token), origin).href);
      rememberGroupInvite(token, true);
      setCopied(true);
    } catch { setError(t.dong.pwaCopyFailed); }
  }

  if (status === "missing") {
    return (
      <div className="flex flex-col gap-5 px-5 pt-[max(env(safe-area-inset-top),1.5rem)]">
        <div className="flex flex-col items-start gap-3 rounded-2xl border border-dashed border-line px-5 py-7">
          <p className="font-bold">{t.dong.inviteMissing}</p>
          <p className="text-sm leading-relaxed text-muted">{t.dong.inviteMissingBody}</p>
          <AppLink href={user ? "/app/dong" : `/app/login?next=${encodeURIComponent("/app/dong")}`} className={primaryButton}>
            {t.dong.goDong}
          </AppLink>
        </div>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="flex flex-col gap-4 px-5 pt-8">
        <p role="alert" className="text-sm text-danger">{error}</p>
        <button type="button" className={secondaryButton} onClick={() => { setStatus("loading"); setError(""); setAttempt((value) => value + 1); }}>{t.dong.retry}</button>
      </div>
    );
  }

  if (!invite || invite.token !== token || !ready || status === "loading") {
    return (
      <div className="flex flex-col gap-4 px-5 pt-[max(env(safe-area-inset-top),1.5rem)]">
        <div className="h-32 animate-pulse rounded-2xl bg-sunken motion-reduce:animate-none" />
        <div className="h-8 w-40 animate-pulse rounded-2xl bg-sunken motion-reduce:animate-none" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5 px-5 pt-[max(env(safe-area-inset-top),1.5rem)]">
      <h1 className="text-2xl font-black tracking-tight">{t.dong.joinTitle}</h1>
      {invite.image_path ? (
        <DeferredImage
          skeleton
          src={fileUrl(`/files/invites/${encodeURIComponent(token)}`)}
          className="min-h-32 max-h-48 w-full rounded-2xl bg-sunken text-brand-ink"
          imgClassName="max-h-48 w-full object-cover"
          fallback={<UsersThree size={32} weight="duotone" aria-hidden />}
        />
      ) : (
        <div className="grid h-32 place-items-center rounded-2xl bg-sunken text-brand-ink">
          <UsersThree size={32} weight="duotone" aria-hidden />
        </div>
      )}
      <div>
        <p className="text-xl font-black">{invite.name}</p>
        <p className="mt-1 text-sm leading-relaxed text-muted">{t.dong.invitedBy(invite.owner_nickname)}</p>
      </div>
      {iosBrowser && (
        <section className="flex flex-col gap-3 rounded-2xl bg-sunken p-4">
          <p className="text-sm leading-relaxed text-muted">{copied ? t.dong.pwaInviteCopied : t.dong.pwaInviteHint}</p>
          <button type="button" className={secondaryButton} onClick={() => void copyForPwa()}>{t.dong.copyForPwa}</button>
          {copied && <a href={PWA_OPEN_URL} className={primaryButton}>{t.dong.openPwa}</a>}
          {error === t.dong.pwaCopyFailed && <input readOnly aria-label={t.dong.invite} dir="ltr" className={inputClass} value={new URL(groupInvitePath(token), SITE_URL).href} />}
        </section>
      )}
      {error && <p className="text-sm font-semibold text-danger" role="alert">{error}</p>}
      {user ? (
        <button className={primaryButton} type="button" disabled={busy} onClick={() => void join()}>
          {busy ? t.dong.joinBusy : invite.isMember ? t.dong.openGroup : t.dong.join}
        </button>
      ) : (
        <>
          <AppLink href={`/app/login?next=${encodeURIComponent(next)}`} className={primaryButton}>{t.dong.loginAndJoin}</AppLink>
          <AppLink href={`/app/signup?next=${encodeURIComponent(next)}`} className={secondaryButton}>{t.dong.signupAndJoin}</AppLink>
        </>
      )}
      <p className="text-sm leading-relaxed text-muted">{t.dong.joinPrivacy}</p>
    </div>
  );
}
