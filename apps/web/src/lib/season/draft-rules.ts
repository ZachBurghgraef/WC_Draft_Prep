import type { DraftMon, SeasonSettings } from "./types";

// What a Pokémon costs a Coach, and whether they may have it: in the planner, on a Pick, as a Tera
// Captain and in a Free Agent Trade. The API checks the same rules again and has the final say
// (services/api/src/wcd_api/season/draft.py and trades.py). `shared/draft-rules.json` holds cases
// both must answer alike.

export interface Limits {
  rosterSize: number;
  /** null before there's a Season: nothing has a Point Value yet. */
  pointBudget: number | null;
  teraCaptains: number;
  /** The most the Tera Captains may cost together. */
  teraBudget: number;
}

export const limitsOf = (settings: SeasonSettings): Limits => ({
  rosterSize: settings.roster_size,
  pointBudget: settings.point_budget,
  teraCaptains: settings.tera_captains,
  teraBudget: settings.tera_budget,
});

/** What a Coach has, or plans to have. It doesn't have to be allowed. */
export interface Roster {
  /** With the points they were picked for. */
  mons: readonly DraftMon[];
  /** Species ids, all of them in `mons`. */
  captains: readonly string[];
}

/** A Roster from the API's Picks, each at the points it was picked for. */
export const rosterOf = (
  picks: readonly { species_id: string; points: number }[],
  captains: readonly string[],
  byId: ReadonlyMap<string, DraftMon>,
): Roster => ({
  mons: picks.flatMap(({ species_id, points }) => {
    const mon = byId.get(species_id);
    return mon ? [{ ...mon, points }] : [];
  }),
  captains,
});

/** The API's codes, plus "roster-full", which the API never gets to. */
export type RefusalCode =
  | "not-draftable"
  | "taken"
  | "same-species"
  | "roster-full"
  | "cannot-be-captain"
  | "over-budget"
  | "cannot-fill-roster"
  | "too-many-captains"
  | "captains-over-budget"
  | "roster-over-budget"
  | "not-on-roster";

/** Why something isn't allowed. The message is in lower case, to go after a name or a colon. */
export interface Refusal {
  code: RefusalCode;
  message: string;
}

export interface Problem {
  /** The Pokémon it's about. Empty: the Roster as a whole. */
  ids: string[];
  message: string;
}

export interface Tally {
  /** Below 0 if it's over budget. null before there's a Season. */
  pointsLeft: number | null;
  /** The most the next Pokémon can cost with enough left to fill the Roster. */
  mostForNext: number | null;
  /** What the Tera Captains cost together. */
  captainPoints: number;
}

export type DraftRules = ReturnType<typeof draftRules>;

/** What this Pokémon costs on this Roster: a Tera Captain costs its captain price instead. */
export function costOf(mon: DraftMon, captains: readonly string[]): number {
  return (captains.includes(mon.id) ? mon.teraPoints : null) ?? mon.points ?? 0;
}

/** A Season's rules. `mons` is its Tier List, and `taken` the ids on any Roster in the Pool. */
export function draftRules(
  limits: Limits,
  mons: readonly DraftMon[],
  taken: { has: (id: string) => boolean } = new Set<string>(),
) {
  const { rosterSize, pointBudget, teraCaptains, teraBudget } = limits;
  const byPrice = mons
    .filter((m) => m.points !== null && !m.banned)
    .toSorted((a, b) => (a.points ?? 0) - (b.points ?? 0));

  /** The least that this many more Pokémon can cost. */
  function cheapest(count: number, roster: Roster): number {
    let [sum, found] = [0, 0];
    for (const m of byPrice) {
      if (found >= count) break;
      if (taken.has(m.id) || roster.mons.some(({ id }) => id === m.id)) continue;
      sum += m.points ?? 0;
      found += 1;
    }
    return sum;
  }

  const captainPointsOf = ({ mons, captains }: Roster) =>
    mons.reduce((sum, m) => sum + (captains.includes(m.id) ? (m.teraPoints ?? 0) : 0), 0);

  function tally(roster: Roster): Tally {
    const captainPoints = captainPointsOf(roster);
    if (pointBudget === null) return { pointsLeft: null, mostForNext: null, captainPoints };
    const spent = roster.mons.reduce((sum, m) => sum + costOf(m, roster.captains), 0);
    const pointsLeft = pointBudget - spent;
    const after = rosterSize - roster.mons.length - 1;
    return { pointsLeft, mostForNext: pointsLeft - cheapest(after, roster), captainPoints };
  }

  function unlisted(mon: DraftMon): Refusal | null {
    if (pointBudget === null) return null;
    if (mon.banned) return { code: "not-draftable", message: "banned this season" };
    if (mon.points === null) return { code: "not-draftable", message: "no point value" };
    return null;
  }

  function otherForme(mon: DraftMon, others: readonly DraftMon[]): Refusal | null {
    const other = others.find((m) => m.species === mon.species && m.id !== mon.id);
    return other
      ? { code: "same-species", message: `another forme of ${other.name}, which you have` }
      : null;
  }

  function captainLimits(roster: Roster): Refusal | null {
    if (roster.captains.length > teraCaptains) {
      return { code: "too-many-captains", message: `you can have ${teraCaptains} Tera Captains` };
    }
    const never = roster.mons.find((m) => roster.captains.includes(m.id) && m.teraPoints === null);
    if (never) {
      return { code: "cannot-be-captain", message: `${never.name} can't be a Tera Captain` };
    }
    const cost = captainPointsOf(roster);
    return cost > teraBudget
      ? {
          code: "captains-over-budget",
          message: `your Tera Captains would cost ${cost} together, and the limit is ${teraBudget}`,
        }
      : null;
  }

  /** Why this Pokémon can't join this Roster, or null if it can. */
  function whyNotPick(roster: Roster, mon: DraftMon, asCaptain = false): Refusal | null {
    if (taken.has(mon.id) || roster.mons.some((m) => m.id === mon.id)) {
      return { code: "taken", message: "already on a roster" };
    }
    const refused = unlisted(mon) ?? otherForme(mon, roster.mons);
    if (refused) return refused;
    if (roster.mons.length >= rosterSize) {
      return { code: "roster-full", message: `you have all ${rosterSize} Pokémon` };
    }
    if (asCaptain && mon.teraPoints === null) {
      return { code: "cannot-be-captain", message: `${mon.name} can't be a Tera Captain` };
    }
    const cost = (asCaptain ? mon.teraPoints : mon.points) ?? 0;
    const { pointsLeft, mostForNext } = tally(roster);
    if (pointsLeft !== null && cost > pointsLeft) {
      return { code: "over-budget", message: `costs ${cost}, and you have ${pointsLeft} left` };
    }
    if (mostForNext !== null && cost > mostForNext) {
      return {
        code: "cannot-fill-roster",
        message: `costs ${cost}, and you can spend ${Math.max(0, mostForNext)} and still fill your roster`,
      };
    }
    return asCaptain
      ? captainLimits({ mons: [...roster.mons, mon], captains: [...roster.captains, mon.id] })
      : null;
  }

  return {
    limits,
    tally,
    whyNotPick,

    /** How this Pokémon can join: some fit only at a lower captain price. */
    waysToPick(roster: Roster, mon: DraftMon): { refused: Refusal | null; captainOnly: boolean } {
      const refused = whyNotPick(roster, mon);
      const cheaper = mon.teraPoints !== null && mon.teraPoints < (mon.points ?? 0);
      const captainOnly = refused !== null && cheaper && !whyNotPick(roster, mon, true);
      return { refused: captainOnly ? null : refused, captainOnly };
    },

    /** Why a Pokémon on this Roster can't become a Tera Captain, or null if it can. */
    whyNotCaptain(roster: Roster, mon: DraftMon): Refusal | null {
      const without = {
        mons: roster.mons.filter((m) => m.id !== mon.id),
        captains: roster.captains.filter((id) => id !== mon.id),
      };
      return whyNotPick(without, mon, true);
    },

    /** Why a full Roster can't have the Tera Captains it names, or null if it can. */
    whyNotCaptains(roster: Roster): Refusal | null {
      if (roster.captains.some((id) => !roster.mons.some((m) => m.id === id))) {
        return { code: "not-on-roster", message: "Tera Captains have to be on your roster" };
      }
      const refused = captainLimits(roster);
      if (refused) return refused;
      const { pointsLeft } = tally(roster);
      return pointsLeft !== null && pointsLeft < 0
        ? { code: "roster-over-budget", message: `your roster would be ${-pointsLeft} over budget` }
        : null;
    },

    /** The Roster without the one it drops: a Tera Captain leaves that place open. */
    dropping: (roster: Roster, dropId: string): Roster => ({
      mons: roster.mons.filter((m) => m.id !== dropId),
      captains: roster.captains.filter((id) => id !== dropId),
    }),

    /** Why a Free Agent can't take that one's place, or null if it can. */
    whyNotTrade(roster: Roster, dropId: string, mon: DraftMon): Refusal | null {
      const kept = this.dropping(roster, dropId);
      if (kept.mons.length === roster.mons.length) {
        return { code: "not-on-roster", message: "the one you drop has to be on your roster" };
      }
      const refused = unlisted(mon);
      if (refused) return refused;
      if (taken.has(mon.id) || roster.mons.some((m) => m.id === mon.id)) {
        return { code: "taken", message: "already on a roster" };
      }
      const forme = otherForme(mon, kept.mons);
      if (forme) return forme;
      const { pointsLeft } = tally(kept);
      const cost = mon.points ?? 0;
      return pointsLeft !== null && cost > pointsLeft
        ? { code: "over-budget", message: `costs ${cost}, and you'd have ${pointsLeft} to spend` }
        : null;
    },

    /** Everything wrong with a Roster as it stands. A plan can stop being allowed after it was
     * saved, when an Admin changes the rules or the prices. */
    problems(roster: Roster): Problem[] {
      const found: Problem[] = roster.mons.flatMap((mon) => {
        const refused = unlisted(mon) ?? otherForme(mon, roster.mons);
        return refused ? [{ ids: [mon.id], message: refused.message }] : [];
      });
      const whole = (message: string) => found.push({ ids: [], message });
      if (roster.mons.length > rosterSize) {
        whole(`This has ${roster.mons.length} Pokémon, and a roster is ${rosterSize}.`);
      }
      const captains = captainLimits(roster);
      if (captains) whole(`Tera Captains: ${captains.message}.`);
      const { pointsLeft } = tally(roster);
      if (pointsLeft === null) return found;
      const missing = rosterSize - roster.mons.length;
      if (pointsLeft < 0) whole(`This is ${-pointsLeft} over budget.`);
      else if (cheapest(missing, roster) > pointsLeft) {
        whole(`${pointsLeft} left isn't enough for ${missing} more Pokémon.`);
      }
      return found;
    },
  };
}
