"use client";

import { UserCircle } from "@phosphor-icons/react";
import { fileUrl } from "@/lib/dong-api";
import { DeferredImage } from "./deferred-image";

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
  const src = `${fileUrl(`/files/avatars/${userId}`)}${bust ? `?v=${bust}` : ""}`;

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-soft text-brand-ink ${className}`}
      style={{ width: size, height: size }}
    >
      {hasAvatar ? (
        <DeferredImage
          src={src}
          className="size-full"
          imgClassName="size-full object-cover"
          skeleton
          fallback={<UserCircle size={Math.round(size * 0.72)} weight="duotone" aria-hidden />}
        />
      ) : (
        <UserCircle size={Math.round(size * 0.72)} weight="duotone" aria-hidden />
      )}
    </span>
  );
}
