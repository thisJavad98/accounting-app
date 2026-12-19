import type { Metadata } from "next";
import { GoalsView } from "@/components/goals-view";

export const metadata: Metadata = { title: "هدف پس‌انداز | Saving goal" };

export default function GoalsPage() {
  return <GoalsView />;
}
