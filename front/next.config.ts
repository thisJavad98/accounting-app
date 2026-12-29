import type { NextConfig } from "next";

const securityHeaders = [
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "media-src 'self' blob:",
      "font-src 'self'",
      "connect-src 'self'",
      "worker-src 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; "),
  },
];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    agentUpgrade: "security",
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
    ];
  },
  async redirects() {
    return [
      {
        source: "/app/settings/categories",
        destination: "/app/categories",
        permanent: true,
      },
      {
        source: "/plus/join/:token",
        destination: "/app/dong/plus/join/:token",
        permanent: false,
      },
      {
        source: "/plus/view/:groupId",
        destination: "/app/dong/plus/:groupId",
        permanent: false,
      },
      {
        source: "/sazmani",
        destination: "/plus",
        permanent: true,
      },
      {
        source: "/org",
        destination: "/plus/panel",
        permanent: true,
      },
      {
        source: "/org/:path*",
        destination: "/plus/:path*",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
