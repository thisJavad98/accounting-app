"use client";

import { AnimatePresence } from "motion/react";
import { usePathname } from "next/navigation";
import { AddChooser } from "./add-chooser";
import { CalendarSheet } from "./calendar-sheet";
import { ConfirmSmsSheet } from "./confirm-sms-sheet";
import { FeatureTour } from "./feature-tour";
import { Onboarding } from "./onboarding";
import { SmsPasteSheet } from "./sms-paste-sheet";
import { SmsSheet } from "./sms-sheet";
import { useStore } from "./store";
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
      {sheet?.type === "paste" && <SmsPasteSheet key="paste" />}
      {sheet?.type === "calendar" && <CalendarSheet key="calendar" />}
      {sheet?.type === "confirm" && (
        <ConfirmSmsSheet key={`confirm-${sheet.tx.id}`} tx={sheet.tx} sms={sheet.sms} old={sheet.old} />
      )}
      {sheet?.type === "tx" && (
        <TransactionSheet
          key={`tx-${sheet.id ?? "new"}-${sheet.kind ?? ""}-${sheet.category ?? ""}-${sheet.draft ? "d" : "n"}`}
          id={sheet.id}
          sms={sheet.sms}
          defaultKind={sheet.kind}
          defaultCategory={sheet.category}
          draft={sheet.draft}
        />
      )}
    </AnimatePresence>
  );
}
