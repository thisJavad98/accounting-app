"use client";

import { CaretLeft, ClipboardText } from "@phosphor-icons/react";
import { AppLink } from "./app-link";
import { SmsImportForm } from "./sms-sheet";
import { useStore } from "./store";

export function SmsImportView() {
  const { t } = useStore();
  return (
    <div className="flex flex-col gap-5 px-5 pt-[max(env(safe-area-inset-top),1.5rem)]">
      <AppLink href="/app/settings/sms-ios" className="inline-flex h-10 w-fit items-center gap-1 rounded-full bg-sunken ps-2.5 pe-4 text-sm font-medium">
        <CaretLeft size={16} weight="bold" className="rtl:rotate-180" aria-hidden />
        {t.settings.smsIosGuide}
      </AppLink>
      <section className="grid gap-4 rounded-2xl bg-sunken p-4">
        <div className="flex items-start gap-3">
          <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand-ink">
            <ClipboardText size={22} weight="duotone" aria-hidden />
          </span>
          <div className="grid gap-1">
            <h1 className="text-lg font-black">{t.smartSms.entry}</h1>
            <p className="text-sm text-muted">{t.smartSms.entryBody}</p>
          </div>
        </div>
        <SmsImportForm shortcut />
      </section>
    </div>
  );
}
