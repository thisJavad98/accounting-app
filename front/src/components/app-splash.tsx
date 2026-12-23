"use client";

import { useLayoutEffect, useRef } from "react";

const SPLASH_MS = 1000;
const WORDMARK_HEIGHT = 76;
const WORDMARK_WIDTH = Math.round(WORDMARK_HEIGHT * (880 / 460));

let splashStartedAt: number | null = null;

export function markSplashStart() {
  if (splashStartedAt == null) splashStartedAt = performance.now();
  return splashStartedAt;
}

export function splashRemainingMs(duration = SPLASH_MS) {
  return Math.max(0, duration - (performance.now() - markSplashStart()));
}

function SplashWordmark() {
  return (
    <svg
      className="app-splash-mark"
      width={WORDMARK_WIDTH}
      height={WORDMARK_HEIGHT}
      viewBox="56 206 880 460"
      aria-hidden
      focusable="false"
    >
      <g className="app-splash-lam">
        <path
          fillRule="evenodd"
          d="M267 241Q267 237 270 233L276 226Q279 222 282 227L289 236Q293 241 297 236L304 226Q307 222 310 227L317 236Q321 241 325 236L332 226Q335 222 338 227L345 236Q349 241 353 236L360 226Q363 222 366 227L377 238Q381 244 381 249V459C381 487 393 501 422 501H540C566 501 584 490 584 469C584 449 559 437 531 437C491 437 454 442 419 449Q404 452 407 439L425 395C438 367 460 352 489 352H554C623 352 681 402 681 470C681 542 628 596 554 596H415C381 596 354 585 335 565C302 610 252 643 195 643C124 643 76 584 76 512C76 443 127 394 194 394H207Q220 394 213 408L188 480C170 531 193 562 223 562C251 562 267 536 267 508Z M300 299H349A11 11 0 0 1 349 321H300A11 11 0 0 1 300 299Z M300 344H349A11 11 0 0 1 349 366H300A11 11 0 0 1 300 344Z"
        />
        <path className="app-splash-slot" d="M300 299H349A11 11 0 0 1 349 321H300A11 11 0 0 1 300 299Z" />
        <path className="app-splash-slot" d="M300 344H349A11 11 0 0 1 349 366H300A11 11 0 0 1 300 344Z" />
      </g>
      <circle className="app-splash-dot" cx="516" cy="296" r="42" />
      <path
        className="app-splash-dal"
        d="M735 355H781C856 355 914 410 914 475C914 544 857 597 786 597H768L719 646Q715 651 710 647Q708 645 708 639V597H666Q651 597 659 582L690 516Q695 503 709 503H786C810 503 825 489 825 470C825 451 807 437 782 437H704Q689 437 696 424L727 365Q730 355 735 355Z"
      />
    </svg>
  );
}

export function AppSplash() {
  const root = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const elapsed = Math.min(SPLASH_MS, performance.now() - markSplashStart());
    root.current?.style.setProperty("--splash-shift", `${-elapsed}ms`);
  }, []);

  return (
    <div
      ref={root}
      role="status"
      aria-live="polite"
      aria-label="دخل"
      className="app-splash flex min-h-[100dvh] flex-1 flex-col items-center justify-center gap-4 bg-bg px-6"
    >
      <SplashWordmark />
      <span className="app-splash-rule" aria-hidden />
      <p className="app-splash-tag text-sm text-muted">پولتو بشناس، بهتر خرج کن.</p>
    </div>
  );
}
