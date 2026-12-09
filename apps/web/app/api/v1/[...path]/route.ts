import type { NextRequest } from "next/server";

// Only this server-side setting selects the upstream. Browser requests stay on web.
const TUTOR_BACKEND_URL = process.env.TUTOR_BACKEND_URL || "http://127.0.0.1:8000";

async function proxy(request: NextRequest) {
  const target = new URL(TUTOR_BACKEND_URL);
  target.pathname = request.nextUrl.pathname;
  target.search = request.nextUrl.search;

  const headers = new Headers();
  for (const name of ["accept", "content-type", "cookie", "authorization", "range", "last-event-id"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  // Fetch decodes upstream bodies; request identity encoding where possible.
  headers.set("accept-encoding", "identity");

  try {
    const upstream = await fetch(target, {
      method: request.method,
      headers,
      body: ["GET", "HEAD"].includes(request.method) ? undefined : await request.arrayBuffer(),
      redirect: "manual", // Return Google's callback redirect AND its cookie to the browser.
      cache: "no-store",
      signal: request.signal,
    });

    const responseHeaders = new Headers(upstream.headers);
    for (const name of ["connection", "keep-alive", "transfer-encoding", "content-encoding", "content-length", "set-cookie"]) {
      responseHeaders.delete(name);
    }
    for (const cookie of upstream.headers.getSetCookie()) {
      responseHeaders.append("set-cookie", cookie);
    }
    responseHeaders.set("cache-control", "no-store");

    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: responseHeaders,
    });
  } catch {
    return Response.json({ detail: "Tutor service unavailable" }, { status: 502 });
  }
}

export const GET = proxy;
export const POST = proxy;
export const PUT = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
export const HEAD = proxy;
export const OPTIONS = proxy;
