import { RELEASES } from "@/lib/releases";

export function GET() {
  const { id, title } = RELEASES[0];
  return Response.json({ id, title }, { headers: { "Cache-Control": "no-store" } });
}
