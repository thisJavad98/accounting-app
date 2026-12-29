"use client";

import { Bank, Camera, CaretLeft, Copy, Download, QrCode, Receipt, ShareNetwork, UsersThree } from "@phosphor-icons/react";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatDateTime } from "@/lib/dates";
import { dongFetch, DongApiError, fileUrl, notifyDongUnread } from "@/lib/dong-api";
import { detectCardBank } from "@/lib/card-bank";
import { digitsOnly, displayAmountToRial, formatCardDisplay, formatCardInput, rialToDisplayInput } from "@/lib/dong-money";
import { formatMoneyInput, formatNumber } from "@/lib/format";
import { useLivePrices } from "@/lib/use-live-prices";
import { SITE_URL } from "@/lib/site";
import { AppLink } from "./app-link";
import { ChatZoomLock } from "./chat-zoom-lock";
import { useQrDataUrl } from "@/components/org/qr";
import { DeferredImage } from "./deferred-image";
import { DongChat, type DongChatMessage } from "./dong-chat";
import { DongGate } from "./dong-gate";
import { DongMoney } from "./dong-money";
import { Sheet } from "./sheet";
import { UserAvatar } from "./user-avatar";
import { useAuth } from "./auth-provider";
import { useStore } from "./store";
import { chipClass, dangerButton, ghostButton, inputClass, primaryButton, secondaryButton } from "./ui";

const ROOM_TABS = ["summary", "expenses", "receipts", "chat"] as const;
type RoomTab = (typeof ROOM_TABS)[number];

function isRoomTab(value: string | null): value is RoomTab {
  return ROOM_TABS.includes(value as RoomTab);
}

type PaymentCard = { number: string; firstName: string; lastName: string };
type Member = { id: string; nickname: string; role: string; has_avatar?: boolean; cards: PaymentCard[] };
type Share = { userId: string; amountRial: string | number; paid: boolean; nickname: string };
type Expense = { id: string; title: string; amount_rial: string | number; created_at: string; payer_id: string; payer_nickname: string; shares: Share[] };
type Debt = { user_id: string; nickname: string; unpaid_rial: string | number; settled: boolean };
type Message = DongChatMessage;
type RoomDetail = {
  room: { id: string; name: string; invitePath: string | null; isOwner: boolean; image_path: string | null; deleted_at?: string | null };
  members: Member[];
  expenses: Expense[];
  receipts: { id: string }[];
  debts: Debt[];
  messages?: Message[];
};

const MAX_BYTES = 4 * 1024 * 1024;
const TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const EMPTY_CARD: PaymentCard = { number: "", firstName: "", lastName: "" };

export function DongRoomView({ mode = "member" }: { mode?: "member" | "admin" }) {
  if (mode === "admin") return <DongRoomBody mode="admin" />;
  return (
    <DongGate>
      <DongRoomBody mode="member" />
    </DongGate>
  );
}

function CardBankLine({
  card,
  locale,
  unknown,
  compact = false,
}: {
  card: string;
  locale: "fa" | "en";
  unknown: string;
  compact?: boolean;
}) {
  const bank = detectCardBank(card);
  const name = bank ? (locale === "fa" ? bank.fa : bank.en) : unknown;
  return (
    <div className={`flex min-w-0 items-center gap-2 ${compact ? "" : "flex-1"}`}>
      {bank?.icon ? (
        <DeferredImage
          src={`/landing/banks/${bank.icon}.svg`}
          className="size-7 shrink-0"
          imgClassName="size-7 object-contain"
          fallback={<Bank size={18} weight="duotone" aria-hidden />}
        />
      ) : null}
      <div className="min-w-0">
        {!compact && (
          <p className="font-bold tabular-nums" dir="ltr">{formatCardDisplay(card, locale)}</p>
        )}
        <p className={`truncate ${compact ? "text-sm font-semibold text-ink" : "text-xs text-muted"}`}>{name}</p>
      </div>
    </div>
  );
}

function DongRoomBody({ mode }: { mode: "member" | "admin" }) {
  const { t, settings, notify } = useStore();
  const { user } = useAuth();
  const params = useParams<{ roomId: string }>();
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const roomId = params.roomId;
  const admin = mode === "admin";
  const tab: RoomTab = isRoomTab(search.get("tab")) ? search.get("tab") as RoomTab : "summary";
  const locale = settings.locale;
  const { irrPerUsd } = useLivePrices(settings.currency);
  const receiptRef = useRef<HTMLInputElement>(null);
  const [data, setData] = useState<RoomDetail | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [chat, setChat] = useState("");
  const [error, setError] = useState("");
  const [status, setStatus] = useState<"loading" | "ready" | "missing" | "forbidden">("loading");
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [splitMode, setSplitMode] = useState<"equal" | "custom">("equal");
  const [custom, setCustom] = useState<Record<string, string>>({});
  const [expenseError, setExpenseError] = useState("");
  const [expenseBusy, setExpenseBusy] = useState(false);
  const [shareBusy, setShareBusy] = useState<string | null>(null);
  const [cardDraft, setCardDraft] = useState<PaymentCard[] | null>(null);
  const [cardError, setCardError] = useState("");
  const [cardBusy, setCardBusy] = useState(false);
  const [chatDropped, setChatDropped] = useState(false);
  const [chatBusy, setChatBusy] = useState(false);
  const chatBusyRef = useRef(false);
  const [unread, setUnread] = useState(0);
  const tabRef = useRef<RoomTab>(tab);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const inviteUrl = data?.room.invitePath
    ? new URL(data.room.invitePath, process.env.NODE_ENV === "production" || typeof window === "undefined" ? SITE_URL : window.location.origin).href
    : "";
  const qr = useQrDataUrl(shareOpen && inviteUrl ? inviteUrl : null, 640);

  const load = useCallback(async () => {
    try {
      if (admin) {
        const detail = await dongFetch(`/admin/rooms/${roomId}`);
        setData(detail);
        setMessages(detail.messages ?? []);
        setUnread(0);
        setStatus("ready");
        setError("");
        setChatDropped(false);
        return;
      }
      const detail = await dongFetch(`/rooms/${roomId}`);
      setData(detail);
      const chatData = await dongFetch(`/rooms/${roomId}/messages`);
      setMessages(chatData.messages);
      setUnread(tabRef.current === "chat" ? 0 : Number(chatData.unreadCount ?? 0));
      if (tabRef.current === "chat") {
        void dongFetch(`/rooms/${roomId}/read`, { method: "POST" }).then(() => notifyDongUnread()).catch(() => undefined);
      }
      setStatus("ready");
      setError("");
      setChatDropped(false);
    } catch (err) {
      if (err instanceof DongApiError && err.status === 401 && admin) {
        router.replace("/admin");
        return;
      }
      if (err instanceof DongApiError && err.status === 404) setStatus("missing");
      else if (err instanceof DongApiError && err.status === 403) setStatus("forbidden");
      else {
        setError(admin ? t.admin.loadError : t.dong.loadError);
        setStatus("ready");
      }
    }
  }, [admin, roomId, router, t.admin.loadError, t.dong.loadError]);

  useEffect(() => {
    let alive = true;
    const request = admin
      ? dongFetch(`/admin/rooms/${roomId}`).then((detail) => {
          if (!alive) return;
          setData(detail);
          setMessages(detail.messages ?? []);
          setUnread(0);
          setStatus("ready");
          setError("");
          setChatDropped(false);
        })
      : dongFetch(`/rooms/${roomId}`).then(async (detail) => {
          if (!alive) return;
          setData(detail);
          const chatData = await dongFetch(`/rooms/${roomId}/messages`);
          if (!alive) return;
          setMessages(chatData.messages);
          setUnread(tabRef.current === "chat" ? 0 : Number(chatData.unreadCount ?? 0));
          if (tabRef.current === "chat") {
            void dongFetch(`/rooms/${roomId}/read`, { method: "POST" }).then(() => notifyDongUnread()).catch(() => undefined);
          }
          setStatus("ready");
          setError("");
          setChatDropped(false);
        });
    void request.catch((err) => {
      if (!alive) return;
      if (err instanceof DongApiError && err.status === 401 && admin) {
        router.replace("/admin");
        return;
      }
      if (err instanceof DongApiError && err.status === 404) setStatus("missing");
      else if (err instanceof DongApiError && err.status === 403) setStatus("forbidden");
      else {
        setError(admin ? t.admin.loadError : t.dong.loadError);
        setStatus("ready");
      }
    });
    return () => {
      alive = false;
    };
  }, [admin, roomId, router, t.admin.loadError, t.dong.loadError]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const request = admin
        ? dongFetch(`/admin/rooms/${roomId}`).then((detail) => {
            setData(detail);
            setMessages(detail.messages ?? []);
            setChatDropped(false);
          })
        : dongFetch(`/rooms/${roomId}/messages`).then((chatData) => {
            setMessages(chatData.messages);
            setChatDropped(false);
            if (tabRef.current === "chat") {
              setUnread(0);
              void dongFetch(`/rooms/${roomId}/read`, { method: "POST" }).then(() => notifyDongUnread()).catch(() => undefined);
            } else {
              setUnread(Number(chatData.unreadCount ?? 0));
            }
          });
      void request.catch(() => setChatDropped(true));
    }, 2500);
    return () => window.clearInterval(timer);
  }, [admin, roomId]);

  useEffect(() => {
    tabRef.current = tab;
    if (admin || tab !== "chat" || status !== "ready") return;
    void dongFetch(`/rooms/${roomId}/read`, { method: "POST" }).then(() => notifyDongUnread()).catch(() => undefined);
  }, [admin, roomId, status, tab]);

  const totalRial = useMemo(
    () => displayAmountToRial(amount, settings.currency, irrPerUsd),
    [amount, settings.currency, irrPerUsd],
  );

  const equalShares = useMemo(() => {
    if (!data || totalRial <= 0) return [];
    const base = Math.floor(totalRial / data.members.length);
    let remainder = totalRial - base * data.members.length;
    return data.members.map((member) => {
      const extra = remainder > 0 ? 1 : 0;
      remainder -= extra;
      return { member, rial: base + extra };
    });
  }, [data, totalRial]);

  const customRemainder = useMemo(() => {
    if (!data) return totalRial;
    const sum = data.members.reduce((acc, member) => acc + displayAmountToRial(custom[member.id] ?? "0", settings.currency, irrPerUsd), 0);
    return totalRial - sum;
  }, [custom, data, irrPerUsd, settings.currency, totalRial]);

  function setTab(next: RoomTab) {
    const query = new URLSearchParams(search.toString());
    if (next === "summary") query.delete("tab");
    else query.set("tab", next);
    const suffix = query.size ? `?${query.toString()}` : "";
    router.replace(`${pathname}${suffix}`, { scroll: false });
    if (next === "chat" && !admin) {
      setUnread(0);
      void dongFetch(`/rooms/${roomId}/read`, { method: "POST" }).then(() => notifyDongUnread()).catch(() => undefined);
    }
  }

  async function copyText(value: string, toast: string) {
    await navigator.clipboard.writeText(value);
    notify(toast);
  }

  async function saveExpense(event: React.FormEvent) {
    event.preventDefault();
    if (!data) return;
    if (totalRial <= 0) {
      setExpenseError(t.dong.invalidAmount);
      return;
    }
    const shares = splitMode === "equal"
      ? undefined
      : data.members.map((member) => ({
          userId: member.id,
          amountRial: displayAmountToRial(custom[member.id] ?? "0", settings.currency, irrPerUsd),
        }));
    if (splitMode === "custom" && customRemainder !== 0) {
      setExpenseError(t.dong.shareMismatch);
      return;
    }
    setExpenseBusy(true);
    setExpenseError("");
    try {
      await dongFetch(`/rooms/${roomId}/expenses`, {
        method: "POST",
        body: JSON.stringify({ title, amountRial: totalRial, shares }),
      });
      setTitle("");
      setAmount("");
      setCustom({});
      setExpenseOpen(false);
      notify(t.dong.expenseSaved);
      await load();
    } catch (err) {
      const code = err instanceof DongApiError ? err.code : "";
      setExpenseError(code === "share_mismatch" ? t.dong.shareMismatch : code === "invalid_amount" ? t.dong.invalidAmount : t.dong.saveError);
    } finally {
      setExpenseBusy(false);
    }
  }

  async function toggleShare(expenseId: string, userId: string, paid: boolean) {
    const key = `${expenseId}:${userId}`;
    if (shareBusy) return;
    setShareBusy(key);
    try {
      await dongFetch(`/rooms/${roomId}/shares/${expenseId}/${userId}`, {
        method: "PATCH",
        body: JSON.stringify({ paid }),
      });
      await load();
    } catch {
      notify(t.dong.paySaveError, "error");
    } finally {
      setShareBusy(null);
    }
  }

  function updateCard(index: number, card: PaymentCard) {
    setCardDraft((draft) => draft?.map((value, slot) => slot === index ? card : value) ?? null);
    setCardError("");
  }

  async function saveCards() {
    if (!cardDraft || cardBusy) return;
    const cards = cardDraft.map(({ number, firstName, lastName }) => ({
      number: digitsOnly(number),
      firstName: firstName.trim(),
      lastName: lastName.trim(),
    })).filter(({ number, firstName, lastName }) => number || firstName || lastName);
    if (cards.some(({ number }) => number.length !== 16)) {
      setCardError(t.dong.cardError);
      return;
    }
    if (cards.some(({ firstName, lastName }) => !firstName || !lastName)) {
      setCardError(t.dong.cardNameError);
      return;
    }
    if (new Set(cards.map(({ number }) => number)).size !== cards.length) {
      setCardError(t.dong.duplicateCard);
      return;
    }
    setCardBusy(true);
    setCardError("");
    try {
      await dongFetch(`/rooms/${roomId}/cards`, {
        method: "PATCH",
        body: JSON.stringify({ cards }),
      });
      await load();
      setCardDraft(null);
    } catch {
      setCardError(t.dong.saveError);
    } finally {
      setCardBusy(false);
    }
  }

  async function sendChat(body: string, replyTo: string | null) {
    const text = body.trim();
    if (!text || chatBusyRef.current) return false;
    chatBusyRef.current = true;
    setChatBusy(true);
    try {
      await dongFetch(`/rooms/${roomId}/messages`, { method: "POST", body: JSON.stringify({ body: text, replyTo }) });
      setChat("");
      const chatData = await dongFetch(`/rooms/${roomId}/messages`);
      setMessages(chatData.messages);
      return true;
    } catch {
      notify(t.dong.messageFailed, "error");
      return false;
    } finally {
      chatBusyRef.current = false;
      setChatBusy(false);
    }
  }

  async function deleteChat(messageId: string) {
    try {
      await dongFetch(`/rooms/${roomId}/messages/${messageId}`, { method: "DELETE" });
      const chatData = await dongFetch(`/rooms/${roomId}/messages`);
      setMessages(chatData.messages);
    } catch {
      notify(t.dong.messageDeleteFailed, "error");
    }
  }

  async function uploadReceipt(file: File | undefined) {
    if (!file) return;
    if (!TYPES.has(file.type)) {
      notify(t.dong.imageType, "error");
      return;
    }
    if (file.size > MAX_BYTES) {
      notify(t.dong.imageSize, "error");
      return;
    }
    const body = new FormData();
    body.set("image", file);
    try {
      await dongFetch(`/rooms/${roomId}/receipts`, { method: "POST", body });
      await load();
    } catch {
      notify(t.dong.saveError, "error");
    }
  }

  async function deleteRoom() {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    try {
      await dongFetch(`/rooms/${roomId}`, { method: "DELETE" });
      notifyDongUnread();
      notify(t.dong.roomDeleted);
      router.replace("/app/dong");
    } catch {
      notify(t.dong.saveError, "error");
      setConfirmDelete(false);
    }
  }

  if (status === "loading") {
    return (
      <div className="flex flex-col gap-3 px-5 pt-[max(env(safe-area-inset-top),1.5rem)]">
        <div className="h-8 w-32 animate-pulse rounded-2xl bg-sunken motion-reduce:animate-none" />
        <div className="h-20 animate-pulse rounded-2xl bg-sunken motion-reduce:animate-none" />
        <div className="h-24 animate-pulse rounded-2xl bg-sunken motion-reduce:animate-none" />
        <div className="h-24 animate-pulse rounded-2xl bg-sunken motion-reduce:animate-none" />
      </div>
    );
  }

  if (status === "missing" || status === "forbidden") {
    return (
      <div className="flex flex-col gap-4 px-5 pt-[max(env(safe-area-inset-top),1.5rem)]">
        <p className="text-sm font-semibold text-danger">{status === "missing" ? t.dong.roomMissing : t.dong.notMember}</p>
        <AppLink href={admin ? "/admin" : "/app/dong"} className={secondaryButton}>{admin ? t.admin.backToGroups : t.dong.backToDong}</AppLink>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex flex-col gap-3 px-5 pt-8">
        <p className="text-sm font-semibold text-danger" role="alert">{error || t.dong.loadError}</p>
        <button type="button" className={secondaryButton} onClick={() => void load()}>{t.dong.retry}</button>
      </div>
    );
  }

  const tabs: { id: RoomTab; label: string }[] = [
    { id: "summary", label: t.dong.summary },
    { id: "expenses", label: t.dong.expenses },
    { id: "receipts", label: t.dong.receipts },
    { id: "chat", label: t.dong.chat },
  ];
  const chatTab = tab === "chat";
  const myUnpaid = Number(data.debts.find((item) => item.user_id === user?.id)?.unpaid_rial ?? 0);
  const openDebt = data.debts.reduce((sum, item) => sum + Number(item.unpaid_rial || 0), 0);
  const debtorCount = data.members.filter((member) => Number(data.debts.find((item) => item.user_id === member.id)?.unpaid_rial ?? 0) > 0).length;
  const myCards = data.members.find((member) => member.id === user?.id)?.cards ?? [];
  const paymentCards = data.members.flatMap((member) =>
    (member.cards ?? []).map((card) => ({ member, card })),
  );

  return (
    <div className={chatTab ? `flex min-h-0 flex-col overflow-hidden ${admin ? "h-[100dvh]" : "h-[100dvh] pb-[calc(6.75rem+env(safe-area-inset-bottom))] -mb-48"}` : `flex flex-col gap-5 px-5 pt-[max(env(safe-area-inset-top),1.5rem)] ${admin ? "pb-8" : "pb-6"}`}>
      {chatTab && !admin && <ChatZoomLock />}
      <div className={chatTab ? "shrink-0 px-5 pt-[max(env(safe-area-inset-top),1.5rem)]" : "flex flex-col gap-5"}>
        <div className="flex items-center justify-between gap-2">
          <AppLink href={admin ? "/admin" : "/app/dong"} className="inline-flex min-h-8 w-fit shrink-0 items-center gap-1 text-sm font-semibold text-muted">
            <CaretLeft size={16} weight="bold" className="rtl:rotate-180" aria-hidden />
            {admin ? t.admin.backToGroups : t.dong.back}
          </AppLink>
          {!admin && data.room.isOwner && (
            <div className="flex items-center gap-2">
              {inviteUrl && (
                <button
                  type="button"
                  className="grid size-8 place-items-center text-brand-ink"
                  aria-label={t.dong.shareInvite}
                  aria-haspopup="dialog"
                  aria-expanded={shareOpen}
                  onClick={() => setShareOpen(true)}
                >
                  <ShareNetwork size={20} weight="bold" aria-hidden />
                </button>
              )}
              <AppLink href={`/app/dong/new?room=${roomId}`} className="inline-flex min-h-8 items-center whitespace-nowrap text-sm font-semibold text-brand-ink">{t.dong.edit}</AppLink>
            </div>
          )}
        </div>
        <div className={`flex items-center gap-3 ${chatTab ? "mt-3" : ""}`}>
          <span className={`grid shrink-0 place-items-center overflow-hidden rounded-2xl bg-brand-soft text-brand-ink ${chatTab ? "size-11" : "size-[72px]"}`}>
            {data.room.image_path ? (
              <DeferredImage
                skeleton
                src={fileUrl(`/files/rooms/${roomId}`)}
                className={chatTab ? "size-11" : "size-[72px]"}
                imgClassName={`${chatTab ? "size-11" : "size-[72px]"} object-cover`}
                fallback={<UsersThree size={chatTab ? 22 : 28} weight="duotone" aria-hidden />}
              />
            ) : (
              <UsersThree size={chatTab ? 22 : 28} weight="duotone" aria-hidden />
            )}
          </span>
          <div className="min-w-0">
            <h1 className={`truncate font-black tracking-tight ${chatTab ? "text-lg" : "text-2xl"}`}>{data.room.name}</h1>
            <p className="text-sm text-muted">{t.dong.members(formatNumber(data.members.length, locale, 0))}</p>
            {admin && data.room.deleted_at && <p className="text-xs font-semibold text-danger">{t.admin.deleted}</p>}
          </div>
        </div>
        {!admin && myUnpaid > 0 && (
          <div role="status" className={`flex items-center justify-between gap-3 rounded-2xl bg-danger/10 px-3 py-2.5 ${chatTab ? "mt-3" : ""}`}>
            <p className="text-sm font-bold text-danger">{t.dong.stillDebtor}</p>
            <DongMoney rial={myUnpaid} className="shrink-0 text-sm font-black text-danger" />
          </div>
        )}
        <div role="tablist" aria-label={t.dong.tabsAria} className={`grid grid-cols-4 gap-1 rounded-2xl bg-sunken p-1 ${chatTab ? "mt-3 mb-2" : ""}`}>
          {tabs.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                id={`dong-tab-${item.id}`}
                aria-controls={`dong-panel-${item.id}`}
                aria-label={item.id === "chat" && unread > 0 && tab !== "chat" ? `${item.label}، ${t.dong.unreadAria(formatNumber(unread, locale, 0))}` : item.label}
                className={`relative h-10 rounded-xl text-xs font-semibold ${active ? "bg-brand text-on-brand" : "text-muted"}`}
                onClick={() => setTab(item.id)}
              >
                {item.label}
                {item.id === "chat" && unread > 0 && tab !== "chat" && (
                  <span className="absolute -top-1 end-1 inline-flex min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold leading-4 text-white">
                    {unread > 99 ? `${formatNumber(99, locale, 0)}+` : formatNumber(unread, locale, 0)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {tab === "summary" && (
        <section id="dong-panel-summary" role="tabpanel" aria-labelledby="dong-tab-summary" className="flex flex-col gap-4">
          <h2 className="font-bold">{t.dong.debts}</h2>
          {data.expenses.length === 0 ? (
            <p className="text-sm text-muted">{t.dong.noExpensesYet}</p>
          ) : (
            <>
              <div className="rounded-2xl bg-sunken px-4 py-3.5">
                {openDebt > 0 ? (
                  <>
                    <p className="text-xs font-semibold text-muted">{t.dong.openBalance}</p>
                    <DongMoney rial={openDebt} className="mt-1 block text-2xl font-black" />
                    <p className="mt-1 text-sm font-semibold text-danger">{t.dong.debtorsOpen(formatNumber(debtorCount, locale, 0))}</p>
                  </>
                ) : (
                  <p className="font-bold text-success">{t.dong.allSettled}</p>
                )}
              </div>
              <ul className="overflow-hidden rounded-2xl bg-sunken">
                {data.members.map((member, index) => {
                  const debt = data.debts.find((item) => item.user_id === member.id);
                  const unpaid = Number(debt?.unpaid_rial ?? 0);
                  const settled = unpaid <= 0;
                  const mine = member.id === user?.id;
                  return (
                    <li key={member.id} className={`${index > 0 ? "border-t border-line/80" : ""} ${mine && !settled ? "bg-danger/10" : ""} px-3 py-3`}>
                      <div className="flex items-center gap-2.5">
                        <UserAvatar userId={member.id} hasAvatar={Boolean(member.has_avatar)} size={36} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-bold">
                            {member.nickname}
                            {mine ? <span className="font-semibold text-muted"> · {t.dong.you}</span> : null}
                          </p>
                          <p className={`text-xs font-bold ${settled ? "text-success" : "text-danger"}`}>{settled ? t.dong.paid : t.dong.debtor}</p>
                        </div>
                        {!settled && <DongMoney rial={unpaid} className="shrink-0 text-sm font-black" />}
                      </div>
                      {!admin && data.room.isOwner && !settled && (
                        <button
                          type="button"
                          className="mt-2.5 inline-flex h-10 w-full items-center justify-center rounded-full bg-surface text-sm font-semibold text-ink active:scale-[0.98]"
                          onClick={() => setTab("expenses")}
                        >
                          {t.dong.settleInExpenses}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </>
          )}

          <section className="flex flex-col gap-3">
            <h2 className="font-bold">{t.dong.paymentCards}</h2>
            {paymentCards.length > 0 && (
              <ul className="flex flex-col gap-2">
                {paymentCards.map(({ member, card }) => (
                  <li key={`${member.id}-${card.number}`} className="rounded-2xl bg-sunken p-3">
                    <p className="mb-2 break-words text-sm text-muted" dir="auto">
                      {[member.nickname, [card.firstName, card.lastName].filter(Boolean).join(" ")].filter(Boolean).join(" · ")}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <CardBankLine card={card.number} locale={locale} unknown={t.dong.bankUnknown} />
                      <button type="button" className="inline-flex min-h-9 items-center gap-1 text-sm font-semibold text-brand-ink" onClick={() => void copyText(card.number, t.dong.cardCopied)}>
                        <Copy size={16} aria-hidden />
                        {t.dong.copyCard}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {!admin && (
              <button type="button" className={secondaryButton} onClick={() => {
                setCardError("");
                setCardDraft([myCards[0] ?? EMPTY_CARD, myCards[1] ?? EMPTY_CARD]);
              }}>
                {myCards.length ? t.dong.editCards : t.dong.addCards}
              </button>
            )}
          </section>

          <div className="flex flex-col gap-2">
            <h2 className="font-bold">{t.dong.membersHeading}</h2>
            <ul className="flex flex-col gap-2">
              {data.members.map((member) => (
                <li key={member.id} className="flex items-center justify-between rounded-2xl bg-sunken p-3">
                  <span className="font-bold">{member.nickname}</span>
                  <span className="text-xs text-muted">
                    {member.role === "owner" ? t.dong.owner : ""}
                    {member.id === user?.id ? `${member.role === "owner" ? " · " : ""}${t.dong.you}` : ""}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {!admin && data.room.isOwner && (
            <button type="button" className={dangerButton} onClick={() => void deleteRoom()}>
              {confirmDelete ? t.dong.deleteConfirm : t.dong.deleteRoom}
            </button>
          )}
        </section>
      )}

      {tab === "expenses" && (
        <section id="dong-panel-expenses" role="tabpanel" aria-labelledby="dong-tab-expenses" className="flex flex-col gap-3">
          {!admin && (
            <button type="button" className={primaryButton} onClick={() => setExpenseOpen(true)}>{t.dong.addExpense}</button>
          )}
          {data.expenses.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line px-5 py-7">
              <p className="font-bold">{t.dong.expensesEmpty}</p>
              {!admin && <p className="mt-1 text-sm text-muted">{t.dong.expensesEmptyOwner}</p>}
            </div>
          ) : (
            data.expenses.map((expense) => {
              const paidCount = expense.shares.filter((share) => share.paid).length;
              return (
                <article key={expense.id} className="overflow-hidden rounded-2xl bg-sunken">
                  <div className="flex items-start justify-between gap-3 px-4 pb-3 pt-3.5">
                    <div className="min-w-0">
                      <p className="truncate font-bold">{expense.title}</p>
                      <p className="mt-0.5 text-xs text-muted">{t.dong.paidBy(expense.payer_nickname)}</p>
                      <p className="mt-0.5 text-xs text-muted">{formatDateTime(Date.parse(expense.created_at), locale)}</p>
                      <p className="mt-1 text-xs font-semibold text-muted">
                        {t.dong.shareProgress(formatNumber(paidCount, locale, 0), formatNumber(expense.shares.length, locale, 0))}
                      </p>
                    </div>
                    <DongMoney rial={Number(expense.amount_rial)} className="shrink-0 text-base font-black" />
                  </div>
                  <ul>
                    {expense.shares.map((share) => {
                      const canToggle = !admin && data.room.isOwner && share.userId !== expense.payer_id;
                      const busy = shareBusy === `${expense.id}:${share.userId}`;
                      const mine = share.userId === user?.id;
                      const member = data.members.find((item) => item.id === share.userId);
                      return (
                        <li key={share.userId} className={`border-t border-line/80 px-4 py-3 ${mine && !share.paid ? "bg-danger/10" : ""}`}>
                          <div className="flex items-center gap-2.5">
                            <UserAvatar userId={share.userId} hasAvatar={Boolean(member?.has_avatar)} size={36} />
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-semibold">
                                {share.nickname}
                                {mine ? <span className="font-semibold text-muted"> · {t.dong.you}</span> : null}
                              </p>
                              <p className={`text-xs font-bold ${share.paid ? "text-success" : "text-danger"}`}>{share.paid ? t.dong.paid : t.dong.debtor}</p>
                            </div>
                            <DongMoney rial={Number(share.amountRial)} className="shrink-0 text-sm font-bold" />
                          </div>
                          {canToggle && (
                            <button
                              type="button"
                              disabled={Boolean(shareBusy)}
                              aria-busy={busy}
                              className={`mt-2.5 inline-flex h-10 w-full items-center justify-center rounded-full text-sm font-semibold transition-transform active:scale-[0.98] disabled:opacity-45 ${
                                share.paid ? "bg-surface text-ink" : "bg-success/12 text-success"
                              }`}
                              onClick={() => void toggleShare(expense.id, share.userId, !share.paid)}
                            >
                              {share.paid ? t.dong.markUnpaid : t.dong.markPaid}
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </article>
              );
            })
          )}
        </section>
      )}

      {tab === "receipts" && (
        <section id="dong-panel-receipts" role="tabpanel" aria-labelledby="dong-tab-receipts" className="flex flex-col gap-3">
          {!admin && data.room.isOwner && (
            <>
              <input ref={receiptRef} className="hidden" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => void uploadReceipt(e.target.files?.[0])} />
              <button type="button" className={secondaryButton} onClick={() => receiptRef.current?.click()}>
                <Camera size={18} aria-hidden />
                {t.dong.addReceipt}
              </button>
            </>
          )}
          {data.receipts.length === 0 ? (
            <p className="text-sm text-muted">{t.dong.receiptsEmpty}</p>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {data.receipts.map((receipt) => (
                <button key={receipt.id} type="button" onClick={() => setReceiptPreview(fileUrl(`/files/receipts/${receipt.id}`))}>
                  <DeferredImage
                    src={fileUrl(`/files/receipts/${receipt.id}`)}
                    alt={t.dong.receipts}
                    className="aspect-square w-full rounded-2xl bg-sunken text-brand-ink"
                    imgClassName="aspect-square w-full object-cover"
                    fallback={<Receipt size={28} weight="duotone" aria-hidden />}
                  />
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === "chat" && (
        <section id="dong-panel-chat" role="tabpanel" aria-labelledby="dong-tab-chat" className="flex min-h-0 flex-1 flex-col">
          <DongChat
            messages={messages}
            userId={user?.id}
            locale={locale}
            draft={chat}
            dropped={chatDropped}
            busy={chatBusy}
            readOnly={admin}
            copy={{
              chatEmpty: t.dong.chatEmpty,
              chatDropped: t.dong.chatDropped,
              chatPlaceholder: t.dong.chatPlaceholder,
              send: t.dong.send,
              today: t.dong.today,
              yesterday: t.dong.yesterday,
              charCount: t.dong.charCount,
              reply: t.dong.reply,
              replyTo: t.dong.replyTo,
              cancelReply: t.dong.cancelReply,
              deleteMessage: t.dong.deleteMessage,
              deleteMessageConfirm: t.dong.deleteMessageConfirm,
              deletedMessage: t.dong.deletedMessage,
              messageActions: t.dong.messageActions,
              sent: t.dong.sent,
              seen: t.dong.seen,
            }}
            onDraft={setChat}
            onSend={(body, replyTo) => sendChat(body, replyTo)}
            onDelete={(id) => void deleteChat(id)}
          />
        </section>
      )}

      {expenseOpen && (
        <Sheet title={t.dong.addExpense} onClose={() => setExpenseOpen(false)}>
          <form className="flex flex-col gap-4" onSubmit={(event) => void saveExpense(event)}>
            <label className="flex flex-col gap-2 text-sm font-medium">
              {t.dong.expenseTitle}
              <input className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <label className="flex flex-col gap-2 text-sm font-medium">
              {t.dong.amount}
              <input
                className={inputClass}
                dir="ltr"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(formatMoneyInput(e.target.value, locale, settings.currency))}
              />
            </label>
            <div className="flex gap-2">
              <button type="button" className={chipClass(splitMode === "equal")} onClick={() => setSplitMode("equal")}>{t.dong.splitEqual}</button>
              <button type="button" className={chipClass(splitMode === "custom")} onClick={() => {
                setSplitMode("custom");
                const next: Record<string, string> = {};
                for (const share of equalShares) next[share.member.id] = rialToDisplayInput(share.rial, settings.currency, irrPerUsd);
                setCustom(next);
              }}>{t.dong.splitCustom}</button>
            </div>
            {splitMode === "equal" ? (
              <>
                <p className="text-xs leading-relaxed text-muted">{t.dong.equalHelper}</p>
                <ul className="flex flex-col gap-2">
                  {equalShares.map((share) => (
                    <li key={share.member.id} className="flex items-center justify-between text-sm">
                      <span>{share.member.nickname}</span>
                      <DongMoney rial={share.rial} />
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <>
                {data.members.map((member) => (
                  <label key={member.id} className="flex flex-col gap-2 text-sm font-medium">
                    {member.nickname}
                    <input
                      className={inputClass}
                      dir="ltr"
                      inputMode="decimal"
                      value={custom[member.id] ?? ""}
                      onChange={(e) => setCustom((prev) => ({ ...prev, [member.id]: formatMoneyInput(e.target.value, locale, settings.currency) }))}
                    />
                  </label>
                ))}
                <p className={`text-sm ${customRemainder === 0 ? "text-muted" : "text-danger"}`}>
                  {t.dong.remainder(formatNumber(Math.abs(customRemainder) / (settings.currency === "IRT" ? 10 : 1), locale))}
                </p>
              </>
            )}
            {expenseError && <p className="text-sm text-danger" role="alert">{expenseError}</p>}
            <button className={primaryButton} disabled={expenseBusy || (splitMode === "custom" && customRemainder !== 0)} type="submit">
              {expenseBusy ? t.dong.saveExpenseBusy : t.dong.saveExpense}
            </button>
          </form>
        </Sheet>
      )}

      {shareOpen && inviteUrl && (
        <Sheet title={t.dong.invite} onClose={() => setShareOpen(false)}>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col items-center gap-3">
              <div className="grid aspect-square w-full max-w-60 place-items-center overflow-hidden rounded-2xl bg-white p-3">
                {qr.dataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={qr.dataUrl} alt={t.dong.inviteQr} className="size-full object-contain" />
                ) : (
                  <QrCode size={64} weight="duotone" className="text-zinc-500" aria-hidden />
                )}
              </div>
              <p className="text-center text-xs leading-relaxed text-muted">{t.dong.inviteQrHint}</p>
              {qr.dataUrl && (
                <a
                  href={qr.dataUrl}
                  download={`dongi-${roomId}-qr.png`}
                  className={`${secondaryButton} text-sm`}
                >
                  <Download size={18} aria-hidden />
                  {t.dong.downloadQr}
                </a>
              )}
            </div>
            <div className="flex flex-col gap-2">
              {typeof navigator !== "undefined" && navigator.share && (
                <button
                  type="button"
                  className="flex min-h-13 items-center gap-3 rounded-2xl bg-sunken px-4 text-start text-sm font-semibold text-ink"
                  onClick={() => {
                    setShareOpen(false);
                    void navigator.share({
                      url: inviteUrl,
                      title: data.room.name,
                      text: t.dong.shareInviteText(data.room.name),
                    }).catch(() => undefined);
                  }}
                >
                  <ShareNetwork size={20} aria-hidden />
                  {t.dong.shareInvite}
                </button>
              )}
              <button
                type="button"
                className="flex min-h-13 items-center gap-3 rounded-2xl bg-sunken px-4 text-start text-sm font-semibold text-ink"
                onClick={() => {
                  setShareOpen(false);
                  void copyText(inviteUrl, t.dong.inviteCopied);
                }}
              >
                <Copy size={20} aria-hidden />
                {t.dong.copyInvite}
              </button>
            </div>
          </div>
        </Sheet>
      )}

      {cardDraft && (
        <Sheet title={t.dong.editCards} description={t.dong.cardHint} onClose={() => {
          if (!cardBusy) setCardDraft(null);
        }}>
          <form className="flex flex-col gap-4" onSubmit={(event) => {
            event.preventDefault();
            void saveCards();
          }}>
            {cardDraft.map((card, index) => (
              <fieldset key={index} disabled={cardBusy} className="space-y-3 rounded-2xl border border-line p-3">
                <legend className="px-1 text-sm font-bold">{t.dong.cardSlot(formatNumber(index + 1, locale, 0))}</legend>
                <label className="block space-y-1 text-sm font-medium">
                  <span>{t.dong.card}</span>
                  <input className={inputClass} dir="ltr" inputMode="numeric" autoComplete="off"
                    value={formatCardInput(card.number, locale)}
                    onChange={(event) => updateCard(index, { ...card, number: digitsOnly(event.target.value).slice(0, 16) })} />
                </label>
                {card.number.length >= 6 && (
                  <CardBankLine card={card.number} locale={locale} unknown={t.dong.bankUnknown} compact />
                )}
                <div className="grid grid-cols-2 gap-2">
                  <label className="min-w-0 space-y-1 text-sm font-medium">
                    <span>{t.dong.cardFirstName}</span>
                    <input className={inputClass} dir="auto" maxLength={60}
                      value={card.firstName} onChange={(event) => updateCard(index, { ...card, firstName: event.target.value })} />
                  </label>
                  <label className="min-w-0 space-y-1 text-sm font-medium">
                    <span>{t.dong.cardLastName}</span>
                    <input className={inputClass} dir="auto" maxLength={60}
                      value={card.lastName} onChange={(event) => updateCard(index, { ...card, lastName: event.target.value })} />
                  </label>
                </div>
                {(card.number || card.firstName || card.lastName) && (
                  <button type="button" className={ghostButton} onClick={() => updateCard(index, EMPTY_CARD)}>{t.dong.removeCard}</button>
                )}
              </fieldset>
            ))}
            {cardError && <p className="text-sm text-danger" role="alert">{cardError}</p>}
            <button type="submit" className={primaryButton} disabled={cardBusy}>{t.dong.saveCards}</button>
          </form>
        </Sheet>
      )}

      {receiptPreview && (
        <Sheet title={t.dong.receipts} onClose={() => setReceiptPreview(null)}>
          <DeferredImage
            src={receiptPreview}
            className="min-h-40 w-full bg-sunken text-brand-ink"
            imgClassName="max-h-[70dvh] w-full object-contain"
            fallback={<Receipt size={32} weight="duotone" aria-hidden />}
          />
        </Sheet>
      )}
    </div>
  );
}
