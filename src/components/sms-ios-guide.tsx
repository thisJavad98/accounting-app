"use client";

import { AppleLogo, CaretLeft, CaretRight, Check, ClipboardText, DownloadSimple, Flask, Lightning } from "@phosphor-icons/react";
import { useState } from "react";
import { formatDateTime } from "@/lib/dates";
import { formatNumber, localizeDigits } from "@/lib/format";
import { CONNECTION_SAMPLE, newerShortcut, officialShortcut, readShortcutStatus, SHORTCUT_VERSION,
  shortcutOpensHomeScreen, SMS_IMPORT_PATH, subscribeShortcutStatus, testSmsConnection, writeShortcutStatus } from "@/lib/sms/connection";
import { useEffect } from "react";
import { AppLink } from "./app-link";
import { useStore } from "./store";
import { ghostButton, primaryButton, secondaryButton } from "./ui";

function useShortcutStatus() {
  const [status, setStatus] = useState(readShortcutStatus);
  useEffect(() => subscribeShortcutStatus(() => setStatus(readShortcutStatus())), []);
  return status;
}

export function ShortcutSettingsStatus() {
  const status = useShortcutStatus();
  const { t, settings } = useStore();
  const guide = t.smsGuide;
  const last = status.lastImport ? formatDateTime(status.lastImport, settings.locale) : guide.unset;
  const { link, version } = officialShortcut;

  return (
    <div className="grid gap-3">
      <dl className="grid gap-2 text-xs">
        {[
          [guide.blueprintVersion, localizeDigits(SHORTCUT_VERSION, settings.locale)],
          [guide.savedVersion, status.version ? localizeDigits(status.version, settings.locale) : guide.unset],
          [guide.latestVersion, version ? localizeDigits(version, settings.locale) : guide.unset],
          [guide.testStatus, status.test ? guide.results[status.test] : guide.unset],
          [guide.lastImport, last],
        ].map(([label, value]) => (
          <div key={label} className="grid grid-cols-2 gap-3">
            <dt className="text-muted">{label}</dt>
            <dd className="font-semibold"><bdi>{value}</bdi></dd>
          </div>
        ))}
      </dl>
      {link && version && status.version && newerShortcut(version, status.version) && (
        <a href={link} rel="noreferrer" className={secondaryButton}>{guide.update}</a>
      )}
      {!link && <p className="text-xs text-muted">{guide.pending}</p>}
      <p className="text-xs text-muted">{guide.evidence}</p>
    </div>
  );
}

export function SmsIosGuide() {
  const { t, settings, notify } = useStore();
  const g = t.smsGuide;
  const status = useShortcutStatus();
  const [stage, setStage] = useState(0);
  const { link, version } = officialShortcut;
  const icons = [DownloadSimple, Lightning, Flask];
  const StageIcon = icons[stage];

  async function copySample() {
    try {
      await navigator.clipboard.writeText(CONNECTION_SAMPLE);
      window.location.assign(SMS_IMPORT_PATH);
    } catch {
      notify(t.sms.clipboardDenied, "error");
    }
  }

  return (
    <div className="flex flex-col gap-6 px-5 pt-[max(env(safe-area-inset-top),1.5rem)]">
      <AppLink href="/app/settings" className="inline-flex h-10 w-fit items-center gap-1 rounded-full bg-sunken ps-2.5 pe-4 text-sm font-medium">
        <CaretLeft size={16} weight="bold" className="rtl:rotate-180" aria-hidden />
        {g.back}
      </AppLink>
      <header className="grid gap-2">
        <AppleLogo size={24} className="text-brand-ink" weight="fill" aria-hidden />
        <h1 className="text-2xl font-black tracking-tight">{g.title}</h1>
        <p className="text-sm leading-relaxed text-muted">{g.intro}</p>
      </header>
      <nav aria-label={g.wizard} className="grid grid-cols-3 gap-1 rounded-2xl bg-sunken p-1">
        {g.stages.map((label, index) => (
          <button key={label} type="button" aria-current={stage === index ? "step" : undefined}
            onClick={() => setStage(index)}
            className={`min-h-12 rounded-xl px-1 text-xs font-semibold ${stage === index ? "bg-surface text-brand-ink shadow-sm" : "text-muted"}`}>
            {formatNumber(index + 1, settings.locale)}. {label}
          </button>
        ))}
      </nav>
      <section className="grid gap-4 rounded-2xl bg-sunken p-4 text-sm leading-relaxed">
        <h2 className="flex items-center gap-2 font-bold">
          <StageIcon size={20} className="text-brand-ink" weight="duotone" aria-hidden />
          {g.stages[stage]}
        </h2>
        {stage === 0 && <>
          <p className="text-muted">{g.requirements}</p>
          <p>{link ? (shortcutOpensHomeScreen(version) ? g.install : g.installPublishedSafari) : g.pending}</p>
          {link ? (
            <a href={link} rel="noreferrer" className={primaryButton}><DownloadSimple size={20} aria-hidden />{g.get}</a>
          ) : (
            <button type="button" disabled className={primaryButton}><DownloadSimple size={20} aria-hidden />{g.get}</button>
          )}
          {version && (status.version === version
            ? <p className="flex items-center gap-2 text-muted"><Check size={18} aria-hidden />{g.savedVersion} <bdi>{localizeDigits(version, settings.locale)}</bdi></p>
            : <button type="button" className={secondaryButton} onClick={() => writeShortcutStatus({ version })}>{g.selfReported}</button>)}
        </>}
        {stage === 1 && <>
          <ol dir="ltr" className="flex flex-wrap items-center gap-1.5 rounded-xl bg-surface p-3 text-xs font-semibold">
            {g.automationPath.map((label, index) => (
              <li key={label} className="flex items-center gap-1.5">
                {index > 0 && <CaretRight size={12} aria-hidden />}
                {label}
              </li>
            ))}
          </ol>
          <ol className="grid gap-2">
            {g.automation.map((step, index) => (
              <li key={step} className="flex gap-2">
                <span className="shrink-0 font-semibold tabular-nums">{formatNumber(index + 1, settings.locale)}.</span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
          <details className="rounded-xl bg-surface p-3" open>
            <summary className="cursor-pointer font-semibold">{g.versions}</summary>
            <p className="pt-2 text-muted">{g.versionDetails}</p>
          </details>
          <a className="w-fit font-semibold text-brand-ink underline underline-offset-2" href="https://support.apple.com/guide/shortcuts/communication-triggers-apdd711f9dff/ios" rel="noreferrer">{g.apple}</a>
        </>}
        {stage === 2 && <>
          <p>{g.testBody}</p>
          <p className="text-muted">{g.testHandoff}</p>
          <pre className="whitespace-pre-wrap rounded-xl bg-surface p-3 text-start font-sans text-xs" dir="rtl">{localizeDigits(CONNECTION_SAMPLE, settings.locale)}</pre>
          {status.test && <p role="status" className="rounded-xl bg-brand-soft p-3 font-semibold text-brand-ink">{g.results[status.test]}</p>}
          <button type="button" className={primaryButton} onClick={() => writeShortcutStatus({ test: testSmsConnection(CONNECTION_SAMPLE) })}>{g.testRun}</button>
          <button type="button" className={secondaryButton} onClick={copySample}><ClipboardText size={18} aria-hidden />{g.testClipboard}</button>
          <p className="text-xs text-muted">{g.evidence}</p>
        </>}
        <div className="grid grid-cols-2 gap-2">
          {stage > 0 && <button type="button" className={ghostButton} onClick={() => setStage(stage - 1)}>{g.prev}</button>}
          {stage < 2 && <button type="button" className={ghostButton + " col-start-2 text-brand-ink"} onClick={() => setStage(stage + 1)}>{g.next}</button>}
        </div>
      </section>
      <section className="grid gap-2">
        <h2 className="text-sm font-bold">{g.troubleTitle}</h2>
        {g.trouble.map(([title, body]) => (
          <details key={title} className="rounded-2xl bg-sunken px-4 py-3 text-sm">
            <summary className="cursor-pointer font-semibold">{title}</summary>
            <p className="pt-2 leading-relaxed text-muted">{body}</p>
          </details>
        ))}
      </section>
    </div>
  );
}
