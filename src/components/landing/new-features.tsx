"use client";

import { ArrowsClockwise, CurrencyCircleDollar, Receipt } from "@phosphor-icons/react";
import { motion, useReducedMotion } from "motion/react";
import Image from "next/image";
import { useState } from "react";
import type { LandingCopy } from "@/lib/landing-copy";
import { RELEASES } from "@/lib/releases";
import type { Locale } from "@/lib/types";

const EASE = [0.16, 1, 0.3, 1] as const;
type Unit = "IRT" | "IRR" | "USD";

export function NewFeatures({ copy, locale }: { copy: LandingCopy; locale: Locale }) {
  const fresh = copy.fresh;
  const reduce = useReducedMotion();
  const [unit, setUnit] = useState<Unit>("IRT");
  const latest = RELEASES[0];
  const shown =
    unit === "IRT"
      ? { value: fresh.currency.tomanValue, label: fresh.currency.toman }
      : unit === "IRR"
        ? { value: fresh.currency.rialValue, label: fresh.currency.rial }
        : { value: fresh.currency.dollarValue, label: fresh.currency.dollar };

  return (
    <section id="new" className="mx-auto max-w-7xl px-5 py-24 md:px-8 md:py-32">
      <motion.div
        initial={reduce ? false : { opacity: 0, y: 28 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.3 }}
        transition={{ duration: 0.7, ease: EASE }}
        className="flex max-w-3xl flex-col gap-4"
      >
        <h2 className="text-3xl font-black tracking-tight text-balance md:text-5xl">{fresh.title}</h2>
        <p className="max-w-[46ch] text-base leading-relaxed text-muted md:text-lg">{fresh.body}</p>
      </motion.div>

      <div className="mt-12 grid grid-cols-1 gap-4 lg:grid-cols-[1.15fr_0.85fr]">
        <motion.article
          initial={reduce ? false : { opacity: 0, y: 36 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.75, ease: EASE }}
          className="grid overflow-hidden rounded-[2rem] bg-sunken md:grid-cols-[0.9fr_1.1fr]"
        >
          <div className="flex flex-col justify-between gap-8 p-7 md:p-9">
            <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-brand text-on-brand">
              <Receipt size={26} weight="duotone" aria-hidden />
            </span>
            <div className="flex flex-col gap-3">
              <h3 className="text-2xl font-black tracking-tight md:text-3xl">{fresh.receipt.title}</h3>
              <p className="max-w-[38ch] leading-relaxed text-muted">{fresh.receipt.body}</p>
            </div>
          </div>
          <div className="flex flex-col gap-4 p-5 md:p-6">
            <figure className="overflow-hidden rounded-[1.5rem] bg-surface shadow-[0_24px_50px_-28px_rgb(var(--shadow)/0.45)]">
              <Image
                src="/landing/receipt-sample.png"
                alt={fresh.receipt.sample}
                width={720}
                height={980}
                className="h-64 w-full object-cover object-top md:h-72"
              />
              <figcaption className="px-4 py-3 text-xs font-semibold text-muted">{fresh.receipt.sample}</figcaption>
            </figure>
            <div className="flex flex-col gap-4 rounded-[1.5rem] bg-surface p-5">
              <p className="text-sm font-bold">{fresh.receipt.review}</p>
              <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-2xl bg-sunken px-4 py-3">
                  <dt className="text-xs font-semibold text-muted">{fresh.receipt.amount}</dt>
                  <dd className="mt-1 text-xl font-black tabular-nums whitespace-nowrap">{fresh.receipt.amountValue}</dd>
                </div>
                <div className="rounded-2xl bg-sunken px-4 py-3">
                  <dt className="text-xs font-semibold text-muted">{fresh.receipt.date}</dt>
                  <dd className="mt-1 text-base font-bold whitespace-nowrap">{fresh.receipt.dateValue}</dd>
                </div>
              </dl>
              <span className="inline-flex h-12 items-center justify-center rounded-full bg-brand px-5 text-sm font-bold text-on-brand">
                {fresh.receipt.confirm}
              </span>
            </div>
          </div>
        </motion.article>

        <div className="grid grid-cols-1 gap-4">
          <motion.article
            initial={reduce ? false : { opacity: 0, y: 36 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.75, delay: 0.06, ease: EASE }}
            className="flex flex-col gap-5 rounded-[2rem] border border-line bg-surface p-7"
          >
            <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-brand-soft text-brand-ink">
              <CurrencyCircleDollar size={26} weight="duotone" aria-hidden />
            </span>
            <div className="flex flex-col gap-2">
              <h3 className="text-2xl font-black tracking-tight">{fresh.currency.title}</h3>
              <p className="leading-relaxed text-muted">{fresh.currency.body}</p>
            </div>
            <p className="text-sm font-semibold text-muted">
              {fresh.currency.recorded}: {fresh.currency.recordedValue}
            </p>
            <div className="flex flex-wrap gap-2">
              {([
                ["IRT", fresh.currency.toman],
                ["IRR", fresh.currency.rial],
                ["USD", fresh.currency.dollar],
              ] as const).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={unit === value}
                  onClick={() => setUnit(value)}
                  className={`inline-flex h-10 items-center rounded-full px-4 text-sm font-bold transition-colors ${
                    unit === value ? "bg-brand text-on-brand" : "bg-sunken text-ink"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="rounded-[1.4rem] bg-sunken px-5 py-4">
              <p className="text-3xl font-black tracking-tight tabular-nums md:text-4xl">
                {shown.value} <span className="text-base font-bold text-muted">{shown.label}</span>
              </p>
              {unit === "USD" && <p className="mt-2 text-xs font-semibold text-muted">{fresh.currency.dollarHint}</p>}
            </div>
          </motion.article>

          <motion.article
            initial={reduce ? false : { opacity: 0, y: 36 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.75, delay: 0.1, ease: EASE }}
            className="flex flex-col gap-5 rounded-[2rem] bg-ink p-7 text-bg"
          >
            <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-brand text-on-brand">
              <ArrowsClockwise size={26} weight="bold" aria-hidden />
            </span>
            <div className="flex flex-col gap-2">
              <h3 className="text-2xl font-black tracking-tight">{fresh.updates.title}</h3>
              <p className="leading-relaxed opacity-80">{fresh.updates.body}</p>
            </div>
            <ul className="flex flex-col gap-2">
              {latest.items.slice(0, 3).map((item) => (
                <li key={item[locale]} className="rounded-2xl bg-bg/10 px-4 py-3 text-sm leading-relaxed">
                  {item[locale]}
                </li>
              ))}
            </ul>
            <span className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-brand px-5 text-sm font-bold text-on-brand">
              <ArrowsClockwise size={18} weight="bold" aria-hidden />
              {fresh.updates.action}
            </span>
          </motion.article>
        </div>
      </div>

    </section>
  );
}
