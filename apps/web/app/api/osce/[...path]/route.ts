import { NextRequest, NextResponse } from "next/server";

const OSCE_BACKEND_URL = process.env.OSCE_BACKEND_URL || "http://127.0.0.1:8001";

async function proxy(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const pathStr = path.join("/");
  const search = request.nextUrl.search;
  const targetUrl = `${OSCE_BACKEND_URL}/${pathStr}${search}`;

  const headers = new Headers();
  request.headers.forEach((value, key) => {
    const lowerKey = key.toLowerCase();
    if (!["host", "connection", "content-length"].includes(lowerKey)) {
      headers.set(key, value);
    }
  });

  const cookie = request.headers.get("cookie");
  if (cookie) {
    headers.set("cookie", cookie);
    if (!headers.has("x-user-id")) {
      const match = cookie.match(/(?:^|;\s*)osce_user_id=([^;]+)/);
      if (match) {
        headers.set("x-user-id", decodeURIComponent(match[1].trim()));
      }
    }
  }

  const method = request.method;
  let body: BodyInit | null = null;
  if (method !== "GET" && method !== "HEAD") {
    body = await request.arrayBuffer();
  }

  try {
    const res = await fetch(targetUrl, {
      method,
      headers,
      body,
      cache: "no-store",
    });

    const resHeaders = new Headers();
    res.headers.forEach((value, key) => {
      const lowerKey = key.toLowerCase();
      if (!["content-encoding", "transfer-encoding"].includes(lowerKey)) {
        resHeaders.set(key, value);
      }
    });

    return new NextResponse(res.body, {
      status: res.status,
      statusText: res.statusText,
      headers: resHeaders,
    });
  } catch (err: any) {
    return NextResponse.json({ detail: `Proxy error: ${err.message}` }, { status: 502 });
  }
}

export const GET = proxy;
export const POST = proxy;
export const PUT = proxy;
export const DELETE = proxy;
export const PATCH = proxy;
