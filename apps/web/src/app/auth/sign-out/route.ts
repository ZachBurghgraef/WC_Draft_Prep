import { NextResponse, type NextRequest } from "next/server";
import { api } from "@/lib/access/api";
import { SESSION_COOKIE } from "@/lib/access/routes";

// POST /auth/sign-out (a form button): end the session in the API and drop the cookie.
export async function POST(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (token) {
    await api("/auth/sign-out", { method: "POST", token }).catch(() => undefined);
  }
  const response = NextResponse.redirect(new URL("/", request.url), 303);
  response.cookies.delete(SESSION_COOKIE);
  return response;
}
