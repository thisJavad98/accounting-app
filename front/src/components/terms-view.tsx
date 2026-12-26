"use client";

import { LogoWordmark } from "@/components/logo";
import { termsByLocale } from "@/lib/terms";
import { useLandingLocale } from "@/components/landing/use-locale";
import Link from "next/link";

export function TermsView() {
  const locale = useLandingLocale();
  const doc = termsByLocale[locale];
  const fa = locale === "fa";

  return (
    <div className="min-h-[100dvh] bg-bg text-ink">
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between gap-3 px-5 pt-[max(env(safe-area-inset-top),1.5rem)]">
        <Link href="/" className="w-fit" aria-label={fa ? "دخل" : "Dakhl"}>
          <LogoWordmark height={28} alt={fa ? "دخل" : "Dakhl"} tone="orange" />
        </Link>
        <Link href="/app/signup" className="text-sm font-semibold text-brand-ink">
          {fa ? "ساخت حساب" : "Create account"}
        </Link>
      </header>
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-5 pt-8 pb-16">
        <div className="flex flex-col gap-3">
          <h1 className="text-3xl font-black tracking-tight">{doc.title}</h1>
          <p className="text-sm text-muted">{doc.updated}</p>
          {doc.intro.map((paragraph) => (
            <p key={paragraph} className="text-sm leading-8 text-ink">{paragraph}</p>
          ))}
        </div>
        <nav aria-label={fa ? "فهرست مواد" : "Contents"} className="rounded-2xl bg-sunken p-4">
          <p className="text-sm font-bold">{fa ? "فهرست" : "Contents"}</p>
          <ol className="mt-3 flex flex-col gap-2 text-sm">
            {doc.sections.map((section) => (
              <li key={section.id}>
                <a href={`#${section.id}`} className="font-medium text-brand-ink underline-offset-4 hover:underline">
                  {section.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>
        {doc.sections.map((section) => (
          <section key={section.id} id={section.id} className="flex scroll-mt-6 flex-col gap-3">
            <h2 className="text-lg font-black tracking-tight">{section.title}</h2>
            {section.paragraphs.map((paragraph) => (
              <p key={paragraph} className="text-sm leading-8">{paragraph}</p>
            ))}
            {section.items && (
              <ul className="flex list-disc flex-col gap-2 ps-5 text-sm leading-8">
                {section.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
        <div className="flex flex-col gap-3 border-t border-line pt-6 text-sm">
          <Link href="/app/signup" className="font-semibold text-brand-ink">{fa ? "بازگشت به ساخت حساب" : "Back to create account"}</Link>
          <Link href="/app" className="font-semibold text-muted">{fa ? "بازگشت به دخل" : "Back to Dakhl"}</Link>
        </div>
      </main>
    </div>
  );
}
