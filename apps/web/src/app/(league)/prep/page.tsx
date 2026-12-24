import type { Metadata } from "next";
import { getFormat } from "@/lib/format";
import { SAMPLE_ROSTERS } from "@/lib/prep/sample-rosters";
import { speedRow } from "@/lib/speed";
import { SpeedTiers } from "./speed-tiers";

export const metadata: Metadata = { title: "Prep Sheet" };

export default function PrepPage() {
  // Until Seasons exist (M1), the prep sheet uses the default format and sample Rosters.
  const format = getFormat();
  const rows = (["you", "opponent"] as const).flatMap((side) =>
    SAMPLE_ROSTERS[side].map((name) => speedRow(format, side, name)),
  );
  return (
    <section className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold">Prep Sheet</h1>
        <p className="text-sm text-muted">
          These are sample rosters. Once your league has drafted, this page will show your team and
          this week&apos;s opponent.
        </p>
      </header>
      <section className="space-y-3 rounded-lg border border-border bg-surface p-4">
        <header className="space-y-1">
          <h2 className="font-semibold">How fast each Pokémon can be</h2>
          <p className="text-sm text-muted">
            Where two bars overlap, either Pokémon could move first. Click one of yours at a speed
            to give it that speed. Assigned speeds reset when you reload.
          </p>
        </header>
        <SpeedTiers rows={rows} />
      </section>
    </section>
  );
}
