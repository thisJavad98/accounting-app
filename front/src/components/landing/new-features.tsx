"use client";

import { ArrowsClockwise, ArrowUpRight, CurrencyCircleDollar, Receipt } from "@phosphor-icons/react";
import Link from "next/link";
import { useState } from "react";
import { DeferredNextImage } from "@/components/deferred-image";
import type { LandingCopy } from "@/lib/landing-copy";
import { RELEASES } from "@/lib/releases";
import type { Locale } from "@/lib/types";

type Unit = "IRT" | "IRR" | "USD";

export function NewFeatures({ copy, locale }: { copy: LandingCopy; locale: Locale }) {
  const { receipt, currency, updates } = copy.fresh;
  const [unit, setUnit] = useState<Unit>("IRT");
  const latest = RELEASES[0];
  const currencies = {
    IRT: { label: currency.toman, amount: currency.tomanValue },
    IRR: { label: currency.rial, amount: currency.rialValue },
    USD: { label: currency.dollar, amount: currency.dollarValue },
  };
  const shown = currencies[unit];

  return (
    <section id="new" aria-labelledby="new-features-title" className="mx-auto max-w-7xl scroll-mt-16 px-5 py-20 md:px-8 md:py-28">
      <div className="max-w-3xl">
        <h2 id="new-features-title" className="text-3xl font-black tracking-tight text-balance md:text-5xl">
          {copy.fresh.title}
        </h2>
        <p className="mt-3 max-w-[48ch] text-base leading-relaxed text-muted md:text-lg">{copy.fresh.body}</p>
      </div>

      <div className="mt-8 grid gap-4 md:mt-10">
        <article className="grid min-w-0 items-center gap-6 rounded-[1.75rem] border border-line bg-sunken p-5 sm:p-7 lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] lg:gap-10 lg:p-9">
          <div className="max-w-md">
            <div className="flex items-center gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand text-on-brand">
                <Receipt size={24} weight="duotone" aria-hidden />
              </span>
              <h3 className="text-xl font-black tracking-tight text-balance md:text-2xl lg:text-3xl">{receipt.title}</h3>
            </div>
            <p className="mt-3 leading-relaxed text-muted">{receipt.body}</p>
          </div>

          <div className="@container min-w-0">
            <div className="grid gap-3 @min-[26rem]:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
              <figure className="flex flex-col items-center rounded-2xl bg-brand-soft px-4 pt-4">
                <DeferredNextImage
                  src="/landing/receipt-sample.png"
                  alt={receipt.sampleAlt}
                  width={900}
                  height={1200}
                  sizes="208px"
                  wrapperClassName="block w-full max-w-52"
                  className="aspect-square h-auto w-full rounded-lg object-cover object-top shadow-sm"
                  fallback={<Receipt size={28} weight="duotone" aria-hidden />}
                />
                <figcaption className="px-2 py-2.5 text-center text-xs font-semibold text-brand-ink">{receipt.sample}</figcaption>
              </figure>
              <div className="flex flex-col justify-center rounded-2xl border border-line bg-surface p-4 sm:p-5">
                <p className="text-sm font-bold text-brand-ink">{receipt.review}</p>
                <dl className="mt-2 divide-y divide-line">
                  <div className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-3 py-3">
                    <dt className="text-sm font-semibold text-muted">{receipt.amount}</dt>
                    <dd className="text-end font-black tabular-nums">{receipt.amountValue}</dd>
                  </div>
                  <div className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-3 pt-3">
                    <dt className="text-sm font-semibold text-muted">{receipt.date}</dt>
                    <dd className="text-end text-sm font-bold tabular-nums">{receipt.dateValue}</dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>
        </article>

        <div className="grid gap-4 md:grid-cols-2">
          <article className="flex min-w-0 flex-col gap-5 rounded-[1.75rem] border border-line bg-surface p-5 sm:p-7 lg:p-8">
            <div>
              <div className="flex items-center gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-ink">
                  <CurrencyCircleDollar size={24} weight="duotone" aria-hidden />
                </span>
                <h3 id="new-currency-title" className="text-xl font-black tracking-tight text-balance md:text-2xl">{currency.title}</h3>
              </div>
              <p className="mt-3 leading-relaxed text-muted">{currency.body}</p>
            </div>

            <div className="flex flex-1 flex-col justify-center rounded-2xl bg-sunken p-3 sm:p-4">
              <dl className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-1 text-sm">
                <dt className="font-semibold text-muted">{currency.recorded}</dt>
                <dd className="font-bold tabular-nums">{currency.recordedValue}</dd>
              </dl>
              <div role="group" aria-labelledby="new-currency-title" className="mt-3 grid grid-cols-3 gap-1 rounded-full bg-bg p-1">
                {(Object.keys(currencies) as Unit[]).map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={unit === value}
                    onClick={() => setUnit(value)}
                    className="min-h-11 rounded-full px-2 text-sm font-bold text-muted transition-colors hover:bg-sunken hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ink aria-pressed:bg-brand aria-pressed:text-on-brand aria-pressed:hover:bg-brand"
                  >
                    {currencies[value].label}
                  </button>
                ))}
              </div>
              <div aria-live="polite" aria-atomic="true" className="px-1 pt-3">
                <p className="text-3xl leading-tight font-black tracking-tight tabular-nums lg:text-4xl">
                  {shown.amount} <span className="text-base font-bold text-muted">{shown.label}</span>
                </p>
                {unit === "USD" && <p className="mt-1 text-xs font-semibold text-muted">{currency.dollarHint}</p>}
              </div>
            </div>
          </article>

          <article className="flex min-w-0 flex-col gap-5 rounded-[1.75rem] border border-line bg-surface p-5 sm:p-7 lg:p-8">
            <div>
              <div className="flex items-center gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-ink">
                  <ArrowsClockwise size={24} weight="bold" aria-hidden />
                </span>
                <h3 className="text-xl font-black tracking-tight text-balance md:text-2xl">{updates.title}</h3>
              </div>
              <p className="mt-3 leading-relaxed text-muted">{updates.body}</p>
            </div>

            <div className="rounded-2xl bg-sunken p-4 sm:p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <h4 className="text-sm font-bold">{latest.title[locale]}</h4>
                <p className="text-xs font-semibold text-muted">{latest.date[locale]}</p>
              </div>
              <ul className="mt-2 list-disc space-y-1.5 ps-4 text-sm leading-relaxed text-muted marker:text-brand">
                {latest.items.slice(0, 3).map((item) => (
                  <li key={item[locale]}>{item[locale]}</li>
                ))}
              </ul>
            </div>

            <Link
              href="/app/settings"
              className="mt-auto inline-flex min-h-11 items-center gap-2 self-start rounded-full border border-line px-4 text-sm font-bold text-brand-ink transition-colors hover:border-brand hover:bg-brand-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              {updates.action}
              <ArrowUpRight size={16} weight="bold" className="rtl:-scale-x-100" aria-hidden />
            </Link>
          </article>
        </div>
      </div>
    </section>
  );
}
