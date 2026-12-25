// Which paths a signed-out visitor may see (ADR 0007). Everything else needs a session, so a
// new page is private unless it's added here.

export const SESSION_COOKIE = "wcd_session";
export const OAUTH_COOKIE = "wcd_oauth";

const PUBLIC_EXACT = new Set(["/", "/sign-in", "/favicon.ico"]);
const PUBLIC_PREFIXES = ["/invite/", "/auth/", "/_next/"];

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_EXACT.has(pathname) || PUBLIC_PREFIXES.some((p) => pathname.startsWith(p));
}

/** Where to send a signed-out visitor, remembering the page they wanted. */
export function signInPath(wanted: string): string {
  return wanted === "/" ? "/sign-in" : `/sign-in?next=${encodeURIComponent(wanted)}`;
}

/** A `next` value that is safe to redirect to: a path on this site, never another origin. Works out
 * the address the way a browser would, because browsers drop tabs and newlines: "/\t/evil.example"
 * leads to evil.example. */
export function safeNext(next: string | null | undefined): string {
  const site = "http://site.invalid";
  if (!next?.startsWith("/") || !URL.canParse(next, site)) return "/";
  const url = new URL(next, site);
  // "/.//evil.example" stays on this site but leaves the path "//evil.example", which wouldn't.
  if (url.origin !== site || url.pathname.startsWith("//")) return "/";
  return url.pathname + url.search + url.hash;
}

export type AccessDecision = { kind: "allow" } | { kind: "sign-in"; location: string };

/** The proxy's optimistic check: a session cookie is present. Pages verify it with the API. */
export function decideAccess(
  pathname: string,
  search: string,
  hasSession: boolean,
): AccessDecision {
  if (hasSession || isPublicPath(pathname)) return { kind: "allow" };
  return { kind: "sign-in", location: signInPath(pathname + search) };
}
