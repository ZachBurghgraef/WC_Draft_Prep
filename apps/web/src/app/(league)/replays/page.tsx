import { redirect } from "next/navigation";
import { requireCoach } from "@/lib/access/session";

// Replays are part of a League's results. This keeps old links working.
export default async function ReplaysPage(): Promise<never> {
  const league = (await requireCoach()).slots[0]?.league_id;
  redirect(league === undefined ? "/leagues" : `/leagues/${league}/results`);
}
