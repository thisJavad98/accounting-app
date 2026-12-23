"use client";

import { CaretLeft, Image as ImageIcon, SignOut } from "@phosphor-icons/react";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { formatPhoneDisplay } from "@/lib/dong-money";
import { DongApiError } from "@/lib/dong-api";
import { AppLink } from "./app-link";
import { DongGate } from "./dong-gate";
import { useAuth } from "./auth-provider";
import { UserAvatar } from "./user-avatar";
import { useStore } from "./store";
import { dangerButton, inputClass, primaryButton, secondaryButton } from "./ui";

const MAX_BYTES = 4 * 1024 * 1024;
const TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export function ProfileView() {
  return (
    <DongGate>
      <ProfileBody />
    </DongGate>
  );
}

function ProfileBody() {
  const { t, settings, notify } = useStore();
  const { user, updateNickname, updateAvatar, logout } = useAuth();
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [nickname, setNickname] = useState(user?.nickname ?? "");
  const [error, setError] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [busy, setBusy] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarKey, setAvatarKey] = useState(0);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const copy = t.auth;
  const trimmed = nickname.trim().replace(/\s+/g, " ");
  const valid = trimmed.length >= 2 && trimmed.length <= 32;
  const changed = trimmed !== (user?.nickname ?? "");

  async function save() {
    if (!valid) {
      setFieldError(copy.nicknameError);
      return;
    }
    setBusy(true);
    setError("");
    setFieldError("");
    try {
      await updateNickname(trimmed);
      notify(copy.profileSaved);
    } catch (err) {
      if (err instanceof DongApiError && err.status === 401) {
        router.replace("/app/login?next=/app/profile");
        return;
      }
      setError(copy.saveFailed);
    } finally {
      setBusy(false);
    }
  }

  async function onAvatar(file: File | undefined) {
    if (!file) return;
    if (!TYPES.has(file.type)) {
      notify(copy.avatarType, "error");
      return;
    }
    if (file.size > MAX_BYTES) {
      notify(copy.avatarSize, "error");
      return;
    }
    setAvatarBusy(true);
    setError("");
    try {
      await updateAvatar(file);
      setAvatarKey((value) => value + 1);
      notify(copy.avatarSaved);
    } catch (err) {
      if (err instanceof DongApiError && err.status === 401) {
        router.replace("/app/login?next=/app/profile");
        return;
      }
      setError(copy.saveFailed);
    } finally {
      setAvatarBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function onLogout() {
    if (!confirmLogout) {
      setConfirmLogout(true);
      return;
    }
    try {
      await logout();
      notify(copy.loggedOut);
      router.replace("/app/settings");
    } catch {
      notify(copy.logoutFailed, "error");
      setConfirmLogout(false);
    }
  }

  return (
    <div className="flex flex-col gap-7 px-5 pt-[max(env(safe-area-inset-top),1.5rem)]">
      <AppLink href="/app/settings" className="inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-muted">
        <CaretLeft size={16} weight="bold" className="rtl:rotate-180" aria-hidden />
        {copy.profileBack}
      </AppLink>
      <h1 className="text-2xl font-black tracking-tight">{copy.profileTitle}</h1>
      <div className="flex flex-col items-center gap-3">
        <p className="self-start text-sm font-medium">{copy.avatar}</p>
        <UserAvatar userId={user?.id ?? ""} hasAvatar={Boolean(user?.hasAvatar)} size={88} bust={avatarKey} />
        <input
          ref={fileRef}
          className="hidden"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(event) => void onAvatar(event.target.files?.[0])}
        />
        <button type="button" className={secondaryButton} disabled={avatarBusy} onClick={() => fileRef.current?.click()}>
          <ImageIcon size={18} aria-hidden />
          {copy.pickAvatar}
        </button>
      </div>
      <label className="flex flex-col gap-2 text-sm font-medium">
        {copy.nickname}
        <input
          className={inputClass}
          value={nickname}
          aria-invalid={Boolean(fieldError)}
          onChange={(e) => {
            setNickname(e.target.value);
            setFieldError("");
          }}
        />
        {fieldError && <span className="text-sm text-danger">{fieldError}</span>}
      </label>
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">{copy.phone}</p>
        <p className="rounded-xl bg-sunken px-4 py-3 font-bold" dir="ltr">
          {formatPhoneDisplay(user?.phone ?? "", settings.locale)}
        </p>
        <p className="text-xs leading-relaxed text-muted">{copy.phoneLocked}</p>
      </div>
      {error && <p className="text-sm font-semibold text-danger" role="alert">{error}</p>}
      <button className={primaryButton} type="button" disabled={!changed || !valid || busy} onClick={() => void save()}>
        {busy ? copy.saveBusy : copy.saveProfile}
      </button>
      <button className={dangerButton} type="button" onClick={() => void onLogout()}>
        <SignOut size={18} aria-hidden />
        {confirmLogout ? copy.logoutConfirm : copy.logout}
      </button>
    </div>
  );
}
