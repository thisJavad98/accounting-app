"use client";

import { UserCircle } from "@phosphor-icons/react";
import { fileUrl } from "@/lib/dong-api";

export function UserAvatar({
  userId,
  hasAvatar,
  size = 32,
  className = "",
  bust = 0,
}: {
  userId: string;
  hasAvatar: boolean;
  size?: number;
  className?: string;
  bust?: number;
}) {
  if (hasAvatar) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={`${fileUrl(`/files/avatars/${userId}`)}${bust ? `?v=${bust}` : ""}`}
        alt=""
        width={size}
        height={size}
        className={`shrink-0 rounded-full object-cover ${className}`}
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-brand-soft text-brand-ink ${className}`}
      style={{ width: size, height: size }}
      aria-hidden
    >
      <UserCircle size={Math.round(size * 0.72)} weight="duotone" />
    </span>
  );
}
