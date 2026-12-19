import type { Metadata } from "next";
import { Suspense } from "react";
import { AppSkeleton } from "@/components/app-skeleton";
import { BottomNav } from "@/components/bottom-nav";
import { BudgetAlerts } from "@/components/budget-alerts";
import { OfflineBanner } from "@/components/offline-banner";
import { Sheets } from "@/components/sheets";
import { StoreProvider } from "@/components/store";
import { ToastViewport } from "@/components/toast";
import { WhatsNew } from "@/components/whats-new";

export const metadata: Metadata = { title: "دخل | Dakhl" };

export default function AppLayout({ children }: LayoutProps<"/app">) {
  return (
    <div className="relative mx-auto flex min-h-[100dvh] w-full max-w-[440px] flex-col bg-bg md:max-w-none md:ps-60">
      <Suspense fallback={<AppSkeleton />}>
        <StoreProvider>
          <OfflineBanner />
          <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col pb-36 md:pb-10">{children}</main>
          <BudgetAlerts />
          <BottomNav />
          <Sheets />
          <ToastViewport />
          <WhatsNew />
        </StoreProvider>
      </Suspense>
    </div>
  );
}
