import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LocalTime } from "@/components/local-time";
import { NotYet } from "@/components/not-yet";
import { RosterProblems } from "@/components/roster-problems";
import { Sprite } from "@/components/sprite";
import { requireCoach } from "@/lib/access/session";
import {
  leagueSeason,
  seasonMons,
  seasonSchedule,
  seasonTeams,
  seasonTrades,
  unfinishedSeasons,
} from "@/lib/season/load";
import { weekToAnswer } from "@/lib/season/availability";
import { opponentsOf, type Team } from "@/lib/season/teams";
import { dayText, joiningNextWeek, tradesLeft } from "@/lib/season/trades";
import type { CaptainChange, DraftMon, Pool, Season, Trades } from "@/lib/season/types";
import { MonFace, TILE_GRID } from "../../draft/mon-tile";
import { MatchAlerts } from "../../match-alerts";
import { Leftovers } from "./leftovers";
import { SeasonSoFar } from "./season-so-far";
import { WhenYoureFree } from "./when-youre-free";

export const metadata: Metadata = { title: "League" };

const BUTTON = "btn-main inline-block text-sm";

export default async function LeaguePage({ params }: PageProps<"/leagues/[league]">) {
  const { league } = await params;
  const coach = await requireCoach();
  const slot = coach.slots.find((s) => String(s.league_id) === league);
  if (!slot) notFound();
  const [season, unfinished] = await Promise.all([
    leagueSeason(slot.league_id),
    unfinishedSeasons(slot.league_id),
  ]);
  const pool = season?.pools.find((p) => p.id === season.my_pool_id);
  return (
    <section className="space-y-8">
      <header className="space-y-1">
        <p className="text-sm">
          <Link href="/leagues" className="text-muted hover:text-foreground">
            ← Leagues
          </Link>
        </p>
        <h1 className="text-2xl font-semibold">{slot.league_name}</h1>
        {season && (
          <p className="text-sm text-muted">
            {season.name} · {season.format_name}
            {pool && ` · ${pool.name}`}
          </p>
        )}
      </header>
      {unfinished.map((old) => (
        <Leftovers key={old.id} season={old} isAdmin={slot.is_admin} />
      ))}
      {season ? (
        <Rosters season={season} pool={pool} isAdmin={slot.is_admin} />
      ) : (
        <p className="text-sm text-muted">
          There&apos;s no season yet.{" "}
          {slot.is_admin ? (
            <Link href="/admin/season" className="text-accent underline">
              Set one up
            </Link>
          ) : (
            "An admin has to set one up before you can draft."
          )}
        </p>
      )}
    </section>
  );
}

async function Rosters({
  season,
  pool,
  isAdmin,
}: {
  season: Season;
  pool?: Pool;
  isAdmin: boolean;
}) {
  const [teams, mons, trades, { weeks, standings }] = await Promise.all([
    seasonTeams(season),
    seasonMons(season),
    seasonTrades(season),
    seasonSchedule(season),
  ]);
  const byId = new Map(mons.map((mon) => [mon.id, mon]));
  const toAnswer = weekToAnswer(season, weeks, new Date());
  const mine = teams.find((team) => team.slotId === season.my_slot_id);
  const others = mine ? opponentsOf(teams, mine) : teams;
  return (
    <>
      {isAdmin && <MatchAlerts season={season} weeks={weeks} />}
      {toAnswer && <WhenYoureFree season={season} week={toAnswer} />}
      {weeks.length > 0 && <SeasonSoFar season={season} weeks={weeks} standings={standings} />}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-medium">Your roster</h2>
          {mine && (
            <Link href="/prep" className={BUTTON}>
              Open the prep sheet
            </Link>
          )}
        </div>
        {mine ? (
          <MyRoster team={mine} season={season} trades={trades} byId={byId} />
        ) : (
          <NotDrafted pool={pool} />
        )}
      </section>
      {others.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-lg font-medium">{mine ? "Other rosters" : "Rosters"}</h2>
          <ul className="space-y-3">
            {others.map((team) => (
              <TeamRow
                key={team.slotId}
                team={team}
                byId={byId}
                showPool={season.pools.length > 1}
                canPrep={mine !== undefined}
              />
            ))}
          </ul>
        </section>
      )}
      {weeks.length === 0 && (
        <NotYet title="Schedule and standings">
          This week&apos;s matches and every coach&apos;s record go here once the season has a
          schedule.
        </NotYet>
      )}
      {trades.trades.length > 0 && <TradeLog trades={trades} byId={byId} />}
      {trades.captain_changes && trades.captain_changes.length > 0 && (
        <CaptainLog changes={trades.captain_changes} byId={byId} />
      )}
    </>
  );
}

function MyRoster({
  team,
  season,
  trades,
  byId,
}: {
  team: Team;
  season: Season;
  trades: Trades;
  byId: Map<string, DraftMon>;
}) {
  const { settings } = season;
  const left = tradesLeft(season, trades);
  return (
    <>
      <p className="text-sm text-muted">
        {team.upcoming.picks.length} Pokémon, {settings.point_budget - team.pointsLeft} of{" "}
        {settings.point_budget} points spent.{" "}
        {team.upcoming.teraCaptains.length < settings.tera_captains && (
          <Link href="/draft/room" className="text-accent underline">
            {team.upcoming.teraCaptains.length === 0
              ? "Name your Tera Captains"
              : "Name another Tera Captain"}
          </Link>
        )}
      </p>
      <RosterProblems problems={team.problems} />
      <ul aria-label="Your roster" className={TILE_GRID}>
        {team.picks.map(({ speciesId, points }) => {
          const mon = byId.get(speciesId);
          const captain = team.teraCaptains.includes(speciesId);
          return (
            mon && (
              <li
                key={speciesId}
                className={`card flex flex-col items-center gap-1 bg-surface px-1 py-2 text-center text-xs ${
                  captain ? "border-accent" : "border-border"
                }`}
              >
                <MonFace mon={{ ...mon, points }} captain={captain} />
              </li>
            )
          );
        })}
      </ul>
      <JoiningNextWeek team={team} byId={byId} />
      <p className="text-sm text-muted">
        {!trades.open
          ? "Free agent trades are over for this season."
          : `${left} of ${settings.free_agent_trades} free agent trades left${
              settings.last_trade_day
                ? `, until the end of ${dayText(settings.last_trade_day)}`
                : ""
            }.`}{" "}
        {left > 0 && (
          <Link href={`/leagues/${season.league_id}/trade`} className="text-accent underline">
            Trade for a free agent
          </Link>
        )}
      </p>
    </>
  );
}

function TeamRow({
  team,
  byId,
  showPool,
  canPrep,
}: {
  team: Team;
  byId: Map<string, DraftMon>;
  showPool: boolean;
  canPrep: boolean;
}) {
  return (
    <li className="card flex flex-wrap items-center gap-x-6 gap-y-2 bg-surface px-4 py-3 text-sm">
      <span className="w-32">
        <span className="block truncate font-medium">{team.coach}</span>
        {showPool && <span className="text-muted">{team.poolName}</span>}
      </span>
      <ul aria-label={`${team.coach}'s roster`} className="flex flex-1 flex-wrap gap-1">
        {team.picks.map(({ speciesId }) => {
          const mon = byId.get(speciesId);
          const captain = team.teraCaptains.includes(speciesId);
          const label = `${mon?.name ?? speciesId}${captain ? ", Tera Captain" : ""}`;
          return (
            <li
              key={speciesId}
              title={label}
              className={`rounded-control border ${captain ? "border-accent" : "border-transparent"}`}
            >
              <Sprite id={mon?.sprite ?? speciesId} size={44} />
              <span className="sr-only">{label}</span>
            </li>
          );
        })}
      </ul>
      {canPrep && (
        <Link href={`/prep?vs=${team.slotId}`} className="text-accent underline">
          Prep<span className="sr-only"> for {team.coach}</span>
        </Link>
      )}
      <JoiningNextWeek team={team} byId={byId} />
      <RosterProblems problems={team.problems} />
    </li>
  );
}

/** Trades made after the Weekly Deadline, which don't count for this week's Match. */
function JoiningNextWeek({ team, byId }: { team: Team; byId: Map<string, DraftMon> }) {
  const joining = joiningNextWeek(team);
  if (joining.length === 0) return null;
  return (
    <p className="w-full text-sm text-muted">
      Joining next week: {joining.map((id) => byId.get(id)?.name ?? id).join(", ")}.
    </p>
  );
}

/** Every Free Agent Trade in the League, so that nobody is surprised by a new Pokémon. */
function TradeLog({ trades, byId }: { trades: Trades; byId: Map<string, DraftMon> }) {
  const mon = (id: string) => <LogMon id={id} byId={byId} />;
  return (
    <section className="space-y-4">
      <h2 className="text-lg font-medium">Free agent trades</h2>
      <ul aria-label="Free agent trades" className="space-y-2 text-sm">
        {trades.trades.map((t, i) => (
          <li key={trades.trades.length - i} className="flex flex-wrap items-center gap-x-2">
            <span className="font-medium">{t.coach_name}</span> dropped {mon(t.dropped)} for{" "}
            {mon(t.added)}
            <LogTime at={t.at} startsAt={t.starts_at} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Every change of Tera Captain after the Draft, apart from those a trade dropped. */
function CaptainLog({ changes, byId }: { changes: CaptainChange[]; byId: Map<string, DraftMon> }) {
  return (
    <section className="space-y-4">
      <h2 className="text-lg font-medium">Tera Captain changes</h2>
      <ul aria-label="Tera Captain changes" className="space-y-2 text-sm">
        {changes.map((c, i) => (
          <li key={changes.length - i} className="flex flex-wrap items-center gap-x-2">
            <span className="font-medium">{c.coach_name}</span>
            {c.added ? (
              <>
                named <LogMon id={c.added} byId={byId} />
                {c.dropped && (
                  <>
                    in place of <LogMon id={c.dropped} byId={byId} />
                  </>
                )}
              </>
            ) : (
              c.dropped && (
                <>
                  took off <LogMon id={c.dropped} byId={byId} />
                </>
              )
            )}
            <LogTime at={c.at} startsAt={c.starts_at} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function LogMon({ id, byId }: { id: string; byId: Map<string, DraftMon> }) {
  return (
    <span className="flex items-center gap-1">
      <Sprite id={byId.get(id)?.sprite ?? id} size={34} />
      {byId.get(id)?.name ?? id}
    </span>
  );
}

function LogTime({ at, startsAt }: { at: string; startsAt?: string }) {
  return (
    <span className="text-muted">
      <LocalTime iso={at} />
      {startsAt && startsAt !== at && (
        <>
          , for matches from <LocalTime iso={startsAt} />
        </>
      )}
    </span>
  );
}

/** What stands between the Coach and a Roster. */
function NotDrafted({ pool }: { pool?: Pool }) {
  if (!pool) {
    return (
      <p className="text-sm text-muted">
        You aren&apos;t in a pool yet. An admin has to add you to one before you can draft.
      </p>
    );
  }
  if (pool.draft_status === "waiting") {
    return (
      <div className="space-y-3 text-sm text-muted">
        <p>
          {pool.name} hasn&apos;t drafted yet.{" "}
          {pool.draft_at && (
            <>
              The draft is planned for <LocalTime iso={pool.draft_at} />.
            </>
          )}{" "}
          Your picks will show up here when it&apos;s finished.
        </p>
        <Link href="/planner" className={BUTTON}>
          Plan your draft
        </Link>
      </div>
    );
  }
  if (pool.draft_status === "done") {
    return <p className="text-sm text-muted">You didn&apos;t draft anyone this season.</p>;
  }
  return (
    <div className="space-y-3 text-sm text-muted">
      <p>
        {pool.name} is drafting{pool.draft_status === "paused" && ", but it's paused"}. Your roster
        will show up here when it&apos;s finished.
      </p>
      <Link href="/draft/room" className={BUTTON}>
        Go to the Draft Board
      </Link>
    </div>
  );
}
