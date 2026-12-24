"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { groupInvitePath, pendingGroupInvite } from "@/lib/group-invite";
import { isStandaloneApp } from "@/lib/standalone";

export function GroupInviteHandoff() {
  const pathname = usePathname();
  const router = useRouter();
  useEffect(() => {
    const resume = () => {
      if (document.visibilityState === "hidden" || pathname !== "/app" || location.hash || !isStandaloneApp()) return;
      const invite = pendingGroupInvite();
      if (invite) router.replace(groupInvitePath(invite.token, invite.join));
    };
    resume();
    window.addEventListener("pageshow", resume);
    document.addEventListener("visibilitychange", resume);
    return () => { window.removeEventListener("pageshow", resume); document.removeEventListener("visibilitychange", resume); };
  }, [pathname, router]);
  return null;
}
