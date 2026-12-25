import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { authorizeUrl, encodePending } from "@/lib/access/discord";
import { OAUTH_COOKIE, safeNext } from "@/lib/access/routes";

// GET /auth/discord/start?invite=<token>&next=<path>: remember the attempt, then go to Discord.
export function GET(request: NextRequest) {
  const clientId = process.env.DISCORD_CLIENT_ID;
  if (!clientId) {
    return NextResponse.redirect(new URL("/sign-in?error=not-configured", request.url));
  }
  const params = request.nextUrl.searchParams;
  const state = randomBytes(24).toString("base64url");
  const pending = {
    state,
    invite: params.get("invite"),
    next: safeNext(params.get("next")),
  };
  const response = NextResponse.redirect(
    authorizeUrl({
      base: process.env.DISCORD_AUTHORIZE_URL,
      clientId,
      redirectUri: new URL("/auth/discord/callback", request.url).toString(),
      state,
    }),
  );
  response.cookies.set(OAUTH_COOKIE, encodePending(pending), {
    httpOnly: true,
    secure: request.nextUrl.protocol === "https:",
    sameSite: "lax", // sent on Discord's top-level redirect back to us
    path: "/auth/discord",
    maxAge: 10 * 60,
  });
  return response;
}
