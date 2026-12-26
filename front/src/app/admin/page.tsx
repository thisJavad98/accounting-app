"use client";

import { MagnifyingGlass, Receipt, X } from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { formatDateTime } from "@/lib/dates";
import { dongFetch, DongApiError, fileUrl } from "@/lib/dong-api";
import { detectCardBank } from "@/lib/card-bank";
import { formatCardDisplay, formatPhoneDisplay } from "@/lib/dong-money";
import { formatNumber } from "@/lib/format";
import { LogoWordmark } from "@/components/logo";
import { DeferredImage } from "@/components/deferred-image";
import { DongMoney } from "@/components/dong-money";
import { StoreProvider, useStore } from "@/components/store";
import { ToastViewport } from "@/components/toast";
import { chipClass, inputClass, primaryButton, secondaryButton } from "@/components/ui";

type Overview = {
  users: { id: string; phone: string; nickname: string; created_at: string }[];
  rooms: { id: string; name: string; card_number: string | null; owner_nickname: string; owner_phone: string; created_at: string; deleted_at: string | null }[];
  messages: { id: string; body: string; room_name: string; nickname: string; created_at: string; deleted_at: string | null }[];
  expenses: { id: string; title: string; amount_rial: string; room_name: string; created_at: string }[];
  receipts: { id: string; room_name: string; created_at: string }[];
};

type Tab = "users" | "rooms" | "messages" | "expenses" | "receipts" | "cards";

export default function AdminPage() {
  return (
    <StoreProvider>
      <AdminInner />
      <ToastViewport />
    </StoreProvider>
  );
}

function AdminInner() {
  const { t, settings } = useStore();
  const router = useRouter();
  const copy = t.admin;
  const locale = settings.locale;
  const [ready, setReady] = useState(false);
  const [authed, setAuthed] = useState(false);
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [data, setData] = useState<Overview | null>(null);
  const [tab, setTab] = useState<Tab>("users");
  const [query, setQuery] = useState("");
  const [preview, setPreview] = useState<{ src: string; room: string } | null>(null);

  async function load() {
    const overview = await dongFetch("/admin/overview");
    setData(overview);
    setAuthed(true);
    setError("");
  }

  useEffect(() => {
    void dongFetch("/admin/me")
      .then(() => load())
      .catch(() => setAuthed(false))
      .finally(() => setReady(true));
  }, []);

  useEffect(() => {
    if (!preview) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPreview(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [preview]);

  const filtered = useMemo(() => {
    if (!data) return null;
    const q = query.trim().toLowerCase();
    const match = (...values: (string | null | undefined)[]) => !q || values.some((value) => (value ?? "").toLowerCase().includes(q));
    return {
      users: data.users.filter((row) => match(row.nickname, row.phone)),
      rooms: data.rooms.filter((row) => match(row.name, row.owner_nickname, row.owner_phone)),
      messages: data.messages.filter((row) => match(row.room_name, row.nickname, row.body)),
      expenses: data.expenses.filter((row) => match(row.room_name, row.title)),
      receipts: data.receipts.filter((row) => match(row.room_name)),
      cards: data.rooms.filter((row) => row.card_number && match(row.name, row.owner_nickname, row.owner_phone, row.card_number, formatCardDisplay(row.card_number ?? "", "en"))),
    };
  }, [data, query]);

  if (!ready) {
    return (
      <div className="grid min-h-[100dvh] place-items-center bg-bg px-5">
        <div className="h-40 w-full max-w-md animate-pulse rounded-[24px] bg-sunken motion-reduce:animate-none" />
      </div>
    );
  }

  if (!authed) {
    return (
      <div className="grid min-h-[100dvh] place-items-center bg-bg px-5 py-10">
        <form
          className="flex w-full max-w-md flex-col gap-4 rounded-[24px] bg-surface p-6"
          onSubmit={(event) => {
            event.preventDefault();
            setError("");
            void dongFetch("/admin/login", { method: "POST", body: JSON.stringify({ phone, password }) })
              .then(() => load())
              .catch((err) => {
                if (err instanceof DongApiError && (err.status === 429 || err.code === "rate_limited")) setError(copy.rateLimited);
                else if (err instanceof DongApiError && err.code === "invalid_credentials") setError(copy.invalid);
                else setError(copy.loadError);
              });
          }}
        >
          <LogoWordmark height={32} alt={t.appName} tone="orange" className="self-start" />
          <div>
            <p className="text-sm font-semibold text-muted">{copy.brand}</p>
            <h1 className="mt-1 text-2xl font-black tracking-tight">{copy.loginTitle}</h1>
          </div>
          <label className="flex flex-col gap-2 text-sm font-medium">
            {copy.phone}
            <input className={inputClass} type="tel" dir="ltr" autoComplete="username" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
          <label className="flex flex-col gap-2 text-sm font-medium">
            {copy.password}
            <input className={inputClass} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          {error && <p className="text-start text-sm font-semibold text-danger" role="alert">{error}</p>}
          <button className={primaryButton} type="submit">{copy.login}</button>
        </form>
      </div>
    );
  }

  const tabs: { id: Tab; label: string; count: number }[] = data ? [
    { id: "users", label: copy.users, count: data.users.length },
    { id: "rooms", label: copy.rooms, count: data.rooms.length },
    { id: "messages", label: copy.messages, count: data.messages.length },
    { id: "expenses", label: copy.expenses, count: data.expenses.length },
    { id: "receipts", label: copy.receipts, count: data.receipts.length },
    { id: "cards", label: copy.cards, count: data.rooms.filter((room) => room.card_number).length },
  ] : [];

  const visibleCount = !filtered ? 0
    : tab === "users" ? filtered.users.length
    : tab === "rooms" ? filtered.rooms.length
    : tab === "messages" ? filtered.messages.length
    : tab === "expenses" ? filtered.expenses.length
    : tab === "receipts" ? filtered.receipts.length
    : filtered.cards.length;

  return (
    <div className="min-h-[100dvh] bg-bg">
      <header className="sticky top-0 z-20 border-b border-line bg-bg/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <LogoWordmark height={28} alt={t.appName} tone="orange" />
            <h1 className="truncate text-lg font-black tracking-tight sm:text-xl">{copy.title}</h1>
          </div>
          <button
            type="button"
            className="inline-flex h-10 shrink-0 items-center rounded-full bg-sunken px-4 text-sm font-semibold text-ink"
            onClick={() => void dongFetch("/admin/logout", { method: "POST" }).then(() => { setAuthed(false); setData(null); setQuery(""); setTab("users"); })}
          >
            {copy.logout}
          </button>
        </div>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col gap-4 px-5 py-5">
        {!data || !filtered ? (
          <div className="flex flex-col gap-3 rounded-[24px] bg-surface p-5">
            <p className="text-sm font-semibold text-danger" role="alert">{error || copy.loadError}</p>
            <button type="button" className={secondaryButton} onClick={() => void load().catch(() => setError(copy.loadError))}>{copy.retry}</button>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              {tabs.map((item) => (
                <button key={item.id} type="button" className={chipClass(tab === item.id)} onClick={() => setTab(item.id)}>
                  {item.label}
                  <span className={`tabular-nums ${tab === item.id ? "text-on-brand/80" : "text-muted"}`}>{formatNumber(item.count, locale, 0)}</span>
                </button>
              ))}
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <label className="relative min-w-0 flex-1">
                <span className="sr-only">{copy.search}</span>
                <MagnifyingGlass size={18} aria-hidden className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-muted" />
                <input
                  className={`${inputClass} ps-11 text-start ${query ? "pe-11" : ""}`}
                  value={query}
                  placeholder={copy.searchPlaceholder}
                  onChange={(e) => setQuery(e.target.value)}
                />
                {query && (
                  <button
                    type="button"
                    className="absolute end-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-muted"
                    aria-label={t.close}
                    onClick={() => setQuery("")}
                  >
                    <X size={16} aria-hidden />
                  </button>
                )}
              </label>
              <p className="shrink-0 text-sm font-semibold text-muted">{copy.results(formatNumber(visibleCount, locale, 0))}</p>
            </div>

            {tab === "users" && (
              <AdminRecords
                empty={copy.empty}
                headers={[copy.nickname, copy.phone, copy.created]}
                rows={filtered.users.map((user) => [
                  user.nickname,
                  <Ltr key="phone">{formatPhoneDisplay(user.phone, locale)}</Ltr>,
                  formatDateTime(Date.parse(user.created_at), locale),
                ])}
              />
            )}
            {tab === "rooms" && (
              <AdminRecords
                empty={copy.empty}
                headers={[copy.rooms, copy.owner, copy.phone, copy.created]}
                rowHrefs={filtered.rooms.map((room) => `/admin/rooms/${room.id}`)}
                onOpen={(href) => router.push(href)}
                rows={filtered.rooms.map((room) => [
                  room.deleted_at ? `${room.name} · ${copy.deleted}` : room.name,
                  room.owner_nickname,
                  <Ltr key="phone">{formatPhoneDisplay(room.owner_phone, locale)}</Ltr>,
                  formatDateTime(Date.parse(room.created_at), locale),
                ])}
              />
            )}
            {tab === "messages" && (
              <AdminRecords
                empty={copy.empty}
                headers={[copy.room, copy.nickname, copy.body, copy.created]}
                wrap={2}
                rows={filtered.messages.map((message) => [
                  message.room_name,
                  message.nickname,
                  <span key="body" className="inline-block max-w-md whitespace-pre-wrap break-words">
                    {message.deleted_at ? `${message.body} · ${copy.deleted}` : message.body}
                  </span>,
                  formatDateTime(Date.parse(message.created_at), locale),
                ])}
              />
            )}
            {tab === "expenses" && (
              <AdminRecords
                empty={copy.empty}
                headers={[copy.expenses, copy.room, copy.amount, copy.created]}
                rows={filtered.expenses.map((expense) => [
                  expense.title,
                  expense.room_name,
                  <DongMoney key="amount" rial={Number(expense.amount_rial)} className="font-bold tabular-nums whitespace-nowrap" />,
                  formatDateTime(Date.parse(expense.created_at), locale),
                ])}
              />
            )}
            {tab === "receipts" && (
              filtered.receipts.length === 0 ? <EmptyState text={copy.empty} /> : (
                <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
                  {filtered.receipts.map((receipt) => (
                    <button
                      key={receipt.id}
                      type="button"
                      className="flex flex-col overflow-hidden rounded-2xl bg-surface text-start"
                      onClick={() => setPreview({ src: fileUrl(`/files/receipts/${receipt.id}`), room: receipt.room_name })}
                    >
                      <DeferredImage
                        src={fileUrl(`/files/receipts/${receipt.id}`)}
                        className="aspect-[4/3] w-full bg-sunken text-brand-ink"
                        imgClassName="aspect-[4/3] w-full object-cover object-top"
                        fallback={<Receipt size={28} weight="duotone" aria-hidden />}
                      />
                      <span className="flex flex-col gap-0.5 px-3 py-2.5">
                        <span className="truncate text-sm font-bold">{receipt.room_name}</span>
                        <span className="text-xs text-muted">{formatDateTime(Date.parse(receipt.created_at), locale)}</span>
                      </span>
                    </button>
                  ))}
                </div>
              )
            )}
            {tab === "cards" && (
              <AdminRecords
                empty={copy.empty}
                headers={[copy.rooms, copy.owner, copy.phone, copy.cards, copy.bank, copy.created]}
                rows={filtered.cards.map((room) => {
                  const bank = detectCardBank(room.card_number ?? "");
                  const bankName = bank ? (locale === "fa" ? bank.fa : bank.en) : t.dong.bankUnknown;
                  return [
                    room.name,
                    room.owner_nickname,
                    <Ltr key="phone">{formatPhoneDisplay(room.owner_phone, locale)}</Ltr>,
                    <Ltr key="card">{formatCardDisplay(room.card_number ?? "", locale)}</Ltr>,
                    bankName,
                    formatDateTime(Date.parse(room.created_at), locale),
                  ];
                })}
              />
            )}
          </>
        )}
      </main>

      {preview && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-ink/70 p-5" onClick={() => setPreview(null)}>
          <div className="flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-[24px] bg-surface" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
              <p className="truncate text-sm font-bold text-ink">{preview.room}</p>
              <button type="button" className="grid size-10 shrink-0 place-items-center rounded-full bg-sunken text-ink" aria-label={t.close} onClick={() => setPreview(null)}>
                <X size={18} aria-hidden />
              </button>
            </div>
            <DeferredImage
              src={preview.src}
              className="min-h-40 w-full bg-sunken text-brand-ink"
              imgClassName="max-h-[76dvh] w-full object-contain"
              fallback={<Receipt size={32} weight="duotone" aria-hidden />}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function Ltr({ children }: { children: ReactNode }) {
  return <span dir="ltr" className="inline-block tabular-nums">{children}</span>;
}

function EmptyState({ text }: { text: string }) {
  return <p className="rounded-2xl bg-surface px-4 py-8 text-center text-sm text-muted">{text}</p>;
}

function AdminRecords({ headers, rows, empty, wrap, rowHrefs, onOpen }: { headers: string[]; rows: ReactNode[][]; empty: string; wrap?: number; rowHrefs?: string[]; onOpen?: (href: string) => void }) {
  if (rows.length === 0) return <EmptyState text={empty} />;
  return (
    <>
      <div className="flex flex-col gap-2 md:hidden">
        {rows.map((row, index) => {
          const href = rowHrefs?.[index];
          const body = (
            <>
              <div className="text-base font-bold">{row[0]}</div>
              <dl className="mt-3 flex flex-col gap-2">
                {row.slice(1).map((cell, cellIndex) => (
                  <div key={cellIndex} className="flex items-start justify-between gap-3 text-sm">
                    <dt className="shrink-0 text-muted">{headers[cellIndex + 1]}</dt>
                    <dd className="min-w-0 text-end font-medium">{cell}</dd>
                  </div>
                ))}
              </dl>
            </>
          );
          return href ? (
            <Link key={index} href={href} className="rounded-2xl bg-surface p-4 active:scale-[0.99]">
              {body}
            </Link>
          ) : (
            <article key={index} className="rounded-2xl bg-surface p-4">
              {body}
            </article>
          );
        })}
      </div>
      <div className="hidden w-fit max-w-full self-start overflow-auto rounded-2xl bg-surface md:block">
        <table className="text-sm">
          <thead className="bg-sunken text-xs text-muted">
            <tr>
              {headers.map((header, index) => (
                <th key={header} className={`bg-sunken px-4 py-3 text-start font-semibold ${wrap === index ? "" : "whitespace-nowrap"}`}>{header}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => {
              const href = rowHrefs?.[index];
              return (
                <tr
                  key={index}
                  className={`border-t border-line/80 hover:bg-sunken/60 ${href ? "cursor-pointer" : ""}`}
                  onClick={href && onOpen ? () => onOpen(href) : undefined}
                >
                  {row.map((cell, cellIndex) => (
                    <td key={cellIndex} className={`px-4 py-3 align-top ${cellIndex === 0 ? "font-semibold" : ""} ${wrap === cellIndex ? "" : "whitespace-nowrap"}`}>
                      {href && cellIndex === 0 ? <Link href={href} className="font-semibold text-ink" onClick={(event) => event.stopPropagation()}>{cell}</Link> : cell}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
