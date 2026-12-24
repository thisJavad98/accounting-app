"use client";

import { ArrowUpRight, ChatText, Receipt, UsersThree } from "@phosphor-icons/react";
import { motion, useReducedMotion } from "motion/react";
import type { LandingCopy } from "@/lib/landing-copy";
import { MagneticLink } from "./magnetic-link";

export function DongShowcase({ copy }: { copy: LandingCopy }) {
  const d = copy.dong;
  const reduce = useReducedMotion();

  return (
    <section id="dong" aria-labelledby="dong-title" className="mx-auto max-w-7xl scroll-mt-16 px-5 py-20 md:px-8 md:py-28">
      <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16">
        <motion.div
          initial={reduce ? false : { opacity: 0, y: 32 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-col items-start gap-5"
        >
          <span className="inline-flex items-center gap-2 rounded-full bg-brand-soft px-4 py-1.5 text-xs font-bold text-brand-ink">
            <UsersThree size={16} weight="fill" aria-hidden />
            {d.eyebrow}
          </span>
          <h2 id="dong-title" className="text-3xl leading-[1.2] font-black tracking-tight text-balance md:text-5xl">
            {d.title}
          </h2>
          <p className="max-w-[48ch] text-base leading-relaxed text-muted md:text-lg">{d.body}</p>
          <MagneticLink
            href="/app/dong"
            className="inline-flex h-13 items-center gap-2 rounded-full bg-brand px-6 text-sm font-bold text-on-brand shadow-[0_14px_30px_-14px_rgb(230_83_30/0.4)]"
          >
            {d.cta}
            <ArrowUpRight size={18} weight="bold" className="rtl:-scale-x-100" aria-hidden />
          </MagneticLink>
        </motion.div>

        <motion.div
          initial={reduce ? false : { opacity: 0, y: 40 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.85, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
          className="overflow-hidden rounded-[2rem] border border-line bg-sunken p-4 shadow-[0_32px_70px_-35px_rgb(var(--shadow)/0.4)] sm:p-5"
        >
          <div className="mb-3 flex items-center justify-between gap-3">
            <p className="text-[11px] font-bold text-faint">{d.sample}</p>
            <span className="rounded-full bg-danger px-2 py-0.5 text-[11px] font-black text-white">{d.unread}</span>
          </div>
          <div className="rounded-[1.5rem] border border-line bg-surface p-4">
            <div className="flex items-center gap-3">
              <span className="grid size-12 place-items-center rounded-2xl bg-brand-soft text-brand-ink">
                <UsersThree size={24} weight="duotone" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="truncate text-lg font-black tracking-tight">{d.group}</p>
                <p className="text-sm text-muted">{d.members}</p>
              </div>
            </div>

            <div className="mt-4 rounded-2xl bg-sunken px-3.5 py-3">
              <div className="flex items-center justify-between gap-3">
                <p className="flex items-center gap-2 text-sm font-bold">
                  <Receipt size={16} weight="duotone" className="text-brand-ink" aria-hidden />
                  {d.expense}
                </p>
                <p className="text-sm font-black tabular-nums">
                  {d.amount} <span className="text-xs font-bold text-muted">{d.unit}</span>
                </p>
              </div>
              <p className="mt-2 text-xs font-semibold text-danger">{d.unpaid}</p>
              <p className="mt-1 text-xs font-semibold text-success">{d.paid}</p>
            </div>

            <div className="mt-3 flex items-start gap-2 rounded-2xl bg-brand-soft px-3.5 py-3 text-brand-ink">
              <ChatText size={18} weight="duotone" className="mt-0.5 shrink-0" aria-hidden />
              <p className="text-sm leading-relaxed">{d.chat}</p>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
