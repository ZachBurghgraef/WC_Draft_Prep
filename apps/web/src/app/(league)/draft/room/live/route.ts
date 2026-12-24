import type { NextRequest } from "next/server";
import { api, ApiError } from "@/lib/access/api";
import { sessionToken } from "@/lib/access/session";
import type { DraftRoom } from "@/lib/season/types";

// GET /draft/room/live?pool=1&after=7: the draft room, as soon as it has changed since version 7
// (the API holds the request for up to 25 seconds). Browsers never call the API directly.
export async function GET(request: NextRequest) {
  const pool = Number(request.nextUrl.searchParams.get("pool"));
  const after = Number(request.nextUrl.searchParams.get("after"));
  if (!Number.isInteger(pool) || !Number.isInteger(after)) {
    return new Response(null, { status: 400 });
  }
  try {
    const room = await api<DraftRoom>(`/pools/${pool}/draft?after=${after}`, {
      token: await sessionToken(),
    });
    return Response.json(room, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    if (!(err instanceof ApiError)) throw err;
    return new Response(null, { status: err.status });
  }
}
