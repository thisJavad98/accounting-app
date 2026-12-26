import type { Metadata } from "next";
import { TermsView } from "@/components/terms-view";

export const metadata: Metadata = {
  title: "قوانین و مقررات | دخل",
  description: "قوانین و مقررات استفاده از دخل و دَنگی دُنگی.",
};

export default function TermsPage() {
  return <TermsView />;
}
