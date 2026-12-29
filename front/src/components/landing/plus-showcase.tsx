"use client";

import {
  ArrowUpRight,
  ChatCircleText,
  Check,
  CreditCard,
  Megaphone,
  Storefront,
  Tag,
} from "@phosphor-icons/react";
import { motion, useReducedMotion } from "motion/react";
import type { LandingCopy } from "@/lib/landing-copy";
import { MagneticLink } from "./magnetic-link";

export function PlusShowcase({ copy }: { copy: LandingCopy }) {
  const p = copy.plus;
  const reduce = useReducedMotion();

  return (
    <section id="plus" aria-labelledby="plus-title" className="mx-auto max-w-7xl scroll-mt-16 px-5 py-20 md:px-8 md:py-28">
      <div className="relative overflow-hidden rounded-[2rem] border border-brand/20 bg-brand-soft/35 px-4 py-8 sm:px-8 sm:py-10 lg:px-12 lg:py-14">
        <div
          aria-hidden
          className="pointer-events-none absolute -end-20 -top-24 size-72 rounded-full bg-brand-soft blur-3xl"
        />
        <div className="relative grid grid-cols-1 items-center gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16">
          <motion.div
            initial={reduce ? false : { opacity: 0, y: 32 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
            className="flex min-w-0 flex-col items-start gap-5"
          >
            <span className="inline-flex max-w-full items-center gap-2 rounded-full bg-surface px-4 py-1.5 text-xs font-bold text-brand-ink shadow-sm">
              <Storefront size={16} weight="fill" className="shrink-0" aria-hidden />
              <span className="break-words">{p.eyebrow}</span>
            </span>
            <h2 id="plus-title" className="text-3xl leading-[1.2] font-black tracking-tight text-balance md:text-5xl">
              {p.title}
            </h2>
            <p className="max-w-[52ch] text-base leading-relaxed text-muted md:text-lg">{p.body}</p>
            <ul className="flex w-full flex-col gap-3">
              {p.features.map((feature) => (
                <li key={feature} className="flex items-start gap-3 rounded-2xl bg-surface/85 px-4 py-3 text-sm font-semibold leading-relaxed text-ink sm:text-[15px]">
                  <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-brand text-on-brand">
                    <Check size={14} weight="bold" aria-hidden />
                  </span>
                  <span className="min-w-0 break-words">{feature}</span>
                </li>
              ))}
            </ul>
            <MagneticLink
              href="/plus"
              className="inline-flex h-13 items-center gap-2 rounded-full bg-brand px-6 text-sm font-bold text-on-brand shadow-[0_14px_30px_-14px_rgb(230_83_30/0.4)]"
            >
              {p.cta}
              <ArrowUpRight size={18} weight="bold" className="rtl:-scale-x-100" aria-hidden />
            </MagneticLink>
          </motion.div>

          <motion.div
            initial={reduce ? false : { opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.85, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
            className="min-w-0 overflow-hidden rounded-[2rem] border border-line bg-sunken p-4 shadow-[0_32px_70px_-35px_rgb(var(--shadow)/0.4)] sm:p-5"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-bold text-faint">{p.sample}</p>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand px-2.5 py-1 text-[11px] font-black text-on-brand">
                <Storefront size={13} weight="fill" aria-hidden />
                {p.badge}
              </span>
            </div>

            <div className="flex min-w-0 flex-col gap-3 rounded-[1.5rem] border border-line bg-surface p-4">
              <div className="flex min-w-0 items-center gap-3">
                <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand-ink">
                  <Storefront size={24} weight="duotone" aria-hidden />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-lg font-black tracking-tight">{p.cafe}</p>
                  <p className="truncate text-sm text-muted">{p.group}</p>
                </div>
              </div>

              <div className="rounded-2xl border border-brand/25 bg-brand-soft/45 p-3.5">
                <div className="flex items-center gap-2.5">
                  <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-brand text-on-brand">
                    <Megaphone size={16} weight="duotone" aria-hidden />
                  </span>
                  <p className="text-xs font-black text-brand-ink">{p.adminLabel}</p>
                </div>
                <p className="mt-2.5 break-words text-sm leading-relaxed text-ink">{p.adminBody}</p>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-brand/40 bg-surface px-3 py-2">
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold text-muted">{p.discountLabel}</p>
                    <p dir="ltr" className="break-all text-base font-black tracking-wide text-ink">{p.discount}</p>
                  </div>
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-ink">
                    <Tag size={15} weight="duotone" aria-hidden />
                  </span>
                </div>
              </div>

              <div className="rounded-2xl bg-sunken px-3.5 py-3">
                <p className="flex items-center gap-2 text-xs font-bold text-muted">
                  <ChatCircleText size={16} weight="duotone" className="shrink-0 text-brand-ink" aria-hidden />
                  {p.chatLabel}
                </p>
                <div className="mt-2.5 flex flex-col gap-2">
                  <p className="max-w-[90%] self-start break-words rounded-2xl rounded-es-md bg-surface px-3 py-2 text-xs leading-relaxed text-ink sm:text-sm">
                    {p.chatOne}
                  </p>
                  <p className="max-w-[90%] self-end break-words rounded-2xl rounded-ee-md bg-brand-soft px-3 py-2 text-xs leading-relaxed text-ink sm:text-sm">
                    {p.chatTwo}
                  </p>
                </div>
              </div>

              <div className="flex min-w-0 items-center gap-2.5 rounded-2xl bg-sunken px-3.5 py-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-surface text-brand-ink">
                  <CreditCard size={18} weight="duotone" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-semibold text-muted">{p.cardLabel}</p>
                  <p dir="ltr" className="whitespace-nowrap text-[10px] font-black tabular-nums tracking-wide text-ink min-[360px]:text-[11px] sm:text-sm">
                    {p.cardNumber}
                  </p>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
