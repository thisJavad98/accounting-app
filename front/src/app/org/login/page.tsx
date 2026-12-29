import type { Metadata } from "next";
import { Suspense } from "react";
import { OrgAuthView } from "@/components/org/org-auth-view";

export const metadata: Metadata = { title: "ورود کافه | دخل سازمانی" };

export default function OrgLoginPage() {
  return (
    <Suspense>
      <OrgAuthView mode="login" />
    </Suspense>
  );
}
