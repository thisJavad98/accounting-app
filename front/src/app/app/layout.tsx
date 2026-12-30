import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { AppSplash } from "@/components/app-splash";
import { BottomNav } from "@/components/bottom-nav";
import { OfflineBanner } from "@/components/offline-banner";
import { Sheets } from "@/components/sheets";
import { AuthProvider } from "@/components/auth-provider";
import { StoreProvider } from "@/components/store";
import { ToastViewport } from "@/components/toast";
import { ReleaseNotes } from "@/components/release-notes";
import { TermsGate } from "@/components/terms-gate";
import { WhatsNew } from "@/components/whats-new";
import { PushLifecycle } from "@/components/push-lifecycle";
import { GroupInviteHandoff } from "@/components/group-invite-handoff";
import { WelcomeGate } from "@/components/welcome/welcome-gate";

export const metadata: Metadata = { title: "دخل | Dakhl" };

async function RequestTimeMarker() {
  await connection();
  return null;
}

export default function AppLayout({ children }: LayoutProps<"/app">) {
  return (
    <div className="relative mx-auto flex min-h-[100dvh] w-full max-w-[440px] flex-col bg-bg md:border-x md:border-line">
      <Suspense fallback={null}>
        <RequestTimeMarker />
      </Suspense>
      <Suspense fallback={<AppSplash />}>
        <AuthProvider>
          <StoreProvider>
            <GroupInviteHandoff />
            <WelcomeGate>
              <PushLifecycle />
              <OfflineBanner />
              <main className="flex flex-1 flex-col pb-48">{children}</main>
              <BottomNav />
              <Sheets />
              <ToastViewport />
              <WhatsNew />
              <ReleaseNotes />
              <TermsGate />
            </WelcomeGate>
          </StoreProvider>
        </AuthProvider>
      </Suspense>
    </div>
  );
}
