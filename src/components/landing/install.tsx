"use client";

import { AndroidLogo, AppleLogo, DeviceMobile } from "@phosphor-icons/react";
import type { LandingCopy } from "@/lib/landing-copy";

const MYKET_URL = "https://myket.ir/app/app.dakhl.twa";

export function InstallSection({ copy }: { copy: LandingCopy }) {
  const install = copy.install;
  return (
    <section id="install" className="mx-auto max-w-7xl px-5 py-20 md:px-8 md:py-28">
      <div className="max-w-2xl">
        <h2 className="text-3xl font-black tracking-tight md:text-5xl">{install.title}</h2>
        <p className="mt-4 max-w-[52ch] text-base leading-relaxed text-muted md:text-lg">{install.body}</p>
      </div>
      <div className="mt-10 grid gap-4 md:grid-cols-3">
        <article className="flex flex-col gap-4 rounded-[1.75rem] border border-line bg-surface p-6">
          <span className="inline-flex size-11 items-center justify-center rounded-2xl bg-brand-soft text-brand-ink">
            <AndroidLogo size={24} weight="fill" aria-hidden />
          </span>
          <h3 className="text-xl font-black">{install.androidTitle}</h3>
          <p className="flex-1 text-sm leading-relaxed text-muted">{install.androidBody}</p>
          <a
            href={MYKET_URL}
            rel="noreferrer"
            className="inline-flex min-h-12 items-center justify-center rounded-full bg-brand px-5 text-sm font-bold text-on-brand"
          >
            {install.androidCta}
          </a>
        </article>
        <article className="flex flex-col gap-4 rounded-[1.75rem] border border-line bg-surface p-6">
          <span className="inline-flex size-11 items-center justify-center rounded-2xl bg-brand-soft text-brand-ink">
            <AppleLogo size={24} weight="fill" aria-hidden />
          </span>
          <h3 className="text-xl font-black">{install.iosTitle}</h3>
          <p className="flex-1 text-sm leading-relaxed text-muted">{install.iosBody}</p>
          <a
            href="/app"
            className="inline-flex min-h-12 items-center justify-center rounded-full bg-sunken px-5 text-sm font-bold text-ink"
          >
            {install.iosCta}
          </a>
        </article>
        <article className="flex flex-col gap-4 rounded-[1.75rem] border border-line bg-surface p-6">
          <span className="inline-flex size-11 items-center justify-center rounded-2xl bg-brand-soft text-brand-ink">
            <DeviceMobile size={24} weight="duotone" aria-hidden />
          </span>
          <h3 className="text-xl font-black">{install.pwaTitle}</h3>
          <p className="flex-1 text-sm leading-relaxed text-muted">{install.pwaBody}</p>
          <a
            href="/app"
            className="inline-flex min-h-12 items-center justify-center rounded-full bg-sunken px-5 text-sm font-bold text-ink"
          >
            {copy.openApp}
          </a>
        </article>
      </div>
    </section>
  );
}
