import type { Metadata } from "next";
import { Suspense } from "react";
import { OrgJoinView } from "@/components/org/org-join-view";

export const metadata: Metadata = { title: "پیوستن به گروه | دخل سازمانی" };

export default function OrgJoinPage() {
  return (
    <Suspense>
      <OrgJoinView />
    </Suspense>
  );
}
