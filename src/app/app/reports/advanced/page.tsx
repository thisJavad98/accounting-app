import type { Metadata } from "next";
import { AdvancedReportsView } from "@/components/advanced-reports-view";

export const metadata: Metadata = { title: "گزارش پیشرفته | Advanced reports" };

export default function AdvancedReportsPage() {
  return <AdvancedReportsView />;
}
