import type { Metadata } from "next";
import { SmsImportView } from "@/components/sms-import-view";

export const metadata: Metadata = { title: "ورود پیامک بانکی | Import bank SMS", robots: "noindex, nofollow" };

export default function SmsImportPage() {
  return <SmsImportView />;
}
