"use client";

import Image, { type ImageProps } from "next/image";
import { useState, type ReactNode } from "react";

export function DeferredImage({
  src,
  alt = "",
  className = "",
  imgClassName = "",
  fallback,
  skeleton = false,
}: {
  src: string;
  alt?: string;
  className?: string;
  imgClassName?: string;
  fallback: ReactNode;
  skeleton?: boolean;
}) {
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const ready = loadedSrc === src;
  const failed = failedSrc === src;
  const pending = !ready && !failed;

  return (
    <span className={`relative grid overflow-hidden ${className}`} aria-busy={skeleton && pending}>
      {skeleton && pending && (
        <span aria-hidden className="absolute inset-0 animate-pulse bg-line motion-reduce:animate-none" />
      )}
      {(failed || (pending && !skeleton)) && (
        <span className="col-start-1 row-start-1 grid size-full place-items-center">{fallback}</span>
      )}
      {!failed && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={alt}
          className={`col-start-1 row-start-1 ${imgClassName} ${ready ? "opacity-100" : "opacity-0"}`}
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

export function DeferredNextImage({
  fallback,
  wrapperClassName = "",
  className = "",
  alt,
  src,
  onLoad,
  onError,
  ...props
}: ImageProps & { fallback: ReactNode; wrapperClassName?: string }) {
  const source = typeof src === "string" ? src : "src" in src ? src.src : src.default.src;
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const ready = loadedSrc === source;
  const failed = failedSrc === source;
  const fill = Boolean(props.fill);

  return (
    <span className={`relative overflow-hidden ${fill ? "absolute inset-0 block" : "inline-block max-w-full"} ${wrapperClassName}`}>
      {(!ready || failed) && (
        <span className="absolute inset-0 grid place-items-center bg-sunken text-brand-ink">
          {fallback}
        </span>
      )}
      {!failed && (
        <Image
          {...props}
          src={src}
          alt={alt}
          className={`${className} ${ready ? "opacity-100" : "opacity-0"}`}
          onLoad={(event) => {
            setLoadedSrc(source);
            onLoad?.(event);
          }}
          onError={(event) => {
            setFailedSrc(source);
            onError?.(event);
          }}
        />
      )}
    </span>
  );
}
