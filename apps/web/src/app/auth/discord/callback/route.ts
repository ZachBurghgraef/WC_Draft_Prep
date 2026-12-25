import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { api, ApiError } from "@/lib/access/api";
import { decodePending } from "@/lib/access/discord";
import { OAUTH_COOKIE, SESSION_COOKIE } from "@/lib/access/routes";

const SESSION_MAX_AGE = 30 * 24 * 60 * 60; // matches the API's session lifetime

function sameState(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

// GET /auth/discord/callback?code&state: Discord sends the browser back here. The API swaps the
// code for the Discord user, claims the invite's slot if there is one, and returns a session.
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const pending = decodePending(request.cookies.get(OAUTH_COOKIE)?.value);

  const fail = (code: string) => {
    const back = pending?.invite
      ? `/invite/${encodeURIComponent(pending.invite)}?error=${code}`
      : `/sign-in?error=${code}`;
    const response = NextResponse.redirect(new URL(back, request.url));
    response.cookies.delete({ name: OAUTH_COOKIE, path: "/auth/discord" });
    return response;
  };

  const state = params.get("state");
  if (!pending || !state || !sameState(state, pending.state)) return fail("state-mismatch");
  const code = params.get("code");
  if (!code)
    return fail(params.get("error") === "access_denied" ? "discord-cancelled" : "discord-refused");

  let session: { session_token: string };
  try {
    session = await api<{ session_token: string }>("/auth/discord", {
      method: "POST",
      body: {
        code,
        redirect_uri: new URL("/auth/discord/callback", request.url).toString(),
        invite: pending.invite,
      },
    });
  } catch (err) {
    return fail(err instanceof ApiError ? err.code : "api-unavailable");
  }

  const response = NextResponse.redirect(new URL(pending.next, request.url));
  response.cookies.delete({ name: OAUTH_COOKIE, path: "/auth/discord" });
  response.cookies.set(SESSION_COOKIE, session.session_token, {
    httpOnly: true,
    secure: request.nextUrl.protocol === "https:",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  return response;
}
