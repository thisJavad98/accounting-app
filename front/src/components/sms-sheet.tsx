"use client";

import { ClipboardText } from "@phosphor-icons/react";
import { useId, useRef, useState } from "react";
import { localizeDigits } from "@/lib/format";
import { analyzeBankSms, looksLikeBankSms, MAX_SMS_LENGTH } from "@/lib/sms-parser";
import { redactSmsExample } from "@/lib/sms/redact";
import type { SmsImportMethod } from "@/lib/types";
import { Sheet } from "./sheet";
import { useStore } from "./store";
import { ghostButton, inputClass, primaryButton, secondaryButton } from "./ui";

export function SmsImportForm({ initial = "", shortcut = false }: { initial?: string; shortcut?: boolean }) {
  const { t, settings, receiveSms, openSheet, notify } = useStore();
  const copy = t.smartSms;
  const [text, setText] = useState(() => localizeDigits(initial, settings.locale));
  const [error, setError] = useState<string | null>(initial ? copy.unsupported : null);
  const [bank, setBank] = useState("");
  const [report, setReport] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const busy = useRef(false);
  const fieldId = useId();

  async function submit(raw: string, method: SmsImportMethod) {
    if (await receiveSms(raw, method)) {
      setText("");
      setError(null);
      setBank("");
      setReport(null);
      return;
    }
    const result = analyzeBankSms(raw);
    if (method !== "paste" && looksLikeBankSms(raw)) setText(localizeDigits(raw, settings.locale));
    if (result.status === "rejected") setError(copy.rejected);
    else if (result.status === "unsupported") {
      setBank(result.bank);
      setError(result.reason === "too-long" ? copy.tooLong : raw.trim() ? copy.unsupported : t.sms.clipboardNotSms);
    } else setError(t.sms.readFailed);
  }

  async function read(fromClipboard: boolean) {
    if (busy.current) return;
    busy.current = true;
    setReading(true);
    setError(null);
    setReport(null);
    setBank("");
    try {
      const raw = fromClipboard ? await navigator.clipboard.readText() : text;
      await submit(raw, fromClipboard ? (shortcut ? "shortcut" : "clipboard") : "paste");
    } catch {
      setError(fromClipboard ? t.sms.clipboardDenied : t.sms.readFailed);
    } finally {
      busy.current = false;
      setReading(false);
    }
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={(event) => {
      event.preventDefault();
      void read(false);
    }}>
      {shortcut && (
        <button type="button" disabled={reading} onClick={() => void read(true)} className={primaryButton}>
          <ClipboardText size={20} aria-hidden />{t.sms.paste}
        </button>
      )}
      <div className="flex flex-col gap-2">
        <label htmlFor={fieldId} className="text-sm font-semibold">
          {shortcut ? copy.pasteManually : t.sms.label}
        </label>
        <textarea
          id={fieldId}
          value={text}
          onChange={(event) => {
            setText(localizeDigits(event.target.value, settings.locale));
            setBank("");
            setError(null);
            setReport(null);
          }}
          rows={4}
          maxLength={MAX_SMS_LENGTH}
          autoComplete="off"
          spellCheck={false}
          dir="auto"
          placeholder={t.sms.placeholder}
          aria-invalid={!!error}
          aria-describedby={`${fieldId}-help`}
          className={`${inputClass} resize-none leading-relaxed`}
        />
        <p id={`${fieldId}-help`} role={error ? "alert" : undefined} className={`text-sm ${error ? "text-danger" : "text-muted"}`}>
          {error ?? t.sms.helper}
        </p>
      </div>
      {!shortcut && (
        <button type="button" disabled={reading} onClick={() => void read(true)} className={primaryButton}>
          <ClipboardText size={20} aria-hidden />{t.sms.paste}
        </button>
      )}
      <button type="submit" disabled={reading || !text.trim()} className={secondaryButton}>{t.sms.read}</button>
      {error && (
        <div className="grid gap-2">
          <button type="button" className={ghostButton} onClick={() => openSheet({
            type: "tx", id: null, draft: bank ? {
              kind: "expense", amountText: "", title: "", note: "", unnecessary: false, bank,
            } : undefined,
          })}>{t.add.manual}</button>
          {looksLikeBankSms(text) && report === null && (
            <button type="button" className="justify-self-start text-sm font-semibold text-brand-ink underline underline-offset-2"
              onClick={() => setReport(localizeDigits(redactSmsExample(text), settings.locale))}>{copy.redaction}</button>
          )}
          {report !== null && <>
            <label className="grid gap-2 text-sm text-muted">
              {copy.redactionBody}
              <textarea value={report} onChange={(event) => setReport(localizeDigits(event.target.value, settings.locale))} dir="auto" rows={4} maxLength={MAX_SMS_LENGTH} className={inputClass} />
            </label>
            <button type="button" className={secondaryButton} disabled={!report.trim()} onClick={async () => {
              try {
                await navigator.clipboard.writeText(report);
                notify(t.settings.copied);
              } catch {
                notify(t.sms.clipboardDenied, "error");
              }
            }}>{copy.redactionCopy}</button>
          </>}
        </div>
      )}
    </form>
  );
}

export function SmsSheet({ text = "" }: { text?: string }) {
  const { t, closeSheet } = useStore();
  return <Sheet title={t.sms.title} onClose={closeSheet}><SmsImportForm initial={text} /></Sheet>;
}
