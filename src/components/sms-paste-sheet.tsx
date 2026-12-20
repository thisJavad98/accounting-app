"use client";

import { ClipboardText } from "@phosphor-icons/react";
import { useState } from "react";
import { looksLikeBankSms } from "@/lib/sms-parser";
import { Sheet } from "./sheet";
import { useStore } from "./store";
import { ghostButton, primaryButton } from "./ui";

/**
 * The first half of reading a bank SMS the Shortcut left on the clipboard. Once the text is read this
 * sheet gives way to the confirmation one, so the whole thing reads as a single drawer to the user.
 */
export function SmsPasteSheet() {
  const { t, closeSheet, receiveSms, openSheet, notify } = useStore();
  const [reading, setReading] = useState(false);

  async function read() {
    setReading(true);
    let text: string;
    try {
      text = (await navigator.clipboard.readText()).trim();
    } catch {
      setReading(false);
      openSheet({ type: "sms" });
      return;
    }
    try {
      if (text && await receiveSms(text, "clipboard")) return;
      const keep = looksLikeBankSms(text);
      notify(keep ? t.sms.notFound : t.sms.clipboardNotSms, "error");
      openSheet(keep ? { type: "sms", text } : { type: "sms" });
    } finally {
      setReading(false);
    }
  }

  return (
    <Sheet title={t.sms.offerTitle} description={t.sms.offerBody} onClose={closeSheet}>
      <div className="flex flex-col gap-3">
        <button type="button" disabled={reading} onClick={read} className={primaryButton}>
          <ClipboardText size={20} aria-hidden />
          {t.sms.offerRead}
        </button>
        <button type="button" onClick={closeSheet} className={ghostButton}>
          {t.sms.offerLater}
        </button>
      </div>
    </Sheet>
  );
}
