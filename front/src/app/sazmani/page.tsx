import type { Metadata } from "next";
import { SazmaniLanding } from "@/components/org/sazmani-landing";

export const metadata: Metadata = {
  title: "دخل سازمانی | Dakhl for Business",
  description:
    "دخل سازمانی برای کافه‌ها و رستوران‌ها: رسید و جمع صورت‌حساب را ثبت کنید، QR بسازید و تقسیم صورت‌حساب را با مشتری‌ها ساده کنید.",
};

export default function SazmaniPage() {
  return <SazmaniLanding />;
}
