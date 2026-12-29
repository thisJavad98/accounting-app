import type { Metadata } from "next";
import { Suspense } from "react";
import { OrgMemberView } from "@/components/org/org-member-view";

export const metadata: Metadata = { title: "گروه | دخل سازمانی" };

export default function OrgMemberPage() {
  return (
    <Suspense>
      <OrgMemberView />
    </Suspense>
  );
}
