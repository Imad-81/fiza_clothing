import { NextRequest, NextResponse } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

export async function proxy(request: NextRequest) {
  const sessionCookie = getSessionCookie(request);
  const { pathname, search } = request.nextUrl;

  const isAdminRoute = pathname.startsWith("/admin");
  const isAdminSignIn = pathname === "/admin/sign-in";

  if (isAdminSignIn) {
    return NextResponse.next();
  }

  if (isAdminRoute && !sessionCookie) {
    const callbackURL = encodeURIComponent(pathname + search);
    return NextResponse.redirect(
      new URL(`/admin/sign-in?callbackURL=${callbackURL}`, request.url),
    );
  }

  if (!sessionCookie) {
    const callbackURL = encodeURIComponent(pathname + search);
    return NextResponse.redirect(
      new URL(`/sign-in?callbackURL=${callbackURL}`, request.url),
    );
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/place-order",
    "/place-order/:path*",
    "/status/:path*",
    "/orders",
    "/profile/:path*",
    "/wishlist",
    "/admin",
    "/admin/:path*",
  ],
};
