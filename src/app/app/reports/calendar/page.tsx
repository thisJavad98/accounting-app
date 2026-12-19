import type { Metadata } from "next";
import { FinancialCalendar } from "@/components/financial-calendar";

export const metadata: Metadata = { title: "تقویم مالی | Financial calendar" };

export default function CalendarPage() {
  return <FinancialCalendar />;
}
