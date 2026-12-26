"use client";

import { Suspense } from "react";
import { AuthProvider } from "@/components/auth-provider";
import { DongRoomView } from "@/components/dong-room-view";
import { StoreProvider } from "@/components/store";
import { ToastViewport } from "@/components/toast";

export default function AdminRoomPage() {
  return (
    <StoreProvider>
      <AuthProvider>
        <div className="min-h-[100dvh] bg-bg">
          <div className="relative mx-auto flex min-h-[100dvh] w-full max-w-[440px] flex-col bg-bg md:border-x md:border-line">
            <Suspense>
              <DongRoomView mode="admin" />
            </Suspense>
          </div>
        </div>
        <ToastViewport />
      </AuthProvider>
    </StoreProvider>
  );
}
