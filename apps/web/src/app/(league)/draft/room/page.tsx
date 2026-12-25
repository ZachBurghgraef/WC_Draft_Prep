import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { api } from "@/lib/access/api";
import { sessionToken } from "@/lib/access/session";
import { currentSeason, myBoards, seasonMons } from "@/lib/season/load";
import type { DraftRoom } from "@/lib/season/types";
import { DraftTabs } from "../tabs";
import { Room } from "./room";

export const metadata: Metadata = { title: "Draft Board" };

export default function DraftRoomPage({
  searchParams,
}: {
  searchParams: Promise<{ pool?: string }>;
}) {
  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold">Draft Board</h1>
      <DraftTabs current="/draft/room" />
      <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
        <PoolRoom searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function PoolRoom({ searchParams }: { searchParams: Promise<{ pool?: string }> }) {
  const season = await currentSeason();
  const wanted = Number((await searchParams).pool ?? season?.my_pool_id);
  const pool = season?.pools.find((p) => p.id === wanted) ?? season?.pools[0];
  if (!season || !pool) {
    return <p className="text-sm text-muted">There&apos;s no draft yet.</p>;
  }
  const [room, mons, boards] = await Promise.all([
    api<DraftRoom>(`/pools/${pool.id}/draft`, { token: await sessionToken() }),
    seasonMons(season),
    myBoards(season),
  ]);
  return (
    <div className="space-y-6">
      {season.pools.length > 1 && (
        <nav aria-label="Pools" className="flex flex-wrap gap-4 text-sm">
          {season.pools.map((p) => (
            <Link
              key={p.id}
              href={`/draft/room?pool=${p.id}`}
              aria-current={p.id === pool.id ? "page" : undefined}
              className={p.id === pool.id ? "text-accent" : "text-muted hover:text-foreground"}
            >
              {p.name}
              {p.id === season.my_pool_id && " (yours)"}
            </Link>
          ))}
        </nav>
      )}
      <Room
        key={pool.id}
        initial={room}
        settings={season.settings}
        mons={mons}
        boards={pool.id === season.my_pool_id ? boards : []}
      />
    </div>
  );
}
