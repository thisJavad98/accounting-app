"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { isDongiPath, needsTermsAcceptance } from "@/lib/terms";
import { useAuth } from "./auth-provider";

export function DongGate({ children }: { children: ReactNode }) {
  const { user, ready, loggingOut } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();

  useEffect(() => {
    if (!ready || user || (loggingOut && pathname === "/app/profile")) return;
    const next = `${pathname}${search.size ? `?${search.toString()}` : ""}`;
    router.replace(`/app/login?next=${encodeURIComponent(next)}`);
  }, [ready, user, loggingOut, pathname, search, router]);

  if (!ready || !user || (isDongiPath(pathname) && needsTermsAcceptance(user))) {
    return (
      <div className="flex flex-col gap-3 px-5 pt-[max(env(safe-area-inset-top),1.5rem)]">
        <div className="h-8 w-40 animate-pulse rounded-2xl bg-sunken motion-reduce:animate-none" />
        <div className="h-16 animate-pulse rounded-2xl bg-sunken motion-reduce:animate-none" />
        <div className="h-16 animate-pulse rounded-2xl bg-sunken motion-reduce:animate-none" />
      </div>
    );
  }
  return children;
}
