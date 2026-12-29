import type { Metadata } from "next";
import { PlusLanding } from "@/components/org/plus-landing";

export const metadata: Metadata = {
  title: "دخل‌پلاس | DakhlPlus",
  description:
    "دخل‌پلاس برای کافه‌ها و رستوران‌ها: رسید و جمع صورت‌حساب را ثبت کنید، QR بسازید، تقسیم صورت‌حساب را با مشتری‌ها ساده کنید و با پیام و کد تخفیف دوباره آن‌ها را به کافه دعوت کنید.",
};

export default function PlusPage() {
  return <PlusLanding />;
}
