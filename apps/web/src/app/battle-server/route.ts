import { redirect } from "next/navigation";
import { api, ApiError, apiUrl } from "@/lib/access/api";
import { sessionToken } from "@/lib/access/session";

// GET /battle-server: open the Showdown client on our Battle Server (ADR 0011). The browser goes
// through the API with a one-time ticket, so the API sees the Coach's own network and lets it in.
// Link here with a plain <a>: a prefetch would spend the ticket.
export async function GET() {
  let target: string;
  try {
    const { ticket } = await api<{ ticket: string }>("/me/battle-ticket", {
      method: "POST",
      token: await sessionToken(),
    });
    target = `${apiUrl()}/battle-pass/${ticket}`;
  } catch (err) {
    if (!(err instanceof ApiError)) throw err;
    target =
      err.status === 401 ? "/sign-in?next=%2Fbattle-server" : "/battle?problem=api-unavailable";
  }
  redirect(target);
}
