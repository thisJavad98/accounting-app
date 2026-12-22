import type { Metadata, Viewport } from "next";
import "@fontsource-variable/geist";
import "@fontsource-variable/estedad";
import { ServiceWorker } from "@/components/service-worker";
import { SITE_URL } from "@/lib/site";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "دخل | Dakhl, accounting from your bank SMS",
  description: "Personal accounting from your bank SMS, stored only in your browser.",
  applicationName: "دخل | Dakhl",
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/brand/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/brand/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: { capable: true, title: "دخل", statusBarStyle: "default" },
  formatDetection: { telephone: false },
  openGraph: {
    title: "دخل | Dakhl",
    description: "پولتو بشناس، بهتر خرج کن. Personal accounting from your bank SMS, stored only in your browser.",
    siteName: "دخل | Dakhl",
    locale: "fa_IR",
    type: "website",
    images: [{ url: "/brand/icon-512.png", width: 512, height: 512, alt: "دخل" }],
  },
  twitter: {
    card: "summary",
    title: "دخل | Dakhl",
    description: "پولتو بشناس، بهتر خرج کن.",
    images: ["/brand/icon-512.png"],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fff5ea" },
    { media: "(prefers-color-scheme: dark)", color: "#201c19" },
  ],
};

/** Applies the saved language and theme before first paint so direction and colors never flip visibly. */
const bootScript = `(function(){try{var h=document.documentElement,u=new URL(location.href);if(u.searchParams.has("sms")||u.searchParams.has("text")||(["/","/app","/app/","/app/sms-import"].includes(u.pathname)&&u.searchParams.has("title"))){["sms","text","title"].forEach(function(k){u.searchParams.delete(k)});if(new URLSearchParams(u.hash.slice(1)).has("sms"))u.hash="";h.dataset.legacySms="1";history.replaceState(history.state,"",u.href)}var c=document.cookie;var m=c.match(/(?:^|; )dk_lang=(en|fa)/);var l=m?m[1]:"fa";h.lang=l;h.dir=l==="fa"?"rtl":"ltr";var t=c.match(/(?:^|; )dk_theme=(light|dark)/);if(t)h.dataset.theme=t[1]}catch(e){}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="fa"
      dir="rtl"
      suppressHydrationWarning
      className="antialiased"
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootScript }} />
      </head>
      <body>
        {children}
        <ServiceWorker />
      </body>
    </html>
  );
}
