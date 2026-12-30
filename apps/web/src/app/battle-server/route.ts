import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { api, ApiError, apiUrl } from "@/lib/access/api";
import { sessionToken } from "@/lib/access/session";

// GET /battle-server: open the Showdown client on our Battle Server (ADR 0011). The browser goes
// through the API with a one-time ticket, so the API sees the Coach's own network and lets it in.
// Link here with a plain <a>: a prefetch would spend the ticket.
//
// With ?season=1&match=2 it's "Play this match", which first gives the Coach their Match Pass.
export async function GET(request: NextRequest) {
  const { searchParams, pathname, search } = request.nextUrl;
  const match = searchParams.get("match");
  const token = await sessionToken();
  let target: string;
  try {
    if (match) {
      const season = Number(searchParams.get("season"));
      await api(`/seasons/${season}/matches/${Number(match)}/pass`, { method: "PUT", token });
    }
    const { ticket } = await api<{ ticket: string }>("/me/battle-ticket", {
      method: "POST",
      token,
    });
    target = `${apiUrl()}/battle-pass/${ticket}`;
  } catch (err) {
    if (!(err instanceof ApiError)) throw err;
    if (err.status === 401) target = `/sign-in?next=${encodeURIComponent(pathname + search)}`;
    else if (err.status >= 500) target = "/battle?problem=api-unavailable";
    else target = "/battle?problem=not-your-match";
  }
  redirect(target);
}
