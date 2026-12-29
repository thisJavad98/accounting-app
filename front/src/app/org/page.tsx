import type { Metadata } from "next";
import { OrgDashboard } from "@/components/org/org-dashboard";

export const metadata: Metadata = { title: "پنل سازمانی | دخل" };

export default function OrgDashboardPage() {
  return <OrgDashboard />;
}
