"use client";

import { Check, Checks, PaperPlaneTilt, X } from "@phosphor-icons/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { addDays, dayKey, formatDayLong, formatTime, todayKey } from "@/lib/dates";
import { formatNumber } from "@/lib/format";
import type { Locale } from "@/lib/types";
import { Sheet } from "./sheet";
import { UserAvatar } from "./user-avatar";

export type DongChatReply = {
  id: string;
  nickname: string;
  body: string;
  deleted: boolean;
};

export type DongChatMessage = {
  id: string;
  body: string;
  created_at: string;
  user_id: string;
  nickname: string;
  has_avatar?: boolean;
  deleted?: boolean;
  seen?: boolean;
  reply?: DongChatReply | null;
};

type ChatCopy = {
  chatEmpty: string;
  chatDropped: string;
  chatPlaceholder: string;
  send: string;
  today: string;
  yesterday: string;
  charCount: (n: string) => string;
  reply: string;
  replyTo: (name: string) => string;
  cancelReply: string;
  deleteMessage: string;
  deleteMessageConfirm: string;
  deletedMessage: string;
  messageActions: string;
  sent: string;
  seen: string;
};

export function DongChat({
  messages,
  userId,
  locale,
  draft,
  dropped,
  copy,
  busy,
  readOnly = false,
  onDraft,
  onSend,
  onDelete,
}: {
  messages: DongChatMessage[];
  userId: string | undefined;
  locale: Locale;
  draft: string;
  dropped: boolean;
  copy: ChatCopy;
  busy?: boolean;
  readOnly?: boolean;
  onDraft: (value: string) => void;
  onSend: (body: string, replyTo: string | null) => boolean | Promise<boolean>;
  onDelete: (id: string) => void;
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const stickToBottom = useRef(true);
  const pressTimer = useRef<number | null>(null);
  const pressStart = useRef<{ x: number; y: number } | null>(null);
  const today = todayKey();
  const yesterday = addDays(today, -1);
  const [reply, setReply] = useState<DongChatMessage | null>(null);
  const [action, setAction] = useState<DongChatMessage | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const rows = useMemo(() => {
    return messages.map((message, index) => {
      const at = Date.parse(message.created_at);
      const day = dayKey(new Date(at));
      const prev = messages[index - 1];
      const next = messages[index + 1];
      const prevDay = prev ? dayKey(new Date(Date.parse(prev.created_at))) : "";
      const nextDay = next ? dayKey(new Date(Date.parse(next.created_at))) : "";
      const mine = message.user_id === userId;
      const groupedWithPrev = !!prev && prev.user_id === message.user_id && prevDay === day;
      const groupedWithNext = !!next && next.user_id === message.user_id && nextDay === day;
      return {
        message,
        at,
        day,
        mine,
        showDate: day !== prevDay,
        showName: !mine && !groupedWithPrev,
        groupedWithPrev,
        tail: !groupedWithNext,
      };
    });
  }, [messages, userId]);

  useEffect(() => {
    const node = scrollerRef.current;
    if (!node || !stickToBottom.current) return;
    node.scrollTop = node.scrollHeight;
  }, [messages.length, draft, reply]);

  useEffect(() => {
    const field = fieldRef.current;
    if (!field) return;
    field.style.height = "0px";
    field.style.height = `${Math.min(field.scrollHeight, 120)}px`;
  }, [draft]);

  function dateLabel(day: string) {
    if (day === today) return copy.today;
    if (day === yesterday) return copy.yesterday;
    return formatDayLong(day, locale);
  }

  function clearPress() {
    if (pressTimer.current) window.clearTimeout(pressTimer.current);
    pressTimer.current = null;
    pressStart.current = null;
  }

  function openActions(message: DongChatMessage) {
    if (readOnly) return;
    setConfirmDelete(false);
    setAction(message);
  }

  function startReply(message: DongChatMessage) {
    setReply(message);
    setAction(null);
    window.setTimeout(() => fieldRef.current?.focus(), 0);
  }

  async function submit() {
    const body = (fieldRef.current?.value ?? draft).trim();
    if (!body || busy) return;
    stickToBottom.current = true;
    const sent = await onSend(body, reply?.id ?? null);
    if (sent) setReply(null);
  }

  function preview(message: DongChatMessage) {
    return message.deleted ? copy.deletedMessage : message.body;
  }

  return (
    <div className="dong-chat-wall flex min-h-0 flex-1 flex-col">
      {dropped && (
        <p className="bg-[var(--chat-date)] px-4 py-2 text-center text-xs text-warning">{copy.chatDropped}</p>
      )}
      <div
        ref={scrollerRef}
        className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-3 py-3"
        onScroll={(event) => {
          const node = event.currentTarget;
          stickToBottom.current = node.scrollHeight - node.scrollTop - node.clientHeight < 80;
        }}
      >
        {rows.length === 0 ? (
          <div className="flex h-full items-center justify-center px-6">
            <p className="rounded-full bg-[var(--chat-date)] px-4 py-2 text-center text-sm text-muted shadow-[0_1px_2px_rgb(var(--shadow)/0.14)]">
              {copy.chatEmpty}
            </p>
          </div>
        ) : (
          <ul className="flex min-h-full flex-col justify-end">
            {rows.map((row) => (
              <li key={row.message.id} className={row.groupedWithPrev ? "mt-0.5" : "mt-2"}>
                {row.showDate && (
                  <div className="my-3 flex justify-center">
                    <span className="rounded-full bg-[var(--chat-date)] px-3 py-1 text-[11px] font-semibold text-muted shadow-[0_1px_2px_rgb(var(--shadow)/0.12)]">
                      {dateLabel(row.day)}
                    </span>
                  </div>
                )}
                <div className={`flex items-end gap-1.5 ${row.mine ? "justify-end" : "justify-start"}`}>
                  {!row.mine && (
                    row.tail ? (
                      <UserAvatar userId={row.message.user_id} hasAvatar={Boolean(row.message.has_avatar)} size={28} />
                    ) : (
                      <span className="size-7 shrink-0" aria-hidden />
                    )
                  )}
                  <button
                    type="button"
                    aria-label={copy.messageActions}
                    className={`relative min-w-[4.75rem] max-w-[78%] px-2.5 pb-5 pt-1.5 text-start shadow-[0_1px_2px_rgb(var(--shadow)/0.16)] ring-1 ring-ink/5 ${
                      row.mine
                        ? `bg-[var(--chat-own)] text-ink ${row.tail ? "rounded-[18px] rounded-ee-[4px]" : "rounded-[18px]"}`
                        : `bg-[var(--chat-other)] text-ink ${row.tail ? "rounded-[18px] rounded-es-[4px]" : "rounded-[18px]"}`
                    }`}
                    onPointerDown={(event) => {
                      pressStart.current = { x: event.clientX, y: event.clientY };
                      pressTimer.current = window.setTimeout(() => openActions(row.message), 420);
                    }}
                    onPointerMove={(event) => {
                      const start = pressStart.current;
                      if (!start) return;
                      if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 8) clearPress();
                    }}
                    onPointerUp={clearPress}
                    onPointerCancel={clearPress}
                    onClick={() => openActions(row.message)}
                    onContextMenu={(event) => {
                      event.preventDefault();
                      openActions(row.message);
                    }}
                  >
                    {row.showName && (
                      <p className="px-0.5 text-[12px] font-bold text-brand-ink">{row.message.nickname}</p>
                    )}
                    {row.message.reply && (
                      <span className="mb-1 block rounded-xl bg-ink/5 px-2 py-1">
                        <span className="block text-[11px] font-bold text-brand-ink">{row.message.reply.nickname}</span>
                        <span className="block truncate text-[12px] text-muted">
                          {row.message.reply.deleted ? copy.deletedMessage : row.message.reply.body}
                        </span>
                      </span>
                    )}
                    <span className={`block whitespace-pre-wrap break-words px-0.5 text-[15px] leading-snug ${row.message.deleted ? "italic text-muted" : ""}`} dir="auto">
                      {row.message.deleted ? copy.deletedMessage : row.message.body}
                    </span>
                    <span className={`absolute bottom-1 end-2 inline-flex items-center gap-1 text-[11px] leading-none tabular-nums ${row.mine ? "text-[var(--chat-own-time)]" : "text-[var(--chat-other-time)]"}`}>
                      {row.mine && !row.message.deleted && (
                        row.message.seen ? (
                          <Checks size={14} weight="bold" aria-label={copy.seen} />
                        ) : (
                          <Check size={14} weight="bold" aria-label={copy.sent} />
                        )
                      )}
                      {formatTime(row.at, locale)}
                    </span>
                  </button>
                  {row.mine && (
                    row.tail ? (
                      <UserAvatar userId={row.message.user_id} hasAvatar={Boolean(row.message.has_avatar)} size={28} />
                    ) : (
                      <span className="size-7 shrink-0" aria-hidden />
                    )
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      {!readOnly && <form
        className="shrink-0 bg-bg px-2 pb-2 pt-1"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        {draft.length > 900 && (
          <p className="px-3 pb-1 text-[11px] text-muted">{copy.charCount(formatNumber(draft.length, locale, 0))}</p>
        )}
        <div className="rounded-[22px] border border-line bg-surface has-[textarea:focus]:border-brand has-[textarea:focus]:ring-4 has-[textarea:focus]:ring-brand/15">
          {reply && (
            <div className="flex items-start gap-2 border-b border-line/70 px-3 py-2">
              <span className="mt-0.5 w-0.5 self-stretch rounded-full bg-brand" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block text-[12px] font-bold text-brand-ink">{copy.replyTo(reply.nickname)}</span>
                <span className="block truncate text-[12px] text-muted">{preview(reply)}</span>
              </span>
              <button type="button" className="grid size-8 shrink-0 place-items-center rounded-full text-muted" aria-label={copy.cancelReply} onClick={() => setReply(null)}>
                <X size={16} weight="bold" aria-hidden />
              </button>
            </div>
          )}
          <div className="flex items-end gap-1 px-1.5 py-1">
            <textarea
              ref={fieldRef}
              className="no-scrollbar max-h-[120px] min-h-11 flex-1 resize-none overflow-y-auto bg-transparent px-3 py-2.5 text-base text-ink placeholder:text-faint outline-none"
              rows={1}
              maxLength={1000}
              value={draft}
              placeholder={copy.chatPlaceholder}
              aria-label={copy.chatPlaceholder}
              onChange={(event) => onDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  submit();
                }
              }}
            />
            <button
              type="submit"
              aria-label={copy.send}
              disabled={!draft.trim() || busy}
              className="mb-0.5 inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-brand text-on-brand transition-transform active:scale-[0.96] disabled:opacity-40"
            >
              <PaperPlaneTilt size={20} weight="fill" className="rtl:-scale-x-100" aria-hidden />
            </button>
          </div>
        </div>
      </form>}
      {action && !readOnly && (
        <Sheet title={copy.messageActions} onClose={() => setAction(null)}>
          <div className="flex flex-col gap-2">
            <button type="button" className="rounded-2xl bg-sunken px-4 py-3 text-start text-sm font-bold" onClick={() => startReply(action)}>
              {copy.reply}
            </button>
            {action.user_id === userId && !action.deleted && (
              <button
                type="button"
                className="rounded-2xl bg-danger/10 px-4 py-3 text-start text-sm font-bold text-danger"
                onClick={() => {
                  if (!confirmDelete) {
                    setConfirmDelete(true);
                    return;
                  }
                  onDelete(action.id);
                  if (reply?.id === action.id) setReply(null);
                  setAction(null);
                }}
              >
                {confirmDelete ? copy.deleteMessageConfirm : copy.deleteMessage}
              </button>
            )}
          </div>
        </Sheet>
      )}
    </div>
  );
}
