import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireCoach } from "@/lib/access/session";
import { baseStatsById, typeChart } from "@/lib/dex";
import { getFormat } from "@/lib/format";
import { limitsOf, rosterOf } from "@/lib/season/draft-rules";
import { leagueSeason, monFacts, seasonMons, seasonTeams, seasonTrades } from "@/lib/season/load";
import { dayText, takenIn, tradesLeft } from "@/lib/season/trades";
import { makeTrade } from "./actions";
import { TradeForm } from "./trade-form";

export const metadata: Metadata = { title: "Free agent trade" };

export default async function TradePage({ params }: PageProps<"/leagues/[league]/trade">) {
  const { league } = await params;
  const coach = await requireCoach();
  const slot = coach.slots.find((s) => String(s.league_id) === league);
  const season = slot && (await leagueSeason(slot.league_id));
  if (!season) notFound();
  const [teams, mons, trades] = await Promise.all([
    seasonTeams(season),
    seasonMons(season),
    seasonTrades(season),
  ]);
  const mine = teams.find((team) => team.slotId === season.my_slot_id);
  const left = tradesLeft(season, trades);
  const last = season.settings.last_trade_day;
  const format = getFormat(season.format_id);
  const draftable = mons.filter((mon) => mon.points !== null && !mon.banned);
  const byId = new Map(mons.map((mon) => [mon.id, mon]));
  return (
    <section className="space-y-6">
      <header className="space-y-1">
        <p className="text-sm">
          <Link href={`/leagues/${league}`} className="text-muted hover:text-foreground">
            ← {slot.league_name}
          </Link>
        </p>
        <h1 className="text-2xl font-semibold">Free agent trade</h1>
        <p className="text-sm text-muted">
          Drop one of your Pokémon and take one that nobody in your pool has. A trade made after the
          weekly deadline starts with the next week.
        </p>
      </header>
      {!mine ? (
        <p className="text-sm">Free agent trades start when your pool has finished drafting.</p>
      ) : !trades.open ? (
        <p className="text-sm">Free agent trades are over for this season.</p>
      ) : left === 0 ? (
        <p className="text-sm">You have no free agent trades left this season.</p>
      ) : (
        <>
          <p className="text-sm">
            {left} of {season.settings.free_agent_trades} trades left
            {last && `, until the end of ${dayText(last)}`}.
          </p>
          <TradeForm
            roster={rosterOf(
              mine.upcoming.picks.map(({ speciesId, points }) => ({
                species_id: speciesId,
                points,
              })),
              mine.upcoming.teraCaptains,
              byId,
            )}
            limits={limitsOf(season.settings)}
            mons={draftable}
            facts={await monFacts(season, draftable)}
            takenBy={takenIn(teams, mine.poolId)}
            left={left}
            freeReplacement={season.settings.free_captain_replacement ?? false}
            {...typeChart(format)}
            stats={baseStatsById(format)}
            formatId={format.id}
            trade={makeTrade.bind(null, season.league_id, mine.poolId)}
          />
        </>
      )}
    </section>
  );
}
