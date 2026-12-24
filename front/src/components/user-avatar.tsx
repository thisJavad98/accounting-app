"use client";

import { UserCircle } from "@phosphor-icons/react";
import { useState } from "react";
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
  const src = `${fileUrl(`/files/avatars/${userId}`)}${bust ? `?v=${bust}` : ""}`;
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const ready = hasAvatar && loadedSrc === src;
  const failed = failedSrc === src;

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-soft text-brand-ink ${className}`}
      style={{ width: size, height: size }}
    >
      {(!hasAvatar || !ready || failed) && (
        <UserCircle size={Math.round(size * 0.72)} weight="duotone" aria-hidden />
      )}
      {hasAvatar && !failed && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt=""
          width={size}
          height={size}
          className={`absolute inset-0 size-full object-cover ${ready ? "opacity-100" : "opacity-0"}`}
          onLoad={() => setLoadedSrc(src)}
          onError={() => setFailedSrc(src)}
          ref={(node) => {
            if (node?.complete && node.naturalWidth > 0) setLoadedSrc(src);
          }}
        />
      )}
    </span>
  );
}
