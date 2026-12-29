import type { Metadata } from "next";
import { Suspense } from "react";
import { OrgPlanView } from "@/components/org/org-plan-view";

export const metadata: Metadata = { title: "طرح و پرداخت | دخل سازمانی" };

export default function OrgPlanPage() {
  return (
    <Suspense>
      <OrgPlanView />
    </Suspense>
  );
}
