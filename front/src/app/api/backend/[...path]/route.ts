import { connection } from "next/server";

const BACKEND = (process.env.DAKHL_BACKEND_URL ?? "http://127.0.0.1:4000").replace(/\/$/, "");

async function proxy(request: Request, path: string[]) {
  await connection();
  const url = new URL(request.url);
  const target = `${BACKEND}/${path.join("/")}${url.search}`;
  const headers = new Headers();
  const cookie = request.headers.get("cookie");
  const contentType = request.headers.get("content-type");
  const authorization = request.headers.get("authorization");
  const memberToken = request.headers.get("x-org-member-token");
  if (cookie) headers.set("cookie", cookie);
  if (contentType) headers.set("content-type", contentType);
  if (authorization) headers.set("authorization", authorization);
  if (memberToken) headers.set("x-org-member-token", memberToken);

  const init: RequestInit = {
    method: request.method,
    headers,
    redirect: "manual",
  };
  if (request.method !== "GET" && request.method !== "HEAD") {
    init.body = await request.arrayBuffer();
  }

  let upstream: Response;
  try {
    upstream = await fetch(target, init);
  } catch {
    return Response.json({ error: "request_failed" }, { status: 502 });
  }
  const responseHeaders = new Headers();
  const contentTypeOut = upstream.headers.get("content-type");
  if (contentTypeOut) responseHeaders.set("content-type", contentTypeOut);
  const cacheControl = upstream.headers.get("cache-control");
  if (cacheControl) responseHeaders.set("cache-control", cacheControl);
  const setCookie = upstream.headers.getSetCookie?.() ?? [];
  for (const cookieValue of setCookie) responseHeaders.append("set-cookie", cookieValue);
  if (setCookie.length === 0) {
    const single = upstream.headers.get("set-cookie");
    if (single) responseHeaders.set("set-cookie", single);
  }

  return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
}

type RouteContext = { params: Promise<{ path: string[] }> };

export async function GET(request: Request, context: RouteContext) {
  return proxy(request, (await context.params).path);
}
export async function POST(request: Request, context: RouteContext) {
  return proxy(request, (await context.params).path);
}
export async function PATCH(request: Request, context: RouteContext) {
  return proxy(request, (await context.params).path);
}
export async function DELETE(request: Request, context: RouteContext) {
  return proxy(request, (await context.params).path);
}
