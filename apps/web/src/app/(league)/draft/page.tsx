import { redirect } from "next/navigation";
import { Suspense } from "react";
import { currentSeason } from "@/lib/season/load";

// Draft opens on what is happening now for this Coach (.scratch/site-structure/spec.md): the
// planner before their Pool drafts, then the draft room, which stays as the finished board.
export default function DraftPage() {
  return (
    <Suspense>
      <Now />
    </Suspense>
  );
}

async function Now(): Promise<never> {
  const season = await currentSeason();
  const mine = season?.pools.find((p) => p.id === season.my_pool_id);
  redirect(mine && mine.draft_status !== "waiting" ? "/draft/room" : "/planner");
}
