import type { Metadata } from "next";
import { OrgDashboard } from "@/components/org/org-dashboard";

export const metadata: Metadata = { title: "پنل دخل‌پلاس | DakhlPlus" };

export default function OrgDashboardPage() {
  return <OrgDashboard />;
}
