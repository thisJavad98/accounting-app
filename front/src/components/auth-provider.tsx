"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { dongFetch, type DongUser } from "@/lib/dong-api";
import { TERMS_VERSION } from "@/lib/terms";
import { pushDeviceToken } from "@/lib/push-client";

type AuthContextValue = {
  user: DongUser | null;
  ready: boolean;
  loggingOut: boolean;
  refresh: () => Promise<void>;
  login: (phone: string, password: string) => Promise<DongUser>;
  signup: (phone: string, nickname: string, password: string, acceptedTerms: boolean) => Promise<DongUser>;
  logout: () => Promise<void>;
  updateNickname: (nickname: string) => Promise<DongUser>;
  updateAvatar: (file: File) => Promise<DongUser>;
  acceptTerms: () => Promise<DongUser>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<DongUser | null>(null);
  const [ready, setReady] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const data = await dongFetch("/auth/me");
      setUser(data.user);
    } catch {
      setUser(null);
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    void dongFetch("/auth/me")
      .then((data) => {
        if (alive) setUser(data.user);
      })
      .catch(() => {
        if (alive) setUser(null);
      })
      .finally(() => {
        if (alive) setReady(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  const value = useMemo<AuthContextValue>(() => ({
    user,
    ready,
    loggingOut,
    refresh,
    async login(phone, password) {
      const data = await dongFetch("/auth/login", { method: "POST", body: JSON.stringify({ phone, password }) });
      setLoggingOut(false);
      setUser(data.user);
      return data.user;
    },
    async signup(phone, nickname, password, acceptedTerms) {
      const data = await dongFetch("/auth/signup", { method: "POST", body: JSON.stringify({ phone, nickname, password, acceptedTerms, termsVersion: TERMS_VERSION }) });
      setLoggingOut(false);
      setUser(data.user);
      return data.user;
    },
    async logout() {
      setLoggingOut(true);
      let pushDevice: string | null = null;
      try { pushDevice = pushDeviceToken(); } catch { /* Storage can be disabled. */ }
      await dongFetch("/auth/logout", { method: "POST", body: JSON.stringify({ pushDeviceToken: pushDevice }) });
      setUser(null);
    },
    async updateNickname(nickname) {
      const data = await dongFetch("/auth/me", { method: "PATCH", body: JSON.stringify({ nickname }) });
      setUser(data.user);
      return data.user;
    },
    async updateAvatar(file) {
      const body = new FormData();
      body.set("image", file);
      const data = await dongFetch("/auth/me/avatar", { method: "POST", body });
      setUser(data.user);
      return data.user;
    },
    async acceptTerms() {
      const data = await dongFetch("/auth/me/terms", {
        method: "POST",
        body: JSON.stringify({ acceptedTerms: true, termsVersion: TERMS_VERSION }),
      });
      setUser(data.user);
      return data.user;
    },
  }), [user, ready, loggingOut, refresh]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("AuthProvider missing");
  return value;
}
