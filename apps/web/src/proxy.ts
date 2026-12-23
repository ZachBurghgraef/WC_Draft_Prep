import { NextResponse, type NextRequest } from "next/server";
import { decideAccess, SESSION_COOKIE } from "@/lib/access/routes";

// Optimistic check (ADR 0007): no session cookie, no feature pages. Private pages still verify
// the session with the API, because a cookie being present doesn't make it valid.
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const decision = decideAccess(pathname, search, request.cookies.has(SESSION_COOKIE));
  if (decision.kind === "allow") return NextResponse.next();
  return NextResponse.redirect(new URL(decision.location, request.url));
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
