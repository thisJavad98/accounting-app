"use client";

import { AnimatePresence } from "motion/react";
import { usePathname } from "next/navigation";
import { AddChooser } from "./add-chooser";
import { BalanceSheet } from "./balance-sheet";
import { CalendarSheet } from "./calendar-sheet";
import { ConfirmReceiptSheet } from "./confirm-receipt-sheet";
import { ConfirmSmsSheet } from "./confirm-sms-sheet";
import { ReceiptSheet } from "./receipt-sheet";
import { FeatureTour } from "./feature-tour";
import { Onboarding } from "./onboarding";
import { SmsPasteSheet } from "./sms-paste-sheet";
import { SmsSheet } from "./sms-sheet";
import { GroupInviteSheet } from "./group-invite-sheet";
import { useStore } from "./store";
import { VoiceSheet } from "./voice-sheet";
import { TransactionSheet } from "./transaction-sheet";

export function Sheets() {
  const { sheet } = useStore();
  const pathname = usePathname();
  if (sheet?.type === "onboarding") return <Onboarding />;
  if (sheet?.type === "feature-tour" && pathname === "/app") return <FeatureTour />;

  return (
    <AnimatePresence>
      {sheet?.type === "add" && <AddChooser key="add" />}
      {sheet?.type === "sms" && <SmsSheet key="sms" text={sheet.text} />}
      {sheet?.type === "voice" && <VoiceSheet key="voice" />}
      {sheet?.type === "receipt" && <ReceiptSheet key="receipt" />}
      {sheet?.type === "confirm-receipt" && (
        <ConfirmReceiptSheet key={`confirm-receipt-${sheet.tx.id}`} tx={sheet.tx} review={sheet.review} old={sheet.old} />
      )}
      {sheet?.type === "paste" && <SmsPasteSheet key="paste" />}
      {sheet?.type === "group-invite" && <GroupInviteSheet key="group-invite" initial={sheet.text} initialScan={sheet.scan} />}
      {sheet?.type === "calendar" && <CalendarSheet key="calendar" />}
      {sheet?.type === "confirm" && (
        <ConfirmSmsSheet key={`confirm-${sheet.tx.id}`} tx={sheet.tx} review={sheet.review} old={sheet.old} />
      )}
      {sheet?.type === "tx" && (
        <TransactionSheet
          key={`tx-${sheet.id ?? "new"}-${sheet.kind ?? ""}-${sheet.category ?? ""}-${sheet.draft ? "d" : "n"}`}
          id={sheet.id}
          defaultKind={sheet.kind}
          defaultCategory={sheet.category}
          draft={sheet.draft}
        />
      )}
      {sheet?.type === "balance" && <BalanceSheet key={`balance-${sheet.id ?? "new"}`} id={sheet.id} />}
    </AnimatePresence>
  );
}
