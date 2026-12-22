import { readFile } from "node:fs/promises";
import path from "node:path";

const VARIANTS = {
  "192": "icon-192.png",
  "512": "icon-512.png",
  maskable: "icon-maskable-512.png",
  "maskable-192": "icon-maskable-192.png",
  apple: "apple-touch-icon.png",
} as const;

export function generateStaticParams() {
  return Object.keys(VARIANTS).map((size) => ({ size }));
}

export async function GET(_request: Request, context: RouteContext<"/icons/[size]">) {
  const { size } = await context.params;
  const file = VARIANTS[size as keyof typeof VARIANTS];
  if (!file) return new Response("Not found", { status: 404 });
  const bytes = await readFile(path.join(process.cwd(), "public/brand", file));
  return new Response(bytes, {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
