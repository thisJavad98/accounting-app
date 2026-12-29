import type { Metadata } from "next";
import { Suspense } from "react";
import { OrgAuthView } from "@/components/org/org-auth-view";

export const metadata: Metadata = { title: "ساخت حساب کافه | دخل سازمانی" };

export default function OrgSignupPage() {
  return (
    <Suspense>
      <OrgAuthView mode="signup" />
    </Suspense>
  );
}
