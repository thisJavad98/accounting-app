"use client";

import {
  ArrowSquareOut,
  ChartPieSlice,
  ChatCircleText,
  Check,
  CheckCircle,
  Clock,
  Copy,
  CreditCard,
  Images,
  MagnifyingGlass,
  QrCode,
  Receipt,
  SignOut,
  Storefront,
  Trash,
  User,
  UsersThree,
  Wallet,
  WarningCircle,
  X,
  type Icon,
} from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { DeferredImage } from "@/components/deferred-image";
import { DongMoney } from "@/components/dong-money";
import { LogoWordmark } from "@/components/logo";
import { StoreProvider, useStore } from "@/components/store";
import { ToastViewport } from "@/components/toast";
import { inputClass, primaryButton, secondaryButton } from "@/components/ui";
import { detectCardBank } from "@/lib/card-bank";
import { formatDateTime } from "@/lib/dates";
import { dongFetch, DongApiError, fileUrl } from "@/lib/dong-api";
import { formatCardDisplay, formatPhoneDisplay } from "@/lib/dong-money";
import { formatNumber, toLatinDigits } from "@/lib/format";
import { orgPaymentReceiptUrl } from "@/lib/org-api";
import { formatToman } from "@/lib/org-config";
import type { OrgPlanId } from "@/lib/org-types";

type Overview = {
  users: { id: string; phone: string; nickname: string; created_at: string }[];
  rooms: { id: string; name: string; card_number: string | null; owner_nickname: string; owner_phone: string; created_at: string; deleted_at: string | null }[];
  messages: { id: string; body: string; room_name: string; nickname: string; created_at: string; deleted_at: string | null }[];
  expenses: { id: string; title: string; amount_rial: string; room_name: string; created_at: string }[];
  receipts: { id: string; room_name: string; created_at: string }[];
};

type AdminOrgAccount = {
  id: string;
  cafeName: string;
  phone: string;
  plan: OrgPlanId;
  storedPlan: OrgPlanId;
  planNote: string | null;
  planStartedAt: string | null;
  planExpiresAt: string | null;
  blocked: boolean;
  createdAt: string;
  updatedAt: string;
  groups: number;
  limit: number | null;
  totalGroups: number;
  pendingRequests: number;
};

type AdminOrgGroup = {
  id: string;
  name: string;
  accountId: string;
  cafeName: string;
  phone: string;
  totalRial: number;
  inviteToken: string;
  createdAt: string;
  deletedAt: string | null;
  receiptCount: number;
  memberCount: number;
  splitCount: number;
};

type AdminOrgPaymentRequest = {
  id: string;
  accountId: string;
  cafeName: string;
  phone: string;
  plan: "pro" | "max";
  amountToman: number;
  note: string;
  hasReceipt: boolean;
  status: "pending" | "approved" | "rejected";
  adminNote: string;
  createdAt: string;
  reviewedAt: string | null;
};

type AdminOrgOverview = {
  accounts: AdminOrgAccount[];
  groups: AdminOrgGroup[];
  paymentRequests: AdminOrgPaymentRequest[];
  stats: {
    accounts: number;
    activeGroups: number;
    totalGroups: number;
    receipts: number;
    pendingRequests: number;
    approvedRevenueToman: number;
    plans: Record<OrgPlanId, number>;
  };
};

type AdminOrgGroupDetail = {
  group: {
    id: string;
    name: string;
    accountId: string;
    cafeName: string;
    phone: string;
    totalRial: number;
    inviteToken: string;
    createdAt: string;
    updatedAt: string;
    deletedAt: string | null;
  };
  receipts: { id: string; createdAt: string }[];
  members: { id: string; displayName: string; joinedAt: string; amountRial: number | null; paid: boolean; paidAt: string | null }[];
};

type Tab =
  | "overview"
  | "orgAccounts"
  | "orgGroups"
  | "orgPayments"
  | "users"
  | "rooms"
  | "messages"
  | "expenses"
  | "receipts"
  | "cards";

const ORG_TABS: Tab[] = ["overview", "orgAccounts", "orgGroups", "orgPayments"];
const PERSONAL_TABS: Tab[] = ["users", "rooms", "messages", "expenses", "receipts", "cards"];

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
  const oc = copy.org;
  const locale = settings.locale;
  const [ready, setReady] = useState(false);
  const [authed, setAuthed] = useState(false);
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);
  const [data, setData] = useState<Overview | null>(null);
  const [orgData, setOrgData] = useState<AdminOrgOverview | null>(null);
  const [dataError, setDataError] = useState("");
  const [orgError, setOrgError] = useState("");
  const [tab, setTab] = useState<Tab>("overview");
  const [query, setQuery] = useState("");
  const [preview, setPreview] = useState<{ src: string; room: string } | null>(null);
  const [notice, setNotice] = useState("");
  const [manageAccount, setManageAccount] = useState<AdminOrgAccount | null>(null);
  const [detailGroup, setDetailGroup] = useState<AdminOrgGroupDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const loadPersonal = useCallback(async () => {
    try {
      const overview = await dongFetch("/admin/overview");
      setData(overview);
      setDataError("");
    } catch (err) {
      if (err instanceof DongApiError && err.status === 401) {
        setAuthed(false);
        return;
      }
      setDataError(copy.loadError);
    }
  }, [copy.loadError]);

  const loadOrg = useCallback(async () => {
    try {
      const overview = await dongFetch("/admin/org/overview");
      setOrgData(overview);
      setOrgError("");
    } catch (err) {
      if (err instanceof DongApiError && err.status === 401) {
        setAuthed(false);
        return;
      }
      setOrgError(oc.loadOrgError);
    }
  }, [oc.loadOrgError]);

  const loadAll = useCallback(async () => {
    await Promise.all([loadPersonal(), loadOrg()]);
  }, [loadOrg, loadPersonal]);

  useEffect(() => {
    void dongFetch("/admin/me")
      .then(() => {
        setAuthed(true);
        return loadAll();
      })
      .catch(() => setAuthed(false))
      .finally(() => setReady(true));
    // Load once when the panel opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 2400);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!preview) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPreview(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [preview]);

  useEffect(() => {
    if (!manageAccount && !detailGroup) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (manageAccount) setManageAccount(null);
      if (detailGroup) setDetailGroup(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [detailGroup, manageAccount]);

  async function login(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setLoggingIn(true);
    try {
      await dongFetch("/admin/login", { method: "POST", body: JSON.stringify({ phone, password }) });
      setAuthed(true);
      await loadAll();
    } catch (err) {
      if (err instanceof DongApiError && (err.status === 429 || err.code === "rate_limited")) setError(copy.rateLimited);
      else if (err instanceof DongApiError && err.code === "invalid_credentials") setError(copy.invalid);
      else setError(copy.loadError);
    } finally {
      setLoggingIn(false);
    }
  }

  async function logout() {
    await dongFetch("/admin/logout", { method: "POST" }).catch(() => undefined);
    setAuthed(false);
    setData(null);
    setOrgData(null);
    setQuery("");
    setTab("overview");
    setManageAccount(null);
    setDetailGroup(null);
  }

  async function openGroupDetail(groupId: string) {
    setDetailLoading(true);
    try {
      const detail = await dongFetch(`/admin/org/groups/${groupId}`);
      setDetailGroup(detail);
    } catch {
      setNotice(oc.actionError);
    } finally {
      setDetailLoading(false);
    }
  }

  const filtered = useMemo(() => {
    if (!data || !orgData) return null;
    const q = query.trim().toLowerCase();
    const match = (...values: (string | null | undefined)[]) => !q || values.some((value) => (value ?? "").toLowerCase().includes(q));
    return {
      users: data.users.filter((row) => match(row.nickname, row.phone)),
      rooms: data.rooms.filter((row) => match(row.name, row.owner_nickname, row.owner_phone)),
      messages: data.messages.filter((row) => match(row.room_name, row.nickname, row.body)),
      expenses: data.expenses.filter((row) => match(row.room_name, row.title)),
      receipts: data.receipts.filter((row) => match(row.room_name)),
      cards: data.rooms.filter((row) => row.card_number && match(row.name, row.owner_nickname, row.owner_phone, row.card_number, formatCardDisplay(row.card_number ?? "", "en"))),
      orgAccounts: orgData.accounts.filter((row) => match(row.cafeName, row.phone, row.planNote, row.storedPlan)),
      orgGroups: orgData.groups.filter((row) => match(row.name, row.cafeName, row.phone)),
      orgPayments: orgData.paymentRequests.filter((row) => match(row.cafeName, row.phone, row.plan, row.note, row.adminNote)),
    };
  }, [data, orgData, query]);

  if (!ready) {
    return (
      <div className="grid min-h-[100dvh] place-items-center bg-bg px-5">
        <div className="h-44 w-full max-w-md animate-pulse rounded-[28px] bg-sunken motion-reduce:animate-none" />
      </div>
    );
  }

  if (!authed) {
    return (
      <div className="relative grid min-h-[100dvh] place-items-center overflow-hidden bg-bg px-5 py-10">
        <div aria-hidden className="pointer-events-none absolute -top-32 end-[-10%] size-[420px] rounded-full bg-brand-soft blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-32 start-[-10%] size-[320px] rounded-full bg-brand/10 blur-3xl" />
        <form
          className="relative flex w-full max-w-md flex-col gap-5 rounded-[28px] border border-line bg-surface p-6 sm:p-8"
          onSubmit={(event) => void login(event)}
        >
          <div className="flex items-center justify-between gap-3">
            <LogoWordmark height={30} alt={t.appName} tone="orange" />
            <span className="rounded-full bg-brand-soft px-3 py-1.5 text-xs font-bold text-brand-ink">{copy.brand}</span>
          </div>
          <div>
            <h1 className="text-2xl font-black tracking-tight sm:text-3xl">{copy.loginTitle}</h1>
            <p className="mt-1.5 text-sm leading-relaxed text-muted">{copy.title}</p>
          </div>
          <label className="flex flex-col gap-2 text-sm font-semibold">
            {copy.phone}
            <input
              className={inputClass}
              type="tel"
              dir="ltr"
              autoComplete="username"
              value={phone}
              disabled={loggingIn}
              onChange={(e) => setPhone(e.target.value)}
            />
          </label>
          <label className="flex flex-col gap-2 text-sm font-semibold">
            {copy.password}
            <input
              className={inputClass}
              type="password"
              autoComplete="current-password"
              value={password}
              disabled={loggingIn}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {error && <p className="rounded-2xl bg-danger/10 px-4 py-3 text-sm font-semibold text-danger" role="alert">{error}</p>}
          <button className={primaryButton} type="submit" disabled={loggingIn}>{copy.login}</button>
        </form>
      </div>
    );
  }

  const orgTab = ORG_TABS.includes(tab);
  const pendingCount = orgData?.paymentRequests.filter((request) => request.status === "pending").length ?? 0;
  const counts: Record<Tab, number> = {
    overview: pendingCount,
    orgAccounts: orgData?.accounts.length ?? 0,
    orgGroups: orgData?.groups.length ?? 0,
    orgPayments: pendingCount,
    users: data?.users.length ?? 0,
    rooms: data?.rooms.length ?? 0,
    messages: data?.messages.length ?? 0,
    expenses: data?.expenses.length ?? 0,
    receipts: data?.receipts.length ?? 0,
    cards: data?.rooms.filter((room) => room.card_number).length ?? 0,
  };
  const labels: Record<Tab, string> = {
    overview: oc.overview,
    orgAccounts: oc.accounts,
    orgGroups: oc.groups,
    orgPayments: oc.payments,
    users: copy.users,
    rooms: copy.rooms,
    messages: copy.messages,
    expenses: copy.expenses,
    receipts: copy.receipts,
    cards: copy.cards,
  };
  const tabIcons: Record<Tab, Icon> = {
    overview: ChartPieSlice,
    orgAccounts: Storefront,
    orgGroups: QrCode,
    orgPayments: CreditCard,
    users: User,
    rooms: UsersThree,
    messages: ChatCircleText,
    expenses: Wallet,
    receipts: Images,
    cards: CreditCard,
  };

  const visibleCount = !filtered ? 0
    : tab === "overview" ? 0
    : tab === "orgAccounts" ? filtered.orgAccounts.length
    : tab === "orgGroups" ? filtered.orgGroups.length
    : tab === "orgPayments" ? filtered.orgPayments.length
    : tab === "users" ? filtered.users.length
    : tab === "rooms" ? filtered.rooms.length
    : tab === "messages" ? filtered.messages.length
    : tab === "expenses" ? filtered.expenses.length
    : tab === "receipts" ? filtered.receipts.length
    : filtered.cards.length;

  const navItem = (id: Tab) => {
    const Icon = tabIcons[id];
    const count = counts[id];
    const showCount = id !== "overview" && id !== "orgPayments";
    return (
      <button
        key={id}
        type="button"
        className={`inline-flex h-11 shrink-0 items-center gap-2.5 rounded-full px-4 text-sm font-semibold transition-colors ${
          tab === id ? "bg-brand text-on-brand" : "text-muted hover:bg-sunken hover:text-ink"
        }`}
        aria-current={tab === id ? "page" : undefined}
        onClick={() => {
          setTab(id);
          setQuery("");
        }}
      >
        <Icon size={18} weight={tab === id ? "fill" : "regular"} aria-hidden />
        <span className="whitespace-nowrap">{labels[id]}</span>
        {showCount && (
          <span className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${tab === id ? "bg-on-brand/15 text-on-brand" : "bg-sunken text-muted"}`}>
            {formatNumber(count, locale, 0)}
          </span>
        )}
        {!showCount && id !== "overview" && count > 0 && (
          <span className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${tab === id ? "bg-on-brand/15 text-on-brand" : "bg-warning/15 text-warning"}`}>
            {formatNumber(count, locale, 0)}
          </span>
        )}
      </button>
    );
  };

  return (
    <div className="min-h-[100dvh] overflow-x-clip bg-bg">
      <header className="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span className="shrink-0"><LogoWordmark height={28} alt={t.appName} tone="orange" /></span>
            <div className="min-w-0">
              <h1 className="truncate text-base font-black tracking-tight sm:text-lg">{copy.title}</h1>
              <p className="hidden text-xs font-medium text-muted sm:block">{copy.brand}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {pendingCount > 0 && (
              <button
                type="button"
                onClick={() => setTab("orgPayments")}
                className="hidden h-10 items-center gap-1.5 rounded-full bg-warning/15 px-3.5 text-sm font-bold text-warning sm:inline-flex"
              >
                <WarningCircle size={17} weight="fill" aria-hidden />
                {formatNumber(pendingCount, locale, 0)}
              </button>
            )}
            <button
              type="button"
              className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full bg-sunken px-4 text-sm font-semibold text-ink transition-colors hover:bg-line"
              onClick={() => void logout()}
            >
              <SignOut size={17} aria-hidden />
              {copy.logout}
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-5 sm:px-6 lg:flex-row lg:items-start lg:gap-6">
        <aside className="lg:sticky lg:top-24 lg:w-60 lg:shrink-0">
          <div className="flex gap-2 overflow-x-auto pb-1 lg:hidden">
            {ORG_TABS.map(navItem)}
            <span className="mx-1 h-11 w-px shrink-0 bg-line" aria-hidden />
            {PERSONAL_TABS.map(navItem)}
          </div>
          <nav className="hidden flex-col gap-5 rounded-[24px] border border-line bg-surface p-3 lg:flex" aria-label={copy.title}>
            <div className="flex flex-col gap-1">
              <p className="px-3 pb-1 pt-2 text-[11px] font-bold text-brand-ink">{oc.sectionOrg}</p>
              {ORG_TABS.map(navItem)}
            </div>
            <div className="flex flex-col gap-1 border-t border-line pt-4">
              <p className="px-3 pb-1 text-[11px] font-bold text-muted">{oc.sectionPersonal}</p>
              {PERSONAL_TABS.map(navItem)}
            </div>
          </nav>
        </aside>

        <main className="flex min-w-0 flex-1 flex-col gap-4">
          {tab === "overview" ? (
            orgData ? (
              <OverviewView
                orgData={orgData}
                personal={data}
                locale={locale}
                copy={copy}
                onGoToPayments={() => setTab("orgPayments")}
                onGoToAccounts={() => setTab("orgAccounts")}
              />
            ) : (
              <OrgErrorPanel message={orgError || oc.loadOrgError} retryLabel={copy.retry} onRetry={() => void loadOrg()} />
            )
          ) : (
            <>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <label className="relative min-w-0 flex-1">
                  <span className="sr-only">{copy.search}</span>
                  <MagnifyingGlass size={18} aria-hidden className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-muted" />
                  <input
                    className={`${inputClass} ps-11 text-start ${query ? "pe-11" : ""}`}
                    value={query}
                    placeholder={orgTab ? oc.searchOrgPlaceholder : copy.searchPlaceholder}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                  {query && (
                    <button
                      type="button"
                      className="absolute end-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-muted hover:bg-sunken"
                      aria-label={t.close}
                      onClick={() => setQuery("")}
                    >
                      <X size={16} aria-hidden />
                    </button>
                  )}
                </label>
                <p className="shrink-0 text-sm font-semibold text-muted">{copy.results(formatNumber(visibleCount, locale, 0))}</p>
              </div>

              {orgTab && orgError && !orgData && (
                <OrgErrorPanel message={orgError} retryLabel={copy.retry} onRetry={() => void loadOrg()} />
              )}

              {tab !== "orgAccounts" && tab !== "orgGroups" && tab !== "orgPayments" && !data && (
                <OrgErrorPanel message={dataError || copy.loadError} retryLabel={copy.retry} onRetry={() => void loadPersonal()} />
              )}

              {dataError && data && !orgTab && (
                <p className="rounded-2xl bg-danger/10 px-4 py-3 text-sm font-semibold text-danger" role="alert">{dataError}</p>
              )}

              {tab === "orgAccounts" && orgData && filtered && (
                <OrgAccountsSection
                  accounts={filtered.orgAccounts}
                  locale={locale}
                  copy={copy}
                  onReload={() => void loadOrg()}
                  onManage={setManageAccount}
                  onNotice={setNotice}
                />
              )}
              {tab === "orgGroups" && orgData && filtered && (
                <OrgGroupsSection
                  groups={filtered.orgGroups}
                  locale={locale}
                  copy={copy}
                  detailLoading={detailLoading}
                  onOpenDetail={(id) => void openGroupDetail(id)}
                  onReload={() => void loadOrg()}
                  onNotice={setNotice}
                />
              )}
              {tab === "orgPayments" && orgData && filtered && (
                <OrgPaymentsSection
                  requests={filtered.orgPayments}
                  locale={locale}
                  copy={copy}
                  onReload={() => void loadOrg()}
                  onNotice={setNotice}
                />
              )}

              {!orgTab && data && filtered && (
                <>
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
                      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
                        {filtered.receipts.map((receipt) => (
                          <button
                            key={receipt.id}
                            type="button"
                            className="flex flex-col overflow-hidden rounded-2xl border border-line bg-surface text-start transition-transform active:scale-[0.99]"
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
            </>
          )}
        </main>
      </div>

      {notice && (
        <p className="fixed inset-x-4 bottom-6 z-50 mx-auto flex w-fit max-w-[90vw] items-center gap-2 rounded-full bg-ink px-5 py-3 text-sm font-semibold text-bg shadow-lg" role="status">
          <Check size={17} weight="bold" className="text-brand" aria-hidden />
          {notice}
        </p>
      )}

      {preview && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-ink/70 p-3 sm:p-5" onClick={() => setPreview(null)}>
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

      {manageAccount && (
        <ManageAccountModal
          account={manageAccount}
          locale={locale}
          copy={copy}
          onClose={() => setManageAccount(null)}
          onSaved={() => {
            setManageAccount(null);
            setNotice(oc.saved);
            void loadOrg();
          }}
        />
      )}

      {detailGroup && (
        <GroupDetailModal group={detailGroup} locale={locale} copy={copy} onClose={() => setDetailGroup(null)} />
      )}
    </div>
  );
}

function OrgErrorPanel({ message, retryLabel, onRetry }: { message: string; retryLabel: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-[24px] bg-surface p-5">
      <p className="text-sm font-semibold text-danger" role="alert">{message}</p>
      <button type="button" className={secondaryButton} onClick={onRetry}>{retryLabel}</button>
    </div>
  );
}

function OverviewView({
  orgData,
  personal,
  locale,
  copy,
  onGoToPayments,
  onGoToAccounts,
}: {
  orgData: AdminOrgOverview;
  personal: Overview | null;
  locale: "fa" | "en";
  copy: ReturnType<typeof useStore>["t"]["admin"];
  onGoToPayments: () => void;
  onGoToAccounts: () => void;
}) {
  const oc = copy.org;
  const pending = orgData.paymentRequests.filter((request) => request.status === "pending");
  const stats = orgData.stats;
  const cards = [
    { label: oc.statAccounts, value: formatNumber(stats.accounts, locale, 0), icon: Storefront, tone: "brand" as const },
    { label: oc.statActiveGroups, value: formatNumber(stats.activeGroups, locale, 0), icon: QrCode, tone: "ink" as const },
    { label: oc.statPending, value: formatNumber(stats.pendingRequests, locale, 0), icon: Clock, tone: "warning" as const },
    { label: oc.statRevenue, value: formatNumber(stats.approvedRevenueToman, locale, 0), suffix: locale === "fa" ? "تومان" : "toman", icon: CreditCard, tone: "success" as const },
    { label: oc.statReceipts, value: formatNumber(stats.receipts, locale, 0), icon: Receipt, tone: "brand" as const },
    { label: oc.statPersonalUsers, value: formatNumber(personal?.users.length ?? 0, locale, 0), icon: User, tone: "ink" as const },
    { label: oc.statPersonalRooms, value: formatNumber(personal?.rooms.length ?? 0, locale, 0), icon: UsersThree, tone: "ink" as const },
  ];
  const planOrder: OrgPlanId[] = ["free", "pro", "max"];
  const totalAccounts = Math.max(stats.accounts, 1);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;
          const toneClass =
            card.tone === "brand"
              ? "bg-brand-soft text-brand-ink"
              : card.tone === "warning"
                ? "bg-warning/15 text-warning"
                : card.tone === "success"
                  ? "bg-success/15 text-success"
                  : "bg-sunken text-ink";
          return (
            <article key={card.label} className="flex min-w-0 flex-col gap-3 rounded-[24px] border border-line bg-surface p-4 sm:p-5">
              <span className={`inline-flex size-10 shrink-0 items-center justify-center rounded-2xl ${toneClass}`}>
                <Icon size={21} weight="duotone" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-muted">{card.label}</p>
                <p className="mt-1 flex flex-wrap items-baseline gap-x-1 text-xl font-black tabular-nums tracking-tight sm:text-2xl">
                  <span className="whitespace-nowrap">{card.value}</span>
                  {card.suffix && <span className="text-xs font-semibold text-muted">{card.suffix}</span>}
                </p>
              </div>
            </article>
          );
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        <section className="flex min-w-0 flex-col gap-4 rounded-[24px] border border-line bg-surface p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-black tracking-tight">{oc.pendingTitle}</h2>
            {pending.length > 0 && (
              <button type="button" onClick={onGoToPayments} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-brand-soft px-3.5 text-xs font-bold text-brand-ink">
                {oc.reviewNow}
                <ArrowSquareOut size={14} aria-hidden />
              </button>
            )}
          </div>
          {pending.length === 0 ? (
            <div className="flex items-center gap-3 rounded-2xl bg-sunken px-4 py-4 text-sm text-muted">
              <CheckCircle size={20} weight="duotone" className="shrink-0 text-success" aria-hidden />
              {oc.pendingEmpty}
            </div>
          ) : (
            <ul className="flex flex-col gap-2">
              {pending.slice(0, 4).map((request) => (
                <li key={request.id} className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-2xl bg-bg p-3.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold">{request.cafeName}</p>
                    <p className="text-xs text-muted">
                      {copy.org.plan} {request.plan === "pro" ? (locale === "fa" ? "پرو" : "Pro") : (locale === "fa" ? "مکس" : "Max")} · {formatNumber(request.amountToman, locale, 0)} {locale === "fa" ? "تومان" : "toman"}
                    </p>
                  </div>
                  <button type="button" onClick={onGoToPayments} className="inline-flex h-9 shrink-0 items-center rounded-full bg-brand px-4 text-xs font-bold text-on-brand">
                    {oc.reviewNow}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="flex min-w-0 flex-col gap-4 rounded-[24px] border border-line bg-surface p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-black tracking-tight">{oc.planDistribution}</h2>
            <button type="button" onClick={onGoToAccounts} className="inline-flex h-9 items-center rounded-full bg-sunken px-3.5 text-xs font-bold text-ink">
              {oc.accounts}
            </button>
          </div>
          <div className="flex flex-col gap-4">
            {planOrder.map((plan) => {
              const count = stats.plans[plan] ?? 0;
              const percent = Math.round((count / totalAccounts) * 100);
              const barColor = plan === "free" ? "bg-muted" : plan === "pro" ? "bg-brand" : "bg-ink";
              return (
                <div key={plan} className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="font-bold">{locale === "fa" ? { free: "رایگان", pro: "پرو", max: "مکس" }[plan] : { free: "Free", pro: "Pro", max: "Max" }[plan]}</span>
                    <span className="tabular-nums text-muted">{formatNumber(count, locale, 0)} · {formatNumber(percent, locale, 0)}%</span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-sunken" aria-hidden>
                    <div className={`h-full rounded-full ${barColor}`} style={{ width: `${percent}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <section className="flex min-w-0 flex-col gap-4 rounded-[24px] border border-line bg-surface p-5">
        <h2 className="text-lg font-black tracking-tight">{oc.groups}</h2>
        {orgData.groups.length === 0 ? (
          <EmptyState text={copy.empty} />
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {orgData.groups.slice(0, 6).map((group) => (
              <div key={group.id} className="flex min-w-0 items-center justify-between gap-3 rounded-2xl bg-bg p-3.5">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand-ink">
                    <QrCode size={19} weight="duotone" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold">{group.name}</p>
                    <p className="truncate text-xs text-muted">{group.cafeName}{group.deletedAt ? ` · ${oc.deletedGroup}` : ""}</p>
                  </div>
                </div>
                <span className="shrink-0 whitespace-nowrap text-sm font-black tabular-nums">{formatToman(group.totalRial, locale)}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function OrgAccountsSection({
  accounts,
  locale,
  copy,
  onReload,
  onManage,
  onNotice,
}: {
  accounts: AdminOrgAccount[];
  locale: "fa" | "en";
  copy: ReturnType<typeof useStore>["t"]["admin"];
  onReload: () => void;
  onManage: (account: AdminOrgAccount) => void;
  onNotice: (message: string) => void;
}) {
  const oc = copy.org;
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function toggleBlock(account: AdminOrgAccount) {
    setBusyId(account.id);
    try {
      await dongFetch(`/admin/org/accounts/${account.id}`, {
        method: "PATCH",
        body: JSON.stringify({ blocked: !account.blocked }),
      });
      onNotice(oc.saved);
      onReload();
    } catch {
      onNotice(oc.actionError);
    } finally {
      setBusyId(null);
    }
  }

  async function deleteAccount(account: AdminOrgAccount) {
    setBusyId(account.id);
    try {
      await dongFetch(`/admin/org/accounts/${account.id}`, { method: "DELETE" });
      setConfirmId(null);
      onNotice(oc.saved);
      onReload();
    } catch {
      onNotice(oc.actionError);
    } finally {
      setBusyId(null);
    }
  }

  if (accounts.length === 0) return <EmptyState text={copy.empty} />;

  return (
    <div className="flex flex-col gap-3">
      {accounts.map((account) => {
        const planLabel = locale === "fa" ? { free: "رایگان", pro: "پرو", max: "مکس" }[account.plan] : { free: "Free", pro: "Pro", max: "Max" }[account.plan];
        const storedLabel = locale === "fa" ? { free: "رایگان", pro: "پرو", max: "مکس" }[account.storedPlan] : { free: "Free", pro: "Pro", max: "Max" }[account.storedPlan];
        const planClass =
          account.plan === "max"
            ? "bg-ink text-bg"
            : account.plan === "pro"
              ? "bg-brand-soft text-brand-ink"
              : "bg-sunken text-ink";
        const expiry = account.planExpiresAt ? formatDateTime(Date.parse(account.planExpiresAt), locale) : oc.permanent;
        const busy = busyId === account.id;
        return (
          <article key={account.id} className="flex flex-col gap-4 rounded-[24px] border border-line bg-surface p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand-ink">
                  <Storefront size={22} weight="duotone" aria-hidden />
                </span>
                <div className="min-w-0">
                  <h3 className="truncate text-base font-black tracking-tight">{account.cafeName}</h3>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                    <Ltr>{formatPhoneDisplay(account.phone, locale)}</Ltr>
                    <span aria-hidden>·</span>
                    <span>{formatDateTime(Date.parse(account.createdAt), locale)}</span>
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full px-3 py-1.5 text-xs font-bold ${planClass}`}>{planLabel}</span>
                {account.storedPlan !== account.plan && (
                  <span className="rounded-full bg-warning/15 px-2.5 py-1 text-xs font-bold text-warning">{oc.expired} · {storedLabel}</span>
                )}
                <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${account.blocked ? "bg-danger/10 text-danger" : "bg-success/15 text-success"}`}>
                  <span className={`size-1.5 rounded-full ${account.blocked ? "bg-danger" : "bg-success"}`} aria-hidden />
                  {account.blocked ? oc.blocked : oc.active}
                </span>
                {account.pendingRequests > 0 && (
                  <span className="rounded-full bg-warning/15 px-2.5 py-1 text-xs font-bold text-warning">
                    {formatNumber(account.pendingRequests, locale, 0)} {oc.statusPending}
                  </span>
                )}
              </div>
            </div>

            <dl className="grid gap-3 rounded-2xl bg-bg p-3.5 text-sm sm:grid-cols-3">
              <div className="flex flex-col gap-0.5">
                <dt className="text-xs font-semibold text-muted">{oc.usage}</dt>
                <dd className="font-bold tabular-nums">
                  {formatNumber(account.groups, locale, 0)}
                  <span className="text-muted"> / {account.limit === null ? (locale === "fa" ? "نامحدود" : "Unlimited") : formatNumber(account.limit, locale, 0)}</span>
                </dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="text-xs font-semibold text-muted">{oc.expires}</dt>
                <dd className="font-bold">{expiry}</dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="text-xs font-semibold text-muted">{oc.planNote}</dt>
                <dd className="break-words font-medium text-muted">{account.planNote || "—"}</dd>
              </div>
            </dl>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onManage(account)}
                className="inline-flex h-10 items-center rounded-full bg-button-primary px-4 text-sm font-bold text-button-primary-text"
              >
                {oc.manage}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void toggleBlock(account)}
                className="inline-flex h-10 items-center rounded-full bg-button-secondary px-4 text-sm font-semibold text-button-secondary-text disabled:opacity-50"
              >
                {account.blocked ? oc.unblock : oc.block}
              </button>
              {confirmId === account.id ? (
                <span className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void deleteAccount(account)}
                    className="inline-flex h-10 items-center rounded-full bg-danger px-4 text-sm font-bold text-white disabled:opacity-50"
                  >
                    {oc.deleteConfirm}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmId(null)}
                    className="inline-flex h-10 items-center rounded-full bg-sunken px-4 text-sm font-semibold text-ink"
                  >
                    {locale === "fa" ? "انصراف" : "Cancel"}
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmId(account.id)}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full bg-danger/10 px-4 text-sm font-bold text-danger"
                >
                  <Trash size={16} aria-hidden />
                  {oc.delete}
                </button>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}

function ManageAccountModal({
  account,
  locale,
  copy,
  onClose,
  onSaved,
}: {
  account: AdminOrgAccount;
  locale: "fa" | "en";
  copy: ReturnType<typeof useStore>["t"]["admin"];
  onClose: () => void;
  onSaved: () => void;
}) {
  const oc = copy.org;
  const [cafeName, setCafeName] = useState(account.cafeName);
  const [plan, setPlan] = useState<OrgPlanId>(account.plan);
  const [duration, setDuration] = useState("");
  const [note, setNote] = useState(account.planNote ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function parseDurationInput(): number | null | undefined | "invalid" {
    const raw = toLatinDigits(duration).trim();
    if (!raw) return undefined;
    if (raw === "permanent") return null;
    if (!/^\d+$/.test(raw)) return "invalid";
    const days = Number(raw);
    if (!Number.isInteger(days) || days <= 0 || days > 3650) return "invalid";
    return days;
  }

  async function apply(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    const name = cafeName.trim().replace(/\s+/g, " ");
    if (name.length < 2 || name.length > 60) {
      setError(oc.actionError);
      return;
    }
    let durationDays: number | null | undefined;
    if (plan !== "free") {
      const parsed = parseDurationInput();
      if (parsed === "invalid") {
        setError(oc.actionError);
        return;
      }
      durationDays = parsed;
    }
    setBusy(true);
    try {
      if (name !== account.cafeName) {
        await dongFetch(`/admin/org/accounts/${account.id}`, {
          method: "PATCH",
          body: JSON.stringify({ cafeName: name }),
        });
      }
      const data = await dongFetch(`/admin/org/accounts/${account.id}/plan`, {
        method: "POST",
        body: JSON.stringify({ plan, durationDays, note }),
      });
      if (!data?.account) throw new Error("failed");
      onSaved();
    } catch {
      setError(oc.actionError);
    } finally {
      setBusy(false);
    }
  }

  async function revokeSessions() {
    setBusy(true);
    setError("");
    try {
      await dongFetch(`/admin/org/accounts/${account.id}`, {
        method: "PATCH",
        body: JSON.stringify({ revokeSessions: true }),
      });
      onSaved();
    } catch {
      setError(oc.actionError);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-ink/70 p-3 sm:p-4" onClick={onClose}>
      <form
        className="flex max-h-[92dvh] w-full max-w-lg flex-col gap-4 overflow-y-auto rounded-[24px] bg-surface p-4 sm:p-6"
        onClick={(event) => event.stopPropagation()}
        onSubmit={(event) => void apply(event)}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-black tracking-tight">{oc.manageTitle}</h2>
            <p className="mt-0.5 text-sm text-muted">{account.cafeName} · <Ltr>{formatPhoneDisplay(account.phone, locale)}</Ltr></p>
          </div>
          <button type="button" onClick={onClose} className="grid size-10 shrink-0 place-items-center rounded-full bg-sunken text-ink" aria-label={copy.org.manage}>
            <X size={18} aria-hidden />
          </button>
        </div>

        <label className="flex flex-col gap-2 text-sm font-semibold">
          {oc.cafeName}
          <input className={inputClass} value={cafeName} disabled={busy} onChange={(event) => setCafeName(event.target.value)} />
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-2 text-sm font-semibold">
            {oc.planLabel}
            <select className={inputClass} value={plan} disabled={busy} onChange={(event) => setPlan(event.target.value as OrgPlanId)}>
              <option value="free">{locale === "fa" ? "رایگان (۱۰ گروه)" : "Free (10 groups)"}</option>
              <option value="pro">{locale === "fa" ? "پرو (۲۰۰ گروه)" : "Pro (200 groups)"}</option>
              <option value="max">{locale === "fa" ? "مکس (نامحدود)" : "Max (unlimited)"}</option>
            </select>
          </label>
          <label className="flex flex-col gap-2 text-sm font-semibold">
            {oc.durationLabel}
            <input
              className={inputClass}
              inputMode="numeric"
              dir="ltr"
              placeholder={oc.durationPlaceholder}
              value={duration}
              disabled={busy || plan === "free"}
              onChange={(event) => setDuration(event.target.value)}
              aria-describedby="plan-duration-help"
            />
          </label>
        </div>
        <p id="plan-duration-help" className="-mt-1 text-xs leading-relaxed text-muted">{oc.durationHelper}</p>

        <label className="flex flex-col gap-2 text-sm font-semibold">
          {oc.planNoteLabel}
          <textarea
            className={`${inputClass} min-h-20 resize-y`}
            value={note}
            maxLength={300}
            disabled={busy}
            onChange={(event) => setNote(event.target.value)}
          />
        </label>

        {error && <p className="rounded-2xl bg-danger/10 px-4 py-3 text-sm font-semibold text-danger" role="alert">{error}</p>}

        <div className="flex flex-wrap items-center gap-2">
          <button className={`${primaryButton} !w-auto`} type="submit" disabled={busy}>
            {busy ? oc.applying : oc.applyPlan}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void revokeSessions()}
            className="inline-flex h-13 items-center rounded-full bg-button-secondary px-5 text-sm font-semibold text-button-secondary-text disabled:opacity-50"
          >
            {oc.revokeSessions}
          </button>
        </div>
      </form>
    </div>
  );
}

function OrgGroupsSection({
  groups,
  locale,
  copy,
  detailLoading,
  onOpenDetail,
  onReload,
  onNotice,
}: {
  groups: AdminOrgGroup[];
  locale: "fa" | "en";
  copy: ReturnType<typeof useStore>["t"]["admin"];
  detailLoading: boolean;
  onOpenDetail: (id: string) => void;
  onReload: () => void;
  onNotice: (message: string) => void;
}) {
  const oc = copy.org;
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function copyLink(group: AdminOrgGroup) {
    const link = `${window.location.origin}/plus/join/${group.inviteToken}`;
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      const input = document.createElement("textarea");
      input.value = link;
      input.style.position = "fixed";
      input.style.opacity = "0";
      document.body.appendChild(input);
      input.select();
      document.execCommand("copy");
      input.remove();
    }
    onNotice(oc.copied);
  }

  async function deleteGroup(group: AdminOrgGroup) {
    setBusyId(group.id);
    try {
      await dongFetch(`/admin/org/groups/${group.id}`, { method: "DELETE" });
      setConfirmId(null);
      onNotice(oc.saved);
      onReload();
    } catch {
      onNotice(oc.actionError);
    } finally {
      setBusyId(null);
    }
  }

  if (groups.length === 0) return <EmptyState text={copy.empty} />;

  return (
    <div className="flex flex-col gap-3">
      {groups.map((group) => {
        const busy = busyId === group.id;
        return (
          <article key={group.id} className={`flex flex-col gap-4 rounded-[24px] border border-line bg-surface p-4 sm:p-5 ${group.deletedAt ? "opacity-75" : ""}`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand-ink">
                  <QrCode size={22} weight="duotone" aria-hidden />
                </span>
                <div className="min-w-0">
                  <h3 className="flex min-w-0 max-w-full flex-wrap items-center gap-2 text-base font-black tracking-tight">
                    <span className="min-w-0 max-w-full truncate">{group.name}</span>
                    {group.deletedAt && <span className="rounded-full bg-sunken px-2 py-0.5 text-[11px] font-bold text-muted">{oc.deletedGroup}</span>}
                  </h3>
                  <p className="mt-0.5 text-xs text-muted">
                    {group.cafeName} · <Ltr>{formatPhoneDisplay(group.phone, locale)}</Ltr> · {formatDateTime(Date.parse(group.createdAt), locale)}
                  </p>
                </div>
              </div>
              <span className="text-base font-black tabular-nums">{formatToman(group.totalRial, locale)} {locale === "fa" ? "تومان" : "toman"}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="whitespace-nowrap rounded-full bg-sunken px-3 py-1 text-xs font-semibold text-muted">{oc.receipts}: <span className="font-bold text-ink tabular-nums">{formatNumber(group.receiptCount, locale, 0)}</span></span>
              <span className="whitespace-nowrap rounded-full bg-sunken px-3 py-1 text-xs font-semibold text-muted">{oc.members}: <span className="font-bold text-ink tabular-nums">{formatNumber(group.memberCount, locale, 0)}</span></span>
              <span className="whitespace-nowrap rounded-full bg-sunken px-3 py-1 text-xs font-semibold text-muted">{oc.splits}: <span className="font-bold text-ink tabular-nums">{formatNumber(group.splitCount, locale, 0)}</span></span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={detailLoading}
                onClick={() => onOpenDetail(group.id)}
                className="inline-flex h-10 items-center gap-1.5 rounded-full bg-button-primary px-4 text-sm font-bold text-button-primary-text disabled:opacity-50"
              >
                {oc.details}
                <ArrowSquareOut size={15} aria-hidden />
              </button>
              {!group.deletedAt && (
                <button
                  type="button"
                  onClick={() => void copyLink(group)}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full bg-button-secondary px-4 text-sm font-semibold text-button-secondary-text"
                >
                  <Copy size={15} aria-hidden />
                  {oc.copyLink}
                </button>
              )}
              {!group.deletedAt && (
                confirmId === group.id ? (
                  <span className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void deleteGroup(group)}
                      className="inline-flex h-10 items-center rounded-full bg-danger px-4 text-sm font-bold text-white disabled:opacity-50"
                    >
                      {oc.deleteGroupConfirm}
                    </button>
                    <button type="button" onClick={() => setConfirmId(null)} className="inline-flex h-10 items-center rounded-full bg-sunken px-4 text-sm font-semibold text-ink">
                      {locale === "fa" ? "انصراف" : "Cancel"}
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmId(group.id)}
                    className="inline-flex h-10 items-center gap-1.5 rounded-full bg-danger/10 px-4 text-sm font-bold text-danger"
                  >
                    <Trash size={15} aria-hidden />
                    {oc.deleteGroup}
                  </button>
                )
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}

function GroupDetailModal({
  group,
  locale,
  copy,
  onClose,
}: {
  group: AdminOrgGroupDetail;
  locale: "fa" | "en";
  copy: ReturnType<typeof useStore>["t"]["admin"];
  onClose: () => void;
}) {
  const oc = copy.org;
  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-ink/70 p-3 sm:p-4" onClick={onClose}>
      <div
        className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-[24px] bg-surface"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-line p-4 sm:p-5">
          <div className="min-w-0">
            <p className="text-xs font-bold text-brand-ink">{oc.detailTitle}</p>
            <h2 className="mt-0.5 truncate text-xl font-black tracking-tight">{group.group.name}</h2>
            <p className="mt-0.5 text-xs text-muted">
              {group.group.cafeName} · <Ltr>{formatPhoneDisplay(group.group.phone, locale)}</Ltr>
            </p>
          </div>
          <button type="button" onClick={onClose} className="grid size-10 shrink-0 place-items-center rounded-full bg-sunken text-ink" aria-label={locale === "fa" ? "بستن" : "Close"}>
            <X size={18} aria-hidden />
          </button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-sunken p-4">
            <span className="text-sm font-semibold text-muted">{oc.total}</span>
            <span className="text-xl font-black tabular-nums">{formatToman(group.group.totalRial, locale)} {locale === "fa" ? "تومان" : "toman"}</span>
          </div>

          <section className="flex flex-col gap-3">
            <h3 className="text-sm font-black">{oc.receipts} <span className="text-muted">({formatNumber(group.receipts.length, locale, 0)})</span></h3>
            {group.receipts.length === 0 ? (
              <EmptyState text={copy.empty} />
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {group.receipts.map((receipt) => (
                  <a
                    key={receipt.id}
                    href={fileUrl(`/files/org-receipts/${receipt.id}`)}
                    target="_blank"
                    rel="noreferrer"
                    className="overflow-hidden rounded-2xl border border-line bg-bg"
                  >
                    <DeferredImage
                      src={fileUrl(`/files/org-receipts/${receipt.id}`)}
                      className="aspect-[4/3] w-full bg-sunken text-brand-ink"
                      imgClassName="aspect-[4/3] w-full object-cover object-top"
                      fallback={<Receipt size={26} weight="duotone" aria-hidden />}
                    />
                    <span className="block px-3 py-2 text-xs text-muted">{formatDateTime(Date.parse(receipt.createdAt), locale)}</span>
                  </a>
                ))}
              </div>
            )}
          </section>

          <section className="flex flex-col gap-3">
            <h3 className="text-sm font-black">{oc.members} <span className="text-muted">({formatNumber(group.members.length, locale, 0)})</span></h3>
            {group.members.length === 0 ? (
              <EmptyState text={copy.empty} />
            ) : (
              <ul className="flex flex-col gap-2">
                {group.members.map((member) => (
                  <li key={member.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-bg px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold">{member.displayName}</p>
                      <p className="text-xs text-muted">{oc.joined}: {formatDateTime(Date.parse(member.joinedAt), locale)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-black tabular-nums">
                        {member.amountRial !== null ? `${formatToman(member.amountRial, locale)} ${locale === "fa" ? "تومان" : "toman"}` : oc.splitNone}
                      </span>
                      {member.amountRial !== null && (
                        <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${member.paid ? "bg-success/15 text-success" : "bg-warning/15 text-warning"}`}>
                          {member.paid ? oc.paid : oc.unpaid}
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function OrgPaymentsSection({
  requests,
  locale,
  copy,
  onReload,
  onNotice,
}: {
  requests: AdminOrgPaymentRequest[];
  locale: "fa" | "en";
  copy: ReturnType<typeof useStore>["t"]["admin"];
  onReload: () => void;
  onNotice: (message: string) => void;
}) {
  const oc = copy.org;
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [days, setDays] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function review(request: AdminOrgPaymentRequest, status: "approved" | "rejected") {
    setErrors((current) => ({ ...current, [request.id]: "" }));
    let durationDays: number | undefined;
    if (status === "approved") {
      const raw = toLatinDigits(days[request.id] ?? "").trim();
      if (raw) {
        if (!/^\d+$/.test(raw) || Number(raw) <= 0 || Number(raw) > 3650) {
          setErrors((current) => ({ ...current, [request.id]: oc.actionError }));
          return;
        }
        durationDays = Number(raw);
      }
    }
    setBusyId(request.id);
    try {
      await dongFetch(`/admin/org/payment-requests/${request.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status, adminNote: notes[request.id] ?? "", durationDays }),
      });
      onNotice(oc.saved);
      onReload();
    } catch {
      setErrors((current) => ({ ...current, [request.id]: oc.actionError }));
    } finally {
      setBusyId(null);
    }
  }

  if (requests.length === 0) return <EmptyState text={copy.empty} />;

  return (
    <div className="flex flex-col gap-3">
      {requests.map((request) => {
        const busy = busyId === request.id;
        const statusClass =
          request.status === "approved"
            ? "bg-success/15 text-success"
            : request.status === "rejected"
              ? "bg-danger/10 text-danger"
              : "bg-warning/15 text-warning";
        const statusLabel =
          request.status === "approved" ? oc.statusApproved : request.status === "rejected" ? oc.statusRejected : oc.statusPending;
        return (
          <article key={request.id} className="flex flex-col gap-4 rounded-[24px] border border-line bg-surface p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand-ink">
                  <CreditCard size={22} weight="duotone" aria-hidden />
                </span>
                <div className="min-w-0">
                  <h3 className="truncate text-base font-black tracking-tight">{request.cafeName}</h3>
                  <p className="mt-0.5 text-xs text-muted">
                    <Ltr>{formatPhoneDisplay(request.phone, locale)}</Ltr> · {formatDateTime(Date.parse(request.createdAt), locale)}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full px-3 py-1.5 text-xs font-bold ${request.plan === "max" ? "bg-ink text-bg" : "bg-brand-soft text-brand-ink"}`}>
                  {copy.org.plan} {request.plan === "pro" ? (locale === "fa" ? "پرو" : "Pro") : (locale === "fa" ? "مکس" : "Max")}
                </span>
                <span className="text-sm font-black tabular-nums">{formatNumber(request.amountToman, locale, 0)} {locale === "fa" ? "تومان" : "toman"}</span>
                <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${statusClass}`}>{statusLabel}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              {request.note && (
                <p className="min-w-0 break-words text-muted"><span className="font-semibold text-ink">{oc.note}:</span> {request.note}</p>
              )}
              {request.hasReceipt ? (
                <a
                  href={orgPaymentReceiptUrl(request.id)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-sunken px-3.5 text-xs font-bold text-brand-ink"
                >
                  <Receipt size={15} aria-hidden />
                  {oc.receiptView}
                </a>
              ) : (
                <span className="text-xs text-muted">{oc.noReceipt}</span>
              )}
            </div>

            {request.status === "pending" ? (
              <div className="flex flex-col gap-3 rounded-2xl bg-bg p-4">
                <p className="text-xs font-bold text-muted">{oc.reviewTitle}</p>
                <div className="grid gap-3 sm:grid-cols-[1fr_170px]">
                  <label className="flex flex-col gap-1.5 text-xs font-semibold">
                    {oc.adminNote}
                    <input
                      className={inputClass}
                      value={notes[request.id] ?? ""}
                      maxLength={300}
                      disabled={busy}
                      placeholder={oc.adminNotePlaceholder}
                      onChange={(event) => setNotes((current) => ({ ...current, [request.id]: event.target.value }))}
                    />
                  </label>
                  <label className="flex flex-col gap-1.5 text-xs font-semibold">
                    {oc.durationDays}
                    <input
                      className={inputClass}
                      inputMode="numeric"
                      dir="ltr"
                      value={days[request.id] ?? ""}
                      disabled={busy}
                      placeholder={oc.durationPlaceholder}
                      onChange={(event) => setDays((current) => ({ ...current, [request.id]: event.target.value }))}
                    />
                  </label>
                </div>
                <p className="text-xs leading-relaxed text-muted">{oc.approveHint}</p>
                {errors[request.id] && <p className="text-sm font-semibold text-danger" role="alert">{errors[request.id]}</p>}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void review(request, "approved")}
                    className="inline-flex h-11 items-center gap-1.5 rounded-full bg-button-primary px-5 text-sm font-bold text-button-primary-text disabled:opacity-50"
                  >
                    <CheckCircle size={17} weight="fill" aria-hidden />
                    {oc.approve}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void review(request, "rejected")}
                    className="inline-flex h-11 items-center rounded-full bg-danger/10 px-5 text-sm font-bold text-danger disabled:opacity-50"
                  >
                    {oc.reject}
                  </button>
                </div>
              </div>
            ) : (
              (request.adminNote || request.reviewedAt) && (
                <div className="flex flex-col gap-1 rounded-2xl bg-bg px-4 py-3 text-xs">
                  {request.adminNote && <p><span className="font-semibold text-muted">{oc.adminNote}:</span> {request.adminNote}</p>}
                  {request.reviewedAt && <p className="text-muted">{formatDateTime(Date.parse(request.reviewedAt), locale)}</p>}
                </div>
              )
            )}
          </article>
        );
      })}
    </div>
  );
}

function Ltr({ children }: { children: ReactNode }) {
  return <span dir="ltr" className="inline-block tabular-nums">{children}</span>;
}

function EmptyState({ text }: { text: string }) {
  return <p className="rounded-2xl border border-dashed border-line bg-surface px-4 py-8 text-center text-sm text-muted">{text}</p>;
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
                    <dd className="min-w-0 break-words text-end font-medium">{cell}</dd>
                  </div>
                ))}
              </dl>
            </>
          );
          return href ? (
            <Link key={index} href={href} className="rounded-2xl border border-line bg-surface p-4 active:scale-[0.99]">
              {body}
            </Link>
          ) : (
            <article key={index} className="rounded-2xl border border-line bg-surface p-4">
              {body}
            </article>
          );
        })}
      </div>
      <div className="hidden w-fit max-w-full self-start overflow-auto rounded-2xl border border-line bg-surface md:block">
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
