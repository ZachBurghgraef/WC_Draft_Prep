"use client";

import { useEffect, useState } from "react";
import { Sprite } from "@/components/sprite";
import { mostKosFirst, whatItDid } from "@/lib/season/stats";
import type { BattleSide, ScrimmageStats } from "@/lib/season/types";

const ASK_EVERY_MS = 4000;

/** The Coach's scrimmage once it ends, with each Pokémon's stats. Only this page has them:
 * leaving it or reloading is the end of them (Zach, 2026-12-27). */
export function ScrimmageResult() {
  const [stats, setStats] = useState<ScrimmageStats | null>(null);

  useEffect(() => {
    let left = false;
    let asking = false;

    async function ask(): Promise<void> {
      // A tab in the background leaves them for the one the Coach is looking at.
      if (asking || document.hidden) return;
      asking = true;
      try {
        const res = await fetch("/battle/scrimmage-stats", { method: "POST" });
        const found =
          res.ok && !res.redirected ? ((await res.json()) as ScrimmageStats | null) : null;
        if (found && !left) setStats(found);
      } catch {
        // Offline for a moment: ask again next time.
      } finally {
        asking = false;
      }
    }

    const askNow = () => void ask();
    askNow();
    const timer = setInterval(askNow, ASK_EVERY_MS);
    document.addEventListener("visibilitychange", askNow);
    return () => {
      left = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", askNow);
      setStats(null); // Next.js keeps a page's state for a while after someone leaves it
    };
  }, []);

  return <div aria-live="polite">{stats && <Result stats={stats} />}</div>;
}

function Result({ stats }: { stats: ScrimmageStats }) {
  const { names, you, winner, margin, pokemon, sprites } = stats;
  const sides: BattleSide[] = you === "p1" ? ["p1", "p2"] : ["p2", "p1"];
  const loser = winner === "p1" ? "p2" : "p1";
  return (
    <section
      aria-labelledby="scrimmage-result"
      className="space-y-4 rounded-lg border border-border p-5"
    >
      <header className="space-y-1">
        <h2 id="scrimmage-result" className="text-lg font-medium">
          Scrimmage: {winner ? `${names[winner]} beat ${names[loser]} by ${margin}` : "a tie"}
        </h2>
        <p className="text-sm text-muted">
          Not saved. These stats are gone once you leave this page.
        </p>
      </header>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        {sides.map((side) => (
          <section key={side} className="space-y-3">
            <h3 className="font-medium">{names[side]}</h3>
            <ul aria-label={`${names[side]}'s team`} className="space-y-2">
              {mostKosFirst(pokemon.filter((p) => p.side === side)).map((p) => (
                <li
                  key={p.species}
                  className="flex items-center gap-3 rounded-lg border border-border bg-surface px-3 py-2 text-sm"
                >
                  <Sprite id={sprites[p.species] ?? p.species} size={48} />
                  <p>
                    <span className="block font-medium">{p.species.replace(/-\*$/, "")}</span>
                    <span className="text-muted">{whatItDid(p)}</span>
                  </p>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <p className="text-sm text-muted">
        Damage is in % of a Pokémon&apos;s full HP. Indirect KOs come from poison, hazards and the
        like.
      </p>
    </section>
  );
}
