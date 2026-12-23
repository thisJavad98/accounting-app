"use client";

import { PaperPlaneTilt } from "@phosphor-icons/react";
import { useEffect, useMemo, useRef } from "react";
import { addDays, dayKey, formatDayLong, formatTime, todayKey } from "@/lib/dates";
import { formatNumber } from "@/lib/format";
import type { Locale } from "@/lib/types";
import { UserAvatar } from "./user-avatar";

export type DongChatMessage = {
  id: string;
  body: string;
  created_at: string;
  user_id: string;
  nickname: string;
  has_avatar?: boolean;
};

type ChatCopy = {
  chatEmpty: string;
  chatDropped: string;
  chatPlaceholder: string;
  send: string;
  today: string;
  yesterday: string;
  charCount: (n: string) => string;
};

export function DongChat({
  messages,
  userId,
  locale,
  draft,
  dropped,
  copy,
  busy,
  onDraft,
  onSend,
}: {
  messages: DongChatMessage[];
  userId: string | undefined;
  locale: Locale;
  draft: string;
  dropped: boolean;
  copy: ChatCopy;
  busy?: boolean;
  onDraft: (value: string) => void;
  onSend: (body: string) => void;
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const stickToBottom = useRef(true);
  const today = todayKey();
  const yesterday = addDays(today, -1);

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
  }, [messages.length, draft]);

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

  function submit() {
    const body = (fieldRef.current?.value ?? draft).trim();
    if (!body || busy) return;
    stickToBottom.current = true;
    onSend(body);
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
                  <div
                    className={`relative min-w-[4.75rem] max-w-[78%] px-2.5 pb-[1.15rem] pt-1.5 shadow-[0_1px_2px_rgb(var(--shadow)/0.16)] ring-1 ring-ink/5 ${
                      row.mine
                        ? `bg-[var(--chat-own)] text-ink ${row.tail ? "rounded-[18px] rounded-ee-[4px]" : "rounded-[18px]"}`
                        : `bg-[var(--chat-other)] text-ink ${row.tail ? "rounded-[18px] rounded-es-[4px]" : "rounded-[18px]"}`
                    }`}
                  >
                    {row.showName && (
                      <p className="px-0.5 text-[12px] font-bold text-brand-ink">{row.message.nickname}</p>
                    )}
                    <p className="whitespace-pre-wrap break-words px-0.5 text-[15px] leading-snug" dir="auto">
                      {row.message.body}
                    </p>
                    <span className={`absolute bottom-1 end-2 text-[11px] leading-none tabular-nums ${row.mine ? "text-[var(--chat-own-time)]" : "text-[var(--chat-other-time)]"}`}>
                      {formatTime(row.at, locale)}
                    </span>
                  </div>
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
      <form
        className="shrink-0 border-t border-line/70 bg-bg px-2 py-2"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        {draft.length > 900 && (
          <p className="px-3 pb-1 text-[11px] text-muted">{copy.charCount(formatNumber(draft.length, locale, 0))}</p>
        )}
        <div className="flex items-end gap-2">
          <textarea
            ref={fieldRef}
            className="no-scrollbar max-h-[120px] min-h-11 flex-1 resize-none overflow-y-auto rounded-[22px] border border-line bg-surface px-4 py-2.5 text-[15px] text-ink placeholder:text-faint outline-none focus:border-brand focus:ring-4 focus:ring-brand/15"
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
      </form>
    </div>
  );
}
