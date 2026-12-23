"use client";

import { ArrowUpRight, Translate } from "@phosphor-icons/react";
import { motion, useMotionValueEvent, useScroll } from "motion/react";
import { useState } from "react";
import type { LandingCopy } from "@/lib/landing-copy";
import type { Locale } from "@/lib/types";
import { MagneticLink } from "./magnetic-link";
import { setLandingLocale } from "./use-locale";
import { LogoWordmark } from "../logo";

export function LandingNav({ copy, locale }: { copy: LandingCopy; locale: Locale }) {
  const { scrollY } = useScroll();
  const [solid, setSolid] = useState(false);
  useMotionValueEvent(scrollY, "change", (value) => {
    const next = value > 24;
    if (next !== solid) setSolid(next);
  });

  return (
    <motion.header
      className={`fixed inset-x-0 top-0 z-30 transition-[background-color,border-color,backdrop-filter] duration-300 ${
        solid ? "border-b border-line bg-bg/80 backdrop-blur-xl" : "border-b border-transparent"
      }`}
    >
      <nav className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-5 md:px-8">
        <a href="#top" className="inline-flex shrink-0 items-center rounded-lg focus-visible:ring-2 focus-visible:ring-brand" aria-label={copy.brand}>
          <LogoWordmark height={28} alt="" tone="orange" />
        </a>
        <div className="flex min-w-0 items-center gap-1 sm:gap-2">
          <button
            type="button"
            onClick={() => setLandingLocale(locale === "fa" ? "en" : "fa")}
            lang={locale === "fa" ? "en" : "fa"}
            aria-label={copy.switchTo}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-2 text-sm font-semibold text-muted transition-colors hover:bg-sunken hover:text-ink sm:px-3"
          >
            <Translate size={18} aria-hidden />
            <span className="hidden min-[360px]:inline">{copy.switchTo}</span>
          </button>
          <MagneticLink
            href="/app"
            strength={0.2}
            className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-full bg-ink px-3 text-sm font-semibold text-bg sm:px-4"
          >
            {copy.openApp}
            <ArrowUpRight size={16} weight="bold" className="hidden rtl:-scale-x-100 sm:block" aria-hidden />
          </MagneticLink>
        </div>
      </nav>
    </motion.header>
  );
}
