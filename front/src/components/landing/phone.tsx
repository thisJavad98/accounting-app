"use client";

import { DeviceMobile } from "@phosphor-icons/react";
import type { Locale } from "@/lib/types";
import { DeferredNextImage } from "@/components/deferred-image";

export type Shot = "day" | "month" | "sms";

const WIDTH = 975;
const HEIGHT = 2110;

/** Real app screenshots (public/landing), with a dark variant swapped in by the active theme. */
export function Screenshot({
  locale,
  shot,
  priority,
  sizes = "(min-width: 768px) 340px, 70vw",
  className = "",
}: {
  locale: Locale;
  shot: Shot;
  priority?: boolean;
  sizes?: string;
  className?: string;
}) {
  const alt =
    locale === "fa"
      ? { day: "صفحه روزانه دخل", month: "گزارش ماهانه دخل", sms: "پنجره ثبت پیامک بانک" }[shot]
      : { day: "Dakhl day view", month: "Dakhl monthly report", sms: "Bank SMS entry sheet" }[shot];
  const common = { width: WIDTH, height: HEIGHT, sizes, priority };
  const fallback = <DeviceMobile size={28} weight="duotone" aria-hidden />;
  if (shot !== "day") {
    return (
      <DeferredNextImage
        {...common}
        alt={alt}
        src={`/landing/${locale}-light-${shot}.png`}
        wrapperClassName="w-full"
        className={`h-auto w-full ${className}`}
        fallback={fallback}
      />
    );
  }
  return (
    <>
      <DeferredNextImage
        {...common}
        alt={alt}
        src={`/landing/${locale}-light-day.png`}
        wrapperClassName="only-light w-full"
        className={`h-auto w-full ${className}`}
        fallback={fallback}
      />
      <DeferredNextImage
        {...common}
        alt={alt}
        src={`/landing/${locale}-dark-day.png`}
        wrapperClassName="only-dark w-full"
        className={`h-auto w-full ${className}`}
        fallback={fallback}
      />
    </>
  );
}

export function PhoneFrame({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={`relative rounded-[3rem] bg-zinc-900 p-[0.6rem] shadow-[0_40px_80px_-30px_rgb(var(--shadow)/0.45),inset_0_0_0_1px_rgb(255_255_255/0.08)] ${className}`}
    >
      <div className="relative overflow-hidden rounded-[2.5rem] bg-bg">{children}</div>
    </div>
  );
}
