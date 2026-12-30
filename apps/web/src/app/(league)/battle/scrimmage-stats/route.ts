import { api, ApiError } from "@/lib/access/api";
import { sessionToken } from "@/lib/access/session";
import { spriteFor } from "@/lib/dex";
import { getFormat } from "@/lib/format";
import type { ScrimmageStats } from "@/lib/season/types";

// POST /battle/scrimmage-stats: the Coach's last scrimmage, or null. The API forgets it as it
// hands it over, so the page that asked has the only copy.
export async function POST() {
  try {
    const stats = await api<Omit<ScrimmageStats, "sprites"> | null>("/me/scrimmage-stats", {
      method: "POST",
      token: await sessionToken(),
    });
    if (!stats) return Response.json(null);
    const format = getFormat();
    const sprites = Object.fromEntries(
      stats.pokemon.map(({ species }) => [species, spriteFor(format, species)]),
    );
    return Response.json({ ...stats, sprites } satisfies ScrimmageStats);
  } catch (err) {
    if (!(err instanceof ApiError)) throw err;
    return new Response(null, { status: err.status });
  }
}
