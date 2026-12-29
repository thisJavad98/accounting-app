"use client";

import {
  ArrowLeft,
  ArrowUpRight,
  ChatCircleText,
  Check,
  CreditCard,
  DeviceMobile,
  Divide,
  Megaphone,
  Plus,
  QrCode,
  Receipt,
  TelegramLogo,
  UsersThree,
} from "@phosphor-icons/react";
import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useQrDataUrl } from "@/components/org/qr";
import { CopyButton, OrgPublicHeader, SectionTitle, useOrgT } from "@/components/org/shell";
import { ORG_PAYMENT_CARD_DIGITS, ORG_PAYMENT_CARD_DISPLAY, ORG_TELEGRAM_ID, ORG_TELEGRAM_URL } from "@/lib/org-config";

const EASE = [0.16, 1, 0.3, 1] as const;
const PLAN_KEYS = ["free", "pro", "max"] as const;

export function PlusLanding() {
  const { locale, copy } = useOrgT();
  const reduce = useReducedMotion();
  const c = copy.plus;
  const demoQr = useQrDataUrl("https://accounting-app-lemon-nine.vercel.app/plus", 360);

  const flowIcons = [QrCode, Receipt, UsersThree];
  const featureIcons = [QrCode, Receipt, Divide, ChatCircleText, Megaphone, CreditCard, DeviceMobile];

  return (
    <div className="min-h-[100dvh] overflow-x-clip bg-bg text-ink">
      <OrgPublicHeader locale={locale} copy={copy} />

      <main>
        <section className="relative overflow-hidden">
          <div
            aria-hidden
            className="pointer-events-none absolute -top-24 end-[-12%] size-[520px] rounded-full bg-brand-soft/80 blur-3xl"
          />
          <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 pb-16 pt-12 sm:px-6 md:grid-cols-[1.05fr_0.95fr] md:pb-24 md:pt-20">
            <div className="flex flex-col items-start gap-6">
              <motion.p
                initial={reduce ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, ease: EASE }}
                className="inline-flex items-center gap-2 rounded-full bg-brand-soft px-3.5 py-1.5 text-xs font-bold text-brand-ink sm:text-sm"
              >
                <span className="size-1.5 rounded-full bg-brand" aria-hidden />
                {c.hero.tag}
              </motion.p>
              <motion.h1
                initial={reduce ? false : { opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.8, delay: 0.06, ease: EASE }}
                className="text-[2.35rem] font-black leading-[1.22] tracking-tight text-balance sm:text-5xl md:text-[3.6rem] md:leading-[1.12]"
              >
                {c.hero.title}
              </motion.h1>
              <motion.p
                initial={reduce ? false : { opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.7, delay: 0.14, ease: EASE }}
                className="max-w-[48ch] text-base leading-relaxed text-muted sm:text-lg"
              >
                {c.hero.body}
              </motion.p>
              <motion.div
                initial={reduce ? false : { opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.7, delay: 0.22, ease: EASE }}
                className="flex w-full flex-wrap items-center gap-3 min-[420px]:w-auto"
              >
                <Link
                  href="/plus/signup"
                  className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-full bg-button-primary px-7 text-base font-bold text-button-primary-text shadow-[0_18px_40px_-18px_rgb(230_83_30/0.55)] transition-transform active:scale-[0.98] min-[420px]:w-auto"
                >
                  {c.hero.primary}
                  <ArrowLeft size={19} weight="bold" className="ltr:-scale-x-100" aria-hidden />
                </Link>
                <a
                  href="#pricing"
                  className="inline-flex h-14 w-full items-center justify-center rounded-full bg-button-secondary px-6 text-base font-semibold text-button-secondary-text transition-transform active:scale-[0.98] min-[420px]:w-auto"
                >
                  {c.hero.secondary}
                </a>
              </motion.div>
              <p className="flex items-center gap-2 text-sm font-medium text-muted">
                <Check size={17} weight="bold" className="text-success" aria-hidden />
                {copy.plans.free.limit}
              </p>
            </div>

            <motion.div
              initial={reduce ? false : { opacity: 0, y: 30, rotate: locale === "fa" ? -2 : 2 }}
              animate={{ opacity: 1, y: 0, rotate: 0 }}
              transition={{ type: "spring", stiffness: 70, damping: 16, delay: 0.2 }}
              className="relative mx-auto w-full max-w-[360px]"
            >
              <div className="absolute inset-x-6 -bottom-5 h-32 rounded-[32px] bg-brand/15 blur-2xl" aria-hidden />
              <div className="relative flex flex-col gap-4 rounded-[28px] border border-line bg-surface p-5 shadow-[0_32px_70px_-32px_rgb(var(--shadow)/0.45)]">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-brand-ink">{c.hero.demo.cafe}</p>
                    <p className="mt-0.5 text-xl font-black tracking-tight">{c.hero.demo.group}</p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-sunken px-3 py-1.5 text-xs font-semibold text-muted">
                    <Receipt size={15} aria-hidden />
                    {c.hero.demo.receipt}
                  </span>
                </div>
                <div className="rounded-2xl bg-sunken p-4">
                  <p className="text-xs font-medium text-muted">{c.hero.demo.totalLabel}</p>
                  <p className="mt-1 text-2xl font-black tabular-nums tracking-tight">{c.hero.demo.total}</p>
                </div>
                <div className="flex items-center gap-4 rounded-2xl border border-dashed border-line p-4">
                  <div className="grid size-24 shrink-0 place-items-center overflow-hidden rounded-xl bg-white p-1.5">
                    {demoQr.dataUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={demoQr.dataUrl} alt="" className="size-full object-contain" />
                    ) : (
                      <QrCode size={40} className="text-ink" aria-hidden />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold leading-snug">{c.hero.demo.scan}</p>
                    <p className="mt-1 text-xs leading-relaxed text-muted">{copy.panel.member.splitEqual} · {copy.panel.member.splitCustom}</p>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        <section id="how" className="border-y border-line bg-surface/60 py-16 sm:py-20">
          <div className="mx-auto flex max-w-6xl flex-col gap-10 px-4 sm:px-6">
            <SectionTitle title={c.flow.title} body={c.flow.body} />
            <div className="grid gap-4 md:grid-cols-3">
              {c.flow.steps.map((step, index) => {
                const Icon = flowIcons[index] ?? QrCode;
                return (
                  <motion.article
                    key={step.title}
                    initial={reduce ? false : { opacity: 0, y: 18 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, margin: "-60px" }}
                    transition={{ duration: 0.55, delay: index * 0.07, ease: EASE }}
                    className="flex flex-col gap-4 rounded-[24px] bg-surface p-6"
                  >
                    <div className="flex items-center justify-between">
                      <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-brand-soft text-brand-ink">
                        <Icon size={24} weight="duotone" aria-hidden />
                      </span>
                      <span className="text-3xl font-black tabular-nums text-line">{locale === "fa" ? ["۰۱", "۰۲", "۰۳"][index] : ["01", "02", "03"][index]}</span>
                    </div>
                    <h3 className="text-lg font-black tracking-tight">{step.title}</h3>
                    <p className="text-sm leading-relaxed text-muted">{step.body}</p>
                  </motion.article>
                );
              })}
            </div>
          </div>
        </section>

        <section className="py-16 sm:py-20">
          <div className="mx-auto flex max-w-6xl flex-col gap-10 px-4 sm:px-6">
            <SectionTitle title={c.features.title} />
            <div className="grid gap-4 sm:grid-cols-2">
              {c.features.items.map((item, index) => {
                const Icon = featureIcons[index] ?? UsersThree;
                return (
                  <article key={item.title} className="flex items-start gap-4 rounded-[24px] border border-line bg-surface p-5 sm:p-6">
                    <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-2xl bg-sunken text-brand-ink">
                      <Icon size={22} weight="duotone" aria-hidden />
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-base font-black tracking-tight">{item.title}</h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-muted">{item.body}</p>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        <section id="pricing" className="border-y border-line bg-surface/60 py-16 sm:py-20">
          <div className="mx-auto flex max-w-6xl flex-col gap-10 px-4 sm:px-6">
            <SectionTitle title={c.pricing.title} body={c.pricing.body} />
            <div className="grid gap-4 lg:grid-cols-3">
              {PLAN_KEYS.map((key) => {
                const plan = copy.plans[key];
                const popular = key === "pro";
                return (
                  <article
                    key={key}
                    className={`relative flex flex-col gap-5 rounded-[28px] p-6 sm:p-7 ${
                      popular
                        ? "border-2 border-brand bg-surface shadow-[0_28px_60px_-30px_rgb(230_83_30/0.45)]"
                        : "border border-line bg-surface"
                    }`}
                  >
                    {popular && (
                      <span className="absolute -top-3.5 start-6 rounded-full bg-brand px-3.5 py-1.5 text-xs font-bold text-on-brand">
                        {c.pricing.popular}
                      </span>
                    )}
                    <div className="flex flex-col gap-1.5">
                      <h3 className="text-lg font-black tracking-tight">{plan.name}</h3>
                      <p className="text-sm font-medium text-muted">{plan.limit}</p>
                    </div>
                    <div className="flex flex-wrap items-end gap-x-2 gap-y-1">
                      <span className="text-3xl font-black tabular-nums tracking-tight min-[380px]:text-4xl">{plan.price}</span>
                      <span className="pb-1 text-sm font-semibold text-muted">{c.pricing.unit} · {plan.period}</span>
                    </div>
                    <ul className="flex flex-1 flex-col gap-2.5">
                      {plan.features.map((feature) => (
                        <li key={feature} className="flex items-start gap-2.5 text-sm leading-relaxed text-ink">
                          <Check size={18} weight="bold" className="mt-0.5 shrink-0 text-success" aria-hidden />
                          <span>{feature}</span>
                        </li>
                      ))}
                    </ul>
                    <Link
                      href={key === "free" ? "/plus/signup" : "/plus/signup?plan=" + key}
                      className={`inline-flex h-13 items-center justify-center rounded-full px-6 text-base font-bold transition-transform active:scale-[0.98] ${
                        popular ? "bg-button-primary text-button-primary-text" : "bg-button-secondary text-button-secondary-text"
                      }`}
                    >
                      {plan.cta}
                    </Link>
                  </article>
                );
              })}
            </div>
            <p className="text-sm text-muted">{c.pricing.footnote}</p>
          </div>
        </section>

        <section id="payment" className="py-16 sm:py-20">
          <div className="mx-auto grid max-w-6xl gap-6 px-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="flex min-w-0 flex-col gap-5 rounded-[28px] border border-line bg-surface p-6 sm:p-8">
              <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-brand-soft text-brand-ink">
                <CreditCard size={24} weight="duotone" aria-hidden />
              </span>
              <SectionTitle title={c.payment.title} body={c.payment.body} />
              <div className="rounded-2xl bg-sunken p-4">
                <p className="text-xs font-semibold text-muted">{c.payment.cardLabel}</p>
                <p dir="ltr" className="mt-1.5 whitespace-nowrap text-center text-[clamp(1.125rem,5vw,1.75rem)] font-black tabular-nums leading-tight tracking-[0.03em] sm:tracking-[0.07em]">
                  {locale === "fa" ? ORG_PAYMENT_CARD_DISPLAY.replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]) : ORG_PAYMENT_CARD_DISPLAY}
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <CopyButton value={ORG_PAYMENT_CARD_DIGITS} label={c.payment.copyCard} copiedLabel={c.payment.copiedCard} />
                <a
                  href={ORG_TELEGRAM_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-button-secondary px-5 text-sm font-bold text-button-secondary-text transition-transform active:scale-[0.98]"
                >
                  <TelegramLogo size={18} weight="fill" aria-hidden />
                  {c.payment.telegramAction}
                </a>
              </div>
              <p className="text-sm leading-relaxed text-muted">{c.payment.telegramHelp}</p>
            </div>
            <div className="flex min-w-0 flex-col gap-5 rounded-[28px] bg-ink p-6 text-bg sm:p-8">
              <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-bg/10 text-bg">
                <TelegramLogo size={24} weight="duotone" aria-hidden />
              </span>
              <div className="flex flex-col gap-2">
                <p className="text-sm font-bold text-bg/70">{c.payment.telegramLabel}</p>
                <p dir="ltr" className="text-2xl font-black tracking-tight">@{ORG_TELEGRAM_ID}</p>
              </div>
              <ol className="flex flex-col gap-4">
                {c.payment.steps.map((step, index) => (
                  <li key={step} className="flex items-start gap-3 text-sm leading-relaxed text-bg/90">
                    <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-black text-on-brand">
                      {locale === "fa" ? "۰۱۲۳"[index] : index + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        <section className="border-y border-line bg-surface/60 py-16 sm:py-20">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 sm:px-6 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
            <SectionTitle title={c.faq.title} />
            <div className="flex flex-col gap-3">
              {c.faq.items.map((item) => (
                <details key={item.q} className="group rounded-2xl border border-line bg-surface px-5 py-4 open:bg-surface">
                  <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 text-sm font-bold sm:text-base">
                    {item.q}
                    <Plus size={18} className="shrink-0 text-muted transition-transform group-open:rotate-45" aria-hidden />
                  </summary>
                  <p className="mt-3 text-sm leading-relaxed text-muted">{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="py-16 sm:py-20">
          <div className="mx-auto px-4 sm:px-6">
            <div className="relative mx-auto flex max-w-5xl flex-col items-start gap-6 overflow-hidden rounded-[32px] bg-brand-soft p-7 sm:p-10 md:flex-row md:items-center md:justify-between">
              <div aria-hidden className="pointer-events-none absolute -end-16 -top-20 size-64 rounded-full bg-brand/15" />
              <div className="relative flex max-w-xl flex-col gap-2">
                <h2 className="text-2xl font-black leading-tight tracking-tight text-balance sm:text-3xl">{c.finalCta.title}</h2>
                <p className="text-sm leading-relaxed text-muted sm:text-base">{c.finalCta.body}</p>
              </div>
              <div className="relative flex flex-wrap gap-3">
                <Link
                  href="/plus/signup"
                  className="inline-flex h-13 items-center gap-2 rounded-full bg-button-primary px-6 text-sm font-bold text-button-primary-text transition-transform active:scale-[0.98]"
                >
                  {c.finalCta.primary}
                  <ArrowUpRight size={18} weight="bold" className="rtl:-scale-x-100" aria-hidden />
                </Link>
                <Link
                  href="/plus/login"
                  className="inline-flex h-13 items-center rounded-full bg-surface px-6 text-sm font-bold text-ink transition-transform active:scale-[0.98]"
                >
                  {c.finalCta.secondary}
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line py-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 text-sm text-muted sm:px-6">
          <div className="flex items-center gap-2">
            <span className="font-bold text-ink">{copy.brand}</span>
            <span aria-hidden>·</span>
            <Link href="/terms" className="inline-flex h-10 items-center hover:text-ink">{c.footer.terms}</Link>
          </div>
          <div className="flex items-center gap-4">
            <Link href="/plus" className="inline-flex h-10 items-center font-semibold text-brand-ink hover:underline">{copy.brand}</Link>
            <Link href="/" className="inline-flex h-10 items-center hover:text-ink">{c.footer.personalApp}</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
