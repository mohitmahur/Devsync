import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SESSION_COOKIE_NAME } from "@/lib/auth";

const PROTECTED_PREFIXES = [
  "/dashboard",
  "/workspace",
  "/projects",
  "/tasks",
  "/sprints",
  "/scrum",
  "/gitlab",
  "/merge-requests",
  "/team",
  "/collaboration",
  "/reports",
  "/assistant",
  "/integrations",
  "/settings",
];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isProtected = PROTECTED_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`)
  );

  if (isProtected) {
    const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
    if (!token) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/workspace/:path*",
    "/projects/:path*",
    "/tasks/:path*",
    "/sprints/:path*",
    "/scrum/:path*",
    "/gitlab/:path*",
    "/merge-requests/:path*",
    "/team/:path*",
    "/collaboration/:path*",
    "/reports/:path*",
    "/assistant/:path*",
    "/integrations/:path*",
    "/settings/:path*",
  ],
};
