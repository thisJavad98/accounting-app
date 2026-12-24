"use client";

import { ClipboardText } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { groupInvitePath, parseGroupInvite } from "@/lib/group-invite";
import { Sheet } from "./sheet";
import { useStore } from "./store";
import { inputClass, primaryButton, secondaryButton } from "./ui";

export function GroupInviteSheet({ initial = "" }: { initial?: string }) {
  const { t, closeSheet } = useStore();
  const router = useRouter();
  const [text, setText] = useState(initial);
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);

  function open(raw: string) {
    const token = parseGroupInvite(raw, location.origin);
    if (!token) { setError(t.dong.invalidInviteLink); return; }
    closeSheet();
    router.push(groupInvitePath(token, true));
  }

  async function paste() {
    setReading(true);
    setError("");
    try {
      const raw = await navigator.clipboard.readText();
      setText(raw);
      open(raw);
    } catch { setError(t.dong.inviteClipboardDenied); }
    finally { setReading(false); }
  }

  return (
    <Sheet title={t.dong.joinWithLink} description={t.dong.pasteInviteHint} onClose={closeSheet}>
      <form className="flex flex-col gap-4" onSubmit={(event) => { event.preventDefault(); open(text); }}>
        <button type="button" className={secondaryButton} disabled={reading} onClick={() => void paste()}>
          <ClipboardText size={20} aria-hidden />{t.dong.openCopiedInvite}
        </button>
        <label className="flex flex-col gap-2 text-sm font-medium">
          {t.dong.invite}
          <textarea className={`${inputClass} resize-none`} dir="auto" rows={3} maxLength={4096} value={text}
            onChange={(event) => { setText(event.target.value); setError(""); }} />
        </label>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <button type="submit" className={primaryButton} disabled={reading || !text.trim()}>{t.dong.join}</button>
      </form>
    </Sheet>
  );
}
