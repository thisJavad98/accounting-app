"use client";

import { CaretRight, Coffee, Plus, QrCode, UsersThree } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { dongFetch, fileUrl } from "@/lib/dong-api";
import { formatNumber } from "@/lib/format";
import { AppLink } from "./app-link";
import { DeferredImage } from "./deferred-image";
import { useAuth } from "./auth-provider";
import { listPlusGroups, type PlusGroupSummary } from "@/lib/org-api";
import { needsTermsAcceptance } from "@/lib/terms";
import { useStore } from "./store";
import { primaryButton, secondaryButton } from "./ui";

type Room = {
  id: string;
  name: string;
  image_path: string | null;
  owned: boolean;
  member_count: string | number;
  unread_count?: string | number;
};

export function DongListView() {
  const { t, openSheet } = useStore();
  const { ready, user } = useAuth();
  return (
    <div className="flex flex-col gap-5 px-5 pt-[max(env(safe-area-inset-top),1.5rem)]">
      <h1 className="text-2xl font-black tracking-tight">{t.dong.title}</h1>
      <p className="text-sm leading-relaxed text-muted">{t.dong.plusHint}</p>
      <div className="flex flex-col gap-2">
        <button type="button" className={primaryButton} onClick={() => openSheet({ type: "group-invite", scan: true })}>
          <QrCode size={20} aria-hidden />
          {t.dong.scanQr}
        </button>
        <button type="button" className={secondaryButton} onClick={() => openSheet({ type: "group-invite" })}>{t.dong.joinWithLink}</button>
      </div>
      <PlusGroups />
      {ready && !user && (
        <section className="flex flex-col gap-3 border-t border-line pt-5">
          <h2 className="font-bold">{t.dong.roomsHeading}</h2>
          <p className="text-sm text-muted">{t.dong.personalHint}</p>
          <div className="flex gap-2">
            <AppLink href="/app/login?next=/app/dong" className={secondaryButton}>{t.auth.loginAction}</AppLink>
            <AppLink href="/app/signup?next=/app/dong" className={secondaryButton}>{t.auth.signupAction}</AppLink>
          </div>
        </section>
      )}
      {ready && user && !needsTermsAcceptance(user) && <PersonalGroups key={user.id} />}
    </div>
  );
}

function PlusGroups() {
  const { t, settings } = useStore();
  const [groups, setGroups] = useState<PlusGroupSummary[]>([]);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    void listPlusGroups().then((items) => {
      if (alive) {
        setGroups(items);
        setFailed(false);
      }
    }).catch(() => { if (alive) setFailed(true); });
    const refresh = () => setAttempt((value) => value + 1);
    window.addEventListener("focus", refresh);
    return () => {
      alive = false;
      window.removeEventListener("focus", refresh);
    };
  }, [attempt]);

  if (!groups.length && !failed) return null;
  return (
    <section className="flex flex-col gap-2.5">
      <h2 className="font-bold">{t.dong.plusHeading}</h2>
      {failed && (
        <div className="flex flex-col gap-2">
          <p role="alert" className="text-sm text-danger">{t.dong.plusError}</p>
          <button type="button" className={secondaryButton} onClick={() => setAttempt(attempt + 1)}>{t.dong.retry}</button>
        </div>
      )}
      <ul className="flex flex-col gap-2.5">
        {groups.map((group) => (
          <li key={group.id}>
            <AppLink href={`/app/dong/plus/${group.id}`} prefetch={false}
              className="flex items-center gap-3 rounded-2xl bg-sunken p-3 active:scale-[0.99]">
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand-ink">
                <Coffee size={22} weight="duotone" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold">{group.name}</span>
                <span className="block truncate text-xs text-muted">
                  {group.cafeName} · {t.dong.members(formatNumber(group.memberCount, settings.locale, 0))}
                </span>
              </span>
              <CaretRight size={18} weight="bold" className="shrink-0 text-faint rtl:rotate-180" aria-hidden />
            </AppLink>
          </li>
        ))}
      </ul>
    </section>
  );
}

function PersonalGroups() {
  const { t, settings } = useStore();
  const [rooms, setRooms] = useState<Room[] | null>(null);
  const [ownedCount, setOwnedCount] = useState(0);
  const [error, setError] = useState("");
  const locale = settings.locale;

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    void dongFetch("/rooms")
      .then((data) => {
        if (!alive) return;
        setRooms(data.rooms);
        setOwnedCount(data.ownedCount);
        setError("");
      })
      .catch(() => {
        if (!alive) return;
        setRooms([]);
        setError(typeof navigator !== "undefined" && !navigator.onLine ? t.dong.offline : t.dong.loadError);
      });
    return () => {
      alive = false;
    };
  }, [attempt, t.dong.loadError, t.dong.offline]);

  const atLimit = ownedCount >= 3;

  return (
    <div className="flex flex-col gap-4 border-t border-line pt-5">
      <div className="flex flex-col gap-2">
        <h2 className="font-bold">{t.dong.roomsHeading}</h2>
        <p className="text-sm leading-relaxed text-muted">{t.dong.subtitle}</p>
      </div>
      {atLimit ? (
        <>
          <button type="button" className={primaryButton} disabled>
            <Plus size={18} weight="bold" aria-hidden />
            {t.dong.create}
          </button>
          <p className="text-sm leading-relaxed text-muted">{t.dong.limitReached}</p>
        </>
      ) : (
        <AppLink href="/app/dong/new" className={primaryButton}>
          <Plus size={18} weight="bold" aria-hidden />
          {t.dong.create}
        </AppLink>
      )}
      <p className="text-sm text-muted">{t.dong.limitHint(formatNumber(ownedCount, locale, 0))}</p>
      {error && (
        <div className="flex flex-col gap-3 rounded-2xl bg-sunken p-4">
          <p className="text-sm font-semibold text-danger" role="alert">{error}</p>
          <button type="button" className={secondaryButton} onClick={() => setAttempt(attempt + 1)}>{t.dong.retry}</button>
        </div>
      )}
      {rooms === null && !error ? (
        <div className="flex flex-col gap-2.5">
          <div className="h-16 animate-pulse rounded-2xl bg-sunken motion-reduce:animate-none" />
          <div className="h-16 animate-pulse rounded-2xl bg-sunken motion-reduce:animate-none" />
          <div className="h-16 animate-pulse rounded-2xl bg-sunken motion-reduce:animate-none" />
        </div>
      ) : rooms && rooms.length === 0 && !error ? (
        <div className="flex flex-col items-start gap-3 rounded-2xl border border-dashed border-line px-5 py-7">
          <span className="grid size-12 place-items-center rounded-2xl bg-sunken text-brand-ink">
            <UsersThree size={24} weight="duotone" aria-hidden />
          </span>
          <p className="font-bold">{t.dong.emptyTitle}</p>
          <p className="text-sm leading-relaxed text-muted">{t.dong.empty}</p>
          {!atLimit && (
            <AppLink href="/app/dong/new" className={primaryButton}>{t.dong.create}</AppLink>
          )}
        </div>
      ) : rooms && rooms.length > 0 ? (
        <section className="flex flex-col gap-2.5">
          <ul className="flex flex-col gap-2.5">
            {rooms.map((room) => {
              const unread = Number(room.unread_count ?? 0);
              return (
              <li key={room.id}>
                <AppLink
                  href={`/app/dong/${room.id}`}
                  aria-label={unread > 0 ? `${room.name}، ${t.dong.unreadAria(formatNumber(unread, locale, 0))}` : undefined}
                  className="flex items-center gap-3 rounded-2xl bg-sunken p-3 active:scale-[0.99]"
                >
                  <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-2xl bg-brand-soft text-brand-ink">
                    {room.image_path ? (
                      <DeferredImage
                        skeleton
                        src={fileUrl(`/files/rooms/${room.id}`)}
                        className="size-12"
                        imgClassName="size-12 object-cover"
                        fallback={<UsersThree size={22} weight="duotone" aria-hidden />}
                      />
                    ) : (
                      <UsersThree size={22} weight="duotone" aria-hidden />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold">{room.name}</span>
                    <span className="text-xs text-muted">
                      {t.dong.members(formatNumber(Number(room.member_count), locale, 0))}
                      {room.owned ? ` · ${t.dong.owner}` : ""}
                    </span>
                  </span>
                  {unread > 0 && (
                    <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-danger px-1.5 text-[11px] font-bold leading-5 text-white">
                      {unread > 99 ? `${formatNumber(99, locale, 0)}+` : formatNumber(unread, locale, 0)}
                    </span>
                  )}
                  <CaretRight size={18} weight="bold" className="shrink-0 text-faint rtl:rotate-180" aria-hidden />
                </AppLink>
              </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
