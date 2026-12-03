import { NextResponse } from "next/server";
import NextAuth from "next-auth";
import { authConfig } from "./auth.config";

const { auth } = NextAuth(authConfig);

/** Schnelle Weiterleitung für nicht angemeldete Besucher. Die eigentliche Prüfung passiert serverseitig in `requireUser`/`requireWorkspace`. */
export default auth((req) => {
  if (!req.auth) {
    const url = new URL("/login", req.nextUrl);
    url.searchParams.set("callbackUrl", req.nextUrl.pathname + req.nextUrl.search);
    return NextResponse.redirect(url);
  }
});

export const config = {
  matcher: ["/dashboard/:path*", "/quellen/:path*", "/vorschlaege/:path*", "/medien/:path*", "/ki-keys/:path*", "/pipeline/:path*", "/social/:path*", "/billing/:path*", "/team/:path*", "/settings/:path*", "/onboarding/:path*", "/einladung/:path*"],
};
