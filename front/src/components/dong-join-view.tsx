"use client";

import { UsersThree } from "@phosphor-icons/react";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { dongFetch, DongApiError, fileUrl } from "@/lib/dong-api";
import { AppLink } from "./app-link";
import { DeferredImage } from "./deferred-image";
import { useAuth } from "./auth-provider";
import { useStore } from "./store";
import { primaryButton, secondaryButton } from "./ui";

export function DongJoinView() {
  const { t } = useStore();
  const { user, ready } = useAuth();
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const [invite, setInvite] = useState<{ id: string; name: string; owner_nickname: string; image_path: string | null } | null>(null);
  const [error, setError] = useState("");
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const next = `/app/dong/join/${params.token}`;

  useEffect(() => {
    void dongFetch(`/invites/${params.token}`)
      .then((data) => setInvite(data.invite))
      .catch((err) => {
        if (err instanceof DongApiError && err.status === 404) setMissing(true);
        else setError(typeof navigator !== "undefined" && !navigator.onLine ? t.dong.inviteOffline : t.dong.joinFailed);
      });
  }, [params.token, t.dong.inviteOffline, t.dong.joinFailed]);

  async function join() {
    setBusy(true);
    setError("");
    try {
      const data = await dongFetch(`/invites/${params.token}/join`, { method: "POST" });
      router.replace(`/app/dong/${data.roomId}`);
    } catch (err) {
      if (err instanceof DongApiError && err.status === 401) {
        router.replace(`/app/login?next=${encodeURIComponent(next)}`);
        return;
      }
      setError(t.dong.joinFailed);
    } finally {
      setBusy(false);
    }
  }

  if (missing) {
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

  if (!invite || !ready) {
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
          src={fileUrl(`/files/invites/${params.token}`)}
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
      {error && <p className="text-sm font-semibold text-danger" role="alert">{error}</p>}
      {user ? (
        <button className={primaryButton} type="button" disabled={busy} onClick={() => void join()}>
          {busy ? t.dong.joinBusy : t.dong.join}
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
