import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const PROTECTED_PREFIXES = [
  "/quan-tri",
  "/trang-chu",
  "/co-van",
  "/danh-gia",
  "/chay-tram",
  "/tai-lieu",
];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const isProtected = PROTECTED_PREFIXES.some((prefix) =>
    pathname === prefix || pathname.startsWith(prefix + "/")
  );

  if (isProtected) {
    const sessionCookie = request.cookies.get("session_id")?.value;
    if (!sessionCookie) {
      const loginUrl = new URL("/", request.url);
      return NextResponse.redirect(loginUrl);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/quan-tri/:path*",
    "/trang-chu/:path*",
    "/co-van/:path*",
    "/danh-gia/:path*",
    "/chay-tram/:path*",
    "/tai-lieu/:path*",
  ],
};
