import type { Metadata } from "next";
import { Suspense } from "react";
import { OrgGroupView } from "@/components/org/org-group-view";

export const metadata: Metadata = { title: "گروه | دخل سازمانی" };

export default function OrgGroupPage() {
  return (
    <Suspense>
      <OrgGroupView />
    </Suspense>
  );
}
