const WORDMARK_RATIO = 880 / 460;

type LogoWordmarkProps = {
  height?: number;
  className?: string;
  /** Accessible name. Decorative placements can pass an empty string. */
  alt?: string;
  /** `auto` follows the active theme. */
  tone?: "auto" | "ink" | "white" | "orange";
};

type LogoMarkProps = {
  size?: number;
  className?: string;
  alt?: string;
};

const WORDMARK_SRC = {
  ink: "/brand/dakhl-logo-ink.svg",
  white: "/brand/dakhl-logo-white.svg",
  orange: "/brand/dakhl-logo-orange.svg",
} as const;

/** Approved Persian wordmark. Width follows the original 880×460 artwork. */
export function LogoWordmark({
  height = 28,
  className = "",
  alt = "دخل",
  tone = "auto",
}: LogoWordmarkProps) {
  const width = Math.round(height * WORDMARK_RATIO);
  const box = { width, height };

  if (tone !== "auto") {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={WORDMARK_SRC[tone]}
        alt={alt}
        width={width}
        height={height}
        className={`inline-block h-auto max-w-full object-contain ${className}`}
        style={box}
      />
    );
  }

  return (
    <span className={`relative inline-flex shrink-0 ${className}`} style={box}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={WORDMARK_SRC.ink}
        alt={alt}
        width={width}
        height={height}
        className="only-light h-full w-full object-contain"
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={WORDMARK_SRC.white}
        alt=""
        width={width}
        height={height}
        className="only-dark absolute inset-0 h-full w-full object-contain"
        aria-hidden
      />
    </span>
  );
}

/** Approved square app icon: white wordmark on brand orange. */
export function LogoMark({ size = 32, className = "", alt = "" }: LogoMarkProps) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/brand/icon-192.svg"
      alt={alt}
      width={size}
      height={size}
      className={`inline-block shrink-0 object-contain ${className}`}
      style={{ width: size, height: size }}
    />
  );
}
