"use client";

import { ClipboardText } from "@phosphor-icons/react";
import { useId, useState } from "react";
import { looksLikeBankSms, MAX_SMS_LENGTH } from "@/lib/sms-parser";
import { Sheet } from "./sheet";
import { useStore } from "./store";
import { inputClass, primaryButton, secondaryButton } from "./ui";

/** `text` is clipboard content the reader could not make sense of, shown so it can be fixed by hand. */
export function SmsSheet({ text: initial = "" }: { text?: string }) {
  const { t, closeSheet, receiveSms } = useStore();
  const [text, setText] = useState(initial);
  const [error, setError] = useState<string | null>(initial ? t.sms.notFound : null);
  const [reading, setReading] = useState(false);
  const fieldId = useId();

  async function submit(raw: string, fromClipboard = false) {
    setReading(true);
    try {
      if (await receiveSms(raw)) {
        setText("");
      } else {
        if (fromClipboard && looksLikeBankSms(raw)) setText(raw);
        setError(t.sms.notFound);
      }
    } finally {
      setReading(false);
    }
  }

  async function pasteFromClipboard() {
    let clip: string;
    try {
      clip = await navigator.clipboard.readText();
    } catch {
      setError(t.sms.clipboardDenied);
      return;
    }
    if (clip.trim()) await submit(clip, true);
    else setError(t.sms.clipboardNotSms);
  }

  return (
    <Sheet title={t.sms.title} onClose={closeSheet}>
      <form
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          void submit(text);
        }}
      >
        <div className="flex flex-col gap-2">
          <label htmlFor={fieldId} className="text-sm font-semibold">
            {t.sms.label}
          </label>
          <textarea
            id={fieldId}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setError(null);
            }}
            rows={5}
            maxLength={MAX_SMS_LENGTH}
            autoComplete="off"
            spellCheck={false}
            dir="auto"
            placeholder={t.sms.placeholder}
            aria-invalid={!!error}
            aria-describedby={`${fieldId}-help`}
            className={`${inputClass} resize-none leading-relaxed`}
          />
          {error ? (
            <p id={`${fieldId}-help`} className="text-sm font-medium text-danger">
              {error}
            </p>
          ) : (
            <p id={`${fieldId}-help`} className="text-sm text-muted">
              {t.sms.helper}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-3">
          <button type="button" disabled={reading} onClick={pasteFromClipboard} className={primaryButton}>
            <ClipboardText size={20} aria-hidden />
            {t.sms.paste}
          </button>
          <button type="submit" disabled={reading || !text.trim()} className={secondaryButton}>
            {t.sms.read}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
