"use client";

import { ClipboardText } from "@phosphor-icons/react";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { groupInvitePath, parseGroupInvite } from "@/lib/group-invite";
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
  const router = useRouter();

  async function read(kind: "sms" | "invite") {
    setReading(true);
    let text: string;
    try {
      text = (await navigator.clipboard.readText()).trim();
    } catch {
      setReading(false);
      openSheet(kind === "invite" ? { type: "group-invite" } : { type: "sms" });
      return;
    }
    try {
      const invite = parseGroupInvite(text, location.origin);
      if (invite) {
        closeSheet();
        router.push(groupInvitePath(invite, true));
        return;
      }
      if (kind === "invite") { openSheet({ type: "group-invite", text }); return; }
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
        <button type="button" disabled={reading} onClick={() => void read("invite")} className={primaryButton}>
          <ClipboardText size={20} aria-hidden />
          {t.dong.openCopiedInvite}
        </button>
        <button type="button" disabled={reading} onClick={() => void read("sms")} className={primaryButton}>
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
