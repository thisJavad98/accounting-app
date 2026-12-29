"use client";

import { useEffect } from "react";
import { PoweredByFooter } from "@/components/powered-by-footer";
import { landingCopy } from "@/lib/landing-copy";
import { consumeSmsHandover } from "@/lib/sms-handover";
import { Bento } from "./bento";
import { Hero } from "./hero";
import { LandingNav } from "./nav";
import { InstallSection } from "./install";
import { DongShowcase } from "./dong-showcase";
import { PlusShowcase } from "./plus-showcase";
import { NewFeatures } from "./new-features";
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
        <NewFeatures copy={copy} locale={locale} />
        <DongShowcase copy={copy} />
        <PlusShowcase copy={copy} />
        <SmsStory copy={copy} />
        <SavingsShowcase copy={copy} locale={locale} />
        <PortfolioShowcase copy={copy} locale={locale} />
        <Bento copy={copy} locale={locale} />
        <BankMarquee copy={copy} />
        <Manifesto copy={copy} />
        <Steps copy={copy} locale={locale} />
        <InstallSection copy={copy} />
        <FinalCta copy={copy} locale={locale} />
      </main>
      <PoweredByFooter />
    </div>
  );
}
