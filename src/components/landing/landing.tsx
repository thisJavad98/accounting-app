"use client";

import { useEffect } from "react";
import { PoweredByFooter } from "@/components/powered-by-footer";
import { formatNumber } from "@/lib/format";
import { landingCopy } from "@/lib/landing-copy";
import { PLUS_PRICING } from "@/lib/plus-config";
import { consumeSmsHandover } from "@/lib/sms-handover";
import { Bento } from "./bento";
import { Hero } from "./hero";
import { LandingNav } from "./nav";
import {
  BankMarquee,
  FinalCta,
  Manifesto,
  PortfolioShowcase,
  SavingsShowcase,
  Steps,
} from "./sections";
import { SmsStory } from "./sms-story";
import { useLandingLocale } from "./use-locale";

export function Landing() {
  const locale = useLandingLocale();
  const copy = landingCopy[locale];

  useEffect(() => {
    const handoff = consumeSmsHandover();
    if (handoff) location.replace(handoff.type === "clipboard" ? "/app#paste-sms" : "/app#legacy-sms");
  }, []);

  return (
    <div className="min-h-[100dvh] bg-bg text-ink">
      <LandingNav copy={copy} locale={locale} />
      <main>
        <Hero copy={copy} locale={locale} />
        <SmsStory copy={copy} />
        <SavingsShowcase copy={copy} locale={locale} />
        <PortfolioShowcase copy={copy} locale={locale} />
        <Bento copy={copy} locale={locale} />
        <BankMarquee copy={copy} />
        <Manifesto copy={copy} />
        <Steps copy={copy} locale={locale} />
        <section className="mx-auto max-w-5xl px-5 py-20 md:px-8">
          <p className="mb-3 text-xs font-bold tracking-[0.18em] text-brand uppercase">{copy.plus.eyebrow}</p>
          <h2 className="text-3xl font-black tracking-tight md:text-4xl">{copy.plus.title}</h2>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted">{copy.plus.body}</p>
          <div className="mt-8 grid gap-3 md:grid-cols-3">
            {[
              [copy.plus.planning, copy.plus.previewPlanning],
              [copy.plus.insights, copy.plus.previewInsights],
              [copy.plus.assets, copy.plus.previewAssets],
            ].map(([line, preview]) => (
              <div key={String(line)} className="rounded-2xl bg-sunken p-5">
                <p className="text-sm font-semibold leading-relaxed">{line as string}</p>
                <p className="mt-3 text-[11px] font-bold text-brand-ink">{copy.plus.illustrative}</p>
                <ul className="mt-2 flex flex-col gap-1.5 text-sm text-muted">
                  {(preview as string[]).map((item) => <li key={item}>{item}</li>)}
                </ul>
              </div>
            ))}
          </div>
          <div className="mt-8 grid gap-3 md:grid-cols-2">
            <div className="rounded-2xl bg-sunken p-5">
              <p className="font-bold">{copy.plus.free}</p>
              <ul className="mt-3 flex flex-col gap-2 text-sm leading-relaxed text-muted">
                {copy.plus.freeItems.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </div>
            <div className="rounded-2xl bg-sunken p-5">
              <p className="font-bold">{copy.plus.paid}</p>
              <p className="mt-2 text-sm text-muted">{copy.plus.monthly}: {formatNumber(PLUS_PRICING.monthlyIrt, locale)} {locale === "fa" ? "تومان" : "toman"}</p>
              <p className="text-sm text-muted">{copy.plus.yearly}: {formatNumber(PLUS_PRICING.yearlyIrt, locale)} {locale === "fa" ? "تومان" : "toman"}</p>
              <ul className="mt-3 flex flex-col gap-2 text-sm leading-relaxed text-muted">
                {copy.plus.plusItems.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </div>
          </div>
          <p className="mt-4 text-sm text-muted">{copy.plus.coreFree}</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <a href="/app" className="inline-flex h-12 items-center rounded-full bg-brand px-5 text-sm font-semibold text-on-brand">{copy.plus.openApp}</a>
            <a href="/app/settings/plus" className="inline-flex h-12 items-center rounded-full bg-sunken px-5 text-sm font-semibold">{copy.plus.discover}</a>
          </div>
        </section>
        <FinalCta copy={copy} locale={locale} />
      </main>
      <PoweredByFooter />
    </div>
  );
}
