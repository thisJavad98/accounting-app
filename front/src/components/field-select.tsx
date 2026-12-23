"use client";

import { CaretDown } from "@phosphor-icons/react";
import type { SelectHTMLAttributes } from "react";
import { inputClass } from "./ui";

export function FieldSelect({ className = "", ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  const compact = className.includes("w-auto");
  return (
    <div className={`relative min-w-0 ${compact ? "w-fit max-w-full" : "w-full"}`}>
      <select
        {...props}
        className={`${inputClass} appearance-none pe-11 ps-4 text-start ${compact ? "w-auto!" : ""} ${className}`}
      />
      <CaretDown
        size={16}
        weight="bold"
        aria-hidden
        className="pointer-events-none absolute end-3.5 top-1/2 -translate-y-1/2 text-muted"
      />
    </div>
  );
}
