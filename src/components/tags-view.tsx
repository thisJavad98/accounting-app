"use client";

import { useMemo, useState } from "react";
import { tagSpend } from "@/lib/tags";
import { v2 } from "@/lib/v2-copy";
import { Money } from "./money";
import { useStore } from "./store";
import { inputClass, primaryButton, secondaryButton } from "./ui";

function stampNow() {
  return Date.now();
}

export function TagsView() {
  const { settings, tags, transactions, saveTag, deleteTag } = useStore();
  const words = v2[settings.locale];
  const [name, setName] = useState("");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const visible = useMemo(
    () => tags.filter((tag) => tag.name.includes(query.trim()) || !query.trim()),
    [tags, query],
  );

  return (
    <div className="flex flex-col gap-4 px-4 py-5">
      <h1 className="text-2xl font-bold">{words.tags}</h1>
      <form className="flex gap-2" onSubmit={(event) => {
        event.preventDefault();
        if (!name.trim()) return;
        const now = stampNow();
        const current = editing ? tags.find((tag) => tag.id === editing) : null;
        void saveTag(current
          ? { ...current, name: name.trim(), updatedAt: now }
          : { id: `tag_${now.toString(36)}`, name: name.trim(), color: "#c8440f", createdAt: now, updatedAt: now },
        ).then((ok) => { if (ok) { setName(""); setEditing(null); } });
      }}>
        <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} placeholder={words.name} />
        <button className={`${primaryButton} w-auto px-5`} type="submit">{editing ? words.save : words.save}</button>
      </form>
      <input className={inputClass} value={query} onChange={(event) => setQuery(event.target.value)} placeholder={words.tagSearch} />
      {visible.map((tag) => {
        const spend = tagSpend(transactions, tag.id).get(settings.currency) ?? BigInt(0);
        return (
          <div key={tag.id} className="flex items-center justify-between rounded-2xl border border-line bg-surface px-4 py-3">
            <span className="flex items-center gap-2 font-semibold">
              <span className="size-3 rounded-full" style={{ background: tag.color ?? "#c8440f" }} />
              {tag.name}
            </span>
            <span className="flex items-center gap-3">
              <Money value={spend} />
              <button type="button" className={secondaryButton + " h-10 w-auto px-3 text-sm"} onClick={() => { setEditing(tag.id); setName(tag.name); }}>{words.edit}</button>
              <button type="button" className={secondaryButton + " h-10 w-auto px-3 text-sm"} onClick={() => {
                if (confirm(words.confirmTagDelete)) void deleteTag(tag.id);
              }}>{words.delete}</button>
            </span>
          </div>
        );
      })}
    </div>
  );
}
