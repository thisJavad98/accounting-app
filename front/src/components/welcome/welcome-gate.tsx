"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { AppSplash } from "../app-splash";
import { useAuth } from "../auth-provider";

const WelcomeDialog = dynamic(() => import("./welcome-dialog").then((mod) => mod.WelcomeDialog), {
  loading: () => <AppSplash />,
});

export function WelcomeGate({ children }: { children: ReactNode }) {
  const { ready, user, loggingOut } = useAuth();
  const pathname = usePathname();
  const [dismissed, setDismissed] = useState<string>();
  const [timedOut, setTimedOut] = useState(false);

  // Auth runs during the splash. Keep offline ledgers reachable on a stalled request.
  useEffect(() => {
    if (ready) return;
    const timer = window.setTimeout(() => setTimedOut(true), 1500);
    return () => window.clearTimeout(timer);
  }, [ready]);

  if (pathname === "/app") {
    if (!ready && !timedOut) return <AppSplash />;
    if (ready && !loggingOut && user?.welcomeMessage && user.id !== dismissed) {
      return <WelcomeDialog message={user.welcomeMessage} onDismiss={() => setDismissed(user.id)} />;
    }
  }
  return children;
}
