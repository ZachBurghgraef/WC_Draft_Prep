"""Saving Battles: which Match one belongs to, its result, and what each Pokémon did.

A Battle on the Battle Server and a replay from the main Showdown site go the same way. Saving one
decides its Match, in one step, so a Match never has a result without its stats.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import asdict, dataclass
from datetime import datetime
from typing import Any, Literal

from sqlalchemy import Connection, Engine, Row, insert, select, update

from wcd_api.access.store import Clock, coaches, showdown_id, slots, utc_now
from wcd_api.battles.logs import (
    SavedLogs,
    input_without_people,
    pack,
    player_names,
    unpack,
    without_people,
)
from wcd_api.battles.parse import ParsedBattle, read_battle
from wcd_api.battles.replays import PublicReplay
from wcd_api.battles.rosters import TeamMember, held_as, team_problems
from wcd_api.battles.tables import battle_logs, battle_stats, battles
from wcd_api.replays.timeline import Side, other
from wcd_api.schedule import deciding
from wcd_api.schedule.arrivals import note_arrival
from wcd_api.schedule.tables import matches, weeks
from wcd_api.season.format import FormatData, species_key
from wcd_api.season.store import Season, SeasonStore

COUNTS_STATS = ("battle", "admin")  # results that keep a Battle's stats; a Forfeit doesn't


class BattleError(Exception):
    """A refused Battle. `code` is stable; the message is written for the person."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


@dataclass(frozen=True)
class CoachRoster:
    now: frozenset[str]
    ever: frozenset[str]  # with everything traded away since the Draft
    tera_captains: frozenset[str]


@dataclass(frozen=True)
class TeamCheck:
    problems: list[str]
    may_tera: list[int]  # which of the Team, from 0


@dataclass(frozen=True)
class FoundMatch:
    match_id: int
    week_number: int
    season: Season
    slot_ids: dict[Side, int]


@dataclass(frozen=True)
class Report:
    """A finished Battle, as the Battle Server tells it."""

    room_id: str
    format_id: str
    names: Mapping[Side, str]
    teams: Mapping[Side, list[dict[str, Any]]]
    started_at: datetime
    ended_at: datetime
    spectator_view: str
    full_log: str
    input_log: str


@dataclass(frozen=True)
class SavedPokemon:
    slot_id: int | None
    species_id: str
    kos: int
    indirect_kos: int
    fainted: bool
    damage_dealt: int
    damage_taken: int
    switches_in: int
    absorbed: int
    healed: int
    statuses: int
    status_damage: int
    hazard_damage: int
    turns_lost: int
    revealed: dict[str, int]
    set: dict[str, Any] | None


@dataclass(frozen=True)
class SavedBattle:
    id: int
    source: Literal["battle-server", "showdown-replay"]
    source_id: str
    match_id: int | None
    p1_slot_id: int | None
    p2_slot_id: int | None
    started_at: datetime
    ended_at: datetime | None
    pokemon: tuple[SavedPokemon, ...]


@dataclass(frozen=True)
class SeasonTotals:
    slot_id: int | None
    species_id: str
    battles: int
    kos: int
    indirect_kos: int
    faints: int
    damage_dealt: int
    damage_taken: int
    switches_in: int
    absorbed: int
    healed: int
    statuses: int
    status_damage: int
    hazard_damage: int
    turns_lost: int


@dataclass(frozen=True)
class SavedBoost:
    """A move that raised its user's defenses, with both exact Sets."""

    battle_id: int
    slot_id: int | None
    species_id: str
    turn: int
    move: str
    user: dict[str, Any]
    foe: dict[str, Any]
    user_set: dict[str, Any]
    foe_set: dict[str, Any]


class BattleStore:
    def __init__(
        self,
        engine: Engine,
        seasons: SeasonStore,
        format_: FormatData,
        *,
        clock: Clock = utc_now,
    ) -> None:
        self._engine = engine
        self._seasons = seasons
        self._format = format_
        self._now = clock

    # --- What the Battle Server asks ------------------------------------------------------------

    def check_team(self, name: str, team: list[TeamMember]) -> TeamCheck:
        """Whether this Coach may bring this Team to a Match, and who on it may Terastallize."""
        playing = self._playing(name)
        if not playing:
            return TeamCheck(["You aren't in a pool this season."], [])
        # They may have logged in long before the Match Window.
        with self._engine.begin() as db:
            note_arrival(db, {slot_id for _, slot_id in playing}, self._now())
        checks = []
        for season, slot_id in playing:
            roster = self._roster(season, slot_id)
            if roster is None:
                continue
            listed = self._listed(season)
            bans = season.settings.battle_bans
            check = TeamCheck(
                team_problems(team, roster.now, bans, listed, self._format),
                [
                    i
                    for i, p in enumerate(team)
                    if held_as(p.species, roster.now, listed, self._format) in roster.tera_captains
                ],
            )
            if not check.problems:
                return check
            checks.append((season, check))
        if not checks:
            return TeamCheck(["Your pool's draft isn't finished."], [])
        season, closest = min(checks, key=lambda c: len(c[1].problems))
        if len(checks) > 1:
            which = f"This is compared with your {season.name} roster, the closest one."
            return TeamCheck([*closest.problems, which], closest.may_tera)
        return closest

    def find_match(
        self, names: Mapping[Side, str], teams: Mapping[Side, Sequence[str]] | None = None
    ) -> FoundMatch:
        """The Match these two would be playing: their first one still without a result, in the
        oldest Season that has one. Seasons can overlap, so the species they brought say which
        Season it is, if they're known."""
        playing = {side: self._playing(name) for side, name in names.items()}
        slot_in = {side: {s.id: slot for s, slot in found} for side, found in playing.items()}
        shared = [season for season, _ in playing["p1"] if season.id in slot_in["p2"]]
        if not shared:
            raise BattleError("not-a-match", "These two aren't playing in the same season.")
        with self._engine.connect() as db:
            left = [
                (season, m)
                for season in shared
                if (
                    m := deciding.next_between(
                        db, season, [slot_in[side][season.id] for side in slot_in], self._now()
                    )
                )
            ]
        if not left:
            raise BattleError(
                "not-a-match", "These two have no match left to play on the schedule."
            )
        from_ = [self._seasons_of(team, playing[side]) for side, team in (teams or {}).items()]
        for season, m in left:
            if all(season.id in ids for ids in from_):
                slots_ = {side: slot_in[side][season.id] for side in slot_in}
                return FoundMatch(m.id, m.number, season, slots_)
        raise BattleError(
            "wrong-season", "These two teams aren't both from a season with a match left to play."
        )

    def _seasons_of(self, team: Sequence[str], playing: list[tuple[Season, int]]) -> set[int]:
        """The Seasons whose Roster has this whole Team. If none does, it could be any: the Team was
        checked before the Battle, so it's us who can't place it."""
        if len(playing) == 1:
            return {playing[0][0].id}
        found = set()
        for season, slot_id in playing:
            roster = self._roster(season, slot_id)
            if roster is not None:
                listed = self._listed(season)
                if all(held_as(p, roster.ever, listed, self._format) for p in team):
                    found.add(season.id)
        return found or {season.id for season, _ in playing}

    def record(self, report: Report) -> int:
        """Save a Battle from the Battle Server and decide its Match. Telling us twice is fine."""
        source_id = f"{report.room_id}@{report.started_at.isoformat()}"
        with self._engine.connect() as db:
            known = db.execute(
                select(battles.c.id)
                .where(battles.c.source == "battle-server")
                .where(battles.c.source_id == source_id)
            ).scalar()
        if known is not None:
            return int(known)
        brought = {side: [p["species"] for p in team] for side, team in report.teams.items()}
        found = self.find_match(report.names, brought)
        parsed = _read(report.spectator_view)
        listed = self._listed(found.season)
        species: dict[tuple[Side, str], str] = {}
        for side, slot_id in found.slot_ids.items():
            roster = self._roster(found.season, slot_id)
            held = roster.ever if roster else frozenset()
            for p in parsed.pokemon:
                if p.side == side:
                    # The Team was checked beforehand, so one we can't place is kept as it is.
                    species[side, p.species] = held_as(
                        p.species, held, listed, self._format
                    ) or species_key(p.species)
        sets: dict[tuple[Side, str], dict[str, Any]] = {}
        for side, team in report.teams.items():
            for one in team:
                sets[side, self._base(one["species"], side, species)] = one
        with self._engine.begin() as db:
            deciding.hold(db, found.season, found.match_id, self._now(), as_admin=False)
            return self._save(
                db,
                found.season,
                found.match_id,
                found.slot_ids,
                parsed,
                species,
                sets,
                SavedLogs(
                    without_people(report.spectator_view),
                    without_people(report.full_log),
                    input_without_people(report.input_log),
                ),
                replace=False,
                source="battle-server",
                source_id=source_id,
                format_id=report.format_id,
                started_at=report.started_at,
                ended_at=report.ended_at,
            )

    # --- Replays --------------------------------------------------------------------------------

    def attach_replay(
        self, season: Season, match_id: int, slot_id: int, *, replay: PublicReplay, is_admin: bool
    ) -> int:
        """Decide a Match with a replay from the main Showdown site."""
        self.check_may_attach(season, match_id, slot_id, is_admin=is_admin)
        parsed = _read(replay.log)
        with self._engine.connect() as db:
            match = db.execute(select(matches).where(matches.c.id == match_id)).one()
        side_of, species = self._sides(season, (match.slot_a_id, match.slot_b_id), parsed, replay)
        with self._engine.begin() as db:
            self._may_attach(
                deciding.hold(db, season, match_id, self._now(), as_admin=is_admin),
                slot_id,
                is_admin=is_admin,
            )
            used = db.execute(
                select(battles)
                .where(battles.c.league_id == season.league_id)
                .where(battles.c.source == "showdown-replay")
                .where(battles.c.source_id == replay.id)
            ).first()
            if used is not None:
                if used.match_id not in (None, match_id):
                    raise BattleError("replay-used", "That replay is already another match's.")
                _delete(db, used.id)  # nothing is lost: it's saved again below
            return self._save(
                db,
                season,
                match_id,
                side_of,
                parsed,
                species,
                {},
                SavedLogs(without_people(replay.log)),
                replace=is_admin,
                source="showdown-replay",
                source_id=replay.id,
                format_id=replay.format_id,
                started_at=replay.uploaded_at,
                ended_at=replay.uploaded_at,
            )

    def check_may_attach(
        self, season: Season, match_id: int, slot_id: int, *, is_admin: bool
    ) -> None:
        with self._engine.connect() as db:
            match = deciding.look_up(db, season, match_id, self._now(), as_admin=is_admin)
        self._may_attach(match, slot_id, is_admin=is_admin)

    @staticmethod
    def _may_attach(match: Row[Any], slot_id: int, *, is_admin: bool) -> None:
        if is_admin:
            return
        if slot_id not in (match.slot_a_id, match.slot_b_id):
            raise BattleError("not-your-match", "Only the two coaches or an admin can do that.")
        deciding.refuse_decided(match)

    def _sides(
        self, season: Season, pair: tuple[int, int], parsed: ParsedBattle, replay: PublicReplay
    ) -> tuple[dict[Side, int], dict[tuple[Side, str], str]]:
        """Which Coach was which player, by whose Roster each Team came from."""
        listed = self._listed(season)
        rosters = {slot: self._roster(season, slot) for slot in pair}
        fits = []
        fewest: list[str] | None = None
        for a, b in (pair, pair[::-1]):
            slot_of: dict[Side, int] = {"p1": a, "p2": b}
            species, strangers = {}, []
            for p in parsed.pokemon:
                roster = rosters[slot_of[p.side]]
                held = held_as(
                    p.species, roster.ever if roster else frozenset(), listed, self._format
                )
                if held is None:
                    strangers.append(p.species)
                else:
                    species[p.side, p.species] = held
            if not strangers:
                fits.append((slot_of, species))
            elif fewest is None or len(strangers) < len(fewest):
                fewest = strangers
        if len(fits) == 1:
            return fits[0]
        if not fits:
            first, more = ", ".join((fewest or [])[:3]), len(fewest or []) - 3
            raise BattleError(
                "wrong-teams",
                f"The teams in that replay don't match these two rosters, because of {first}"
                f"{f' and {more} more' if more > 0 else ''}.",
            )
        linked = self._linked_names(pair)
        names = {(side, showdown_id(name)) for name, side in player_names(replay.log).items()}
        for slot_of, species in fits:
            if any((side, linked.get(slot)) in names for side, slot in slot_of.items()):
                return slot_of, species
        raise BattleError(
            "which-side",
            "Both teams fit both rosters, and neither player's Showdown name is linked here.",
        )

    # --- Reading --------------------------------------------------------------------------------

    def battle(self, league_id: int, battle_id: int) -> SavedBattle:
        with self._engine.connect() as db:
            b = db.execute(
                select(battles)
                .where(battles.c.id == battle_id)
                .where(battles.c.league_id == league_id)
            ).first()
            if b is None:
                raise BattleError("unknown-battle", "No such battle.")
            rows = db.execute(
                select(battle_stats)
                .where(battle_stats.c.battle_id == battle_id)
                .order_by(battle_stats.c.side, battle_stats.c.species_id)
            ).all()
        slot_of = {"p1": b.p1_slot_id, "p2": b.p2_slot_id}
        return SavedBattle(
            id=b.id,
            source=b.source,
            source_id=b.source_id,
            match_id=b.match_id,
            p1_slot_id=b.p1_slot_id,
            p2_slot_id=b.p2_slot_id,
            started_at=b.started_at,
            ended_at=b.ended_at,
            pokemon=tuple(
                SavedPokemon(
                    slot_id=slot_of[r.side],
                    species_id=r.species_id,
                    kos=r.kos,
                    indirect_kos=r.indirect_kos,
                    fainted=r.fainted,
                    damage_dealt=r.damage_dealt,
                    damage_taken=r.damage_taken,
                    switches_in=r.switches_in,
                    absorbed=r.absorbed,
                    healed=r.healed,
                    statuses=r.statuses,
                    status_damage=r.status_damage,
                    hazard_damage=r.hazard_damage,
                    turns_lost=r.turns_lost,
                    revealed=r.revealed,
                    set=r.set,
                )
                for r in rows
            ),
        )

    def logs(self, battle_id: int) -> SavedLogs:
        with self._engine.connect() as db:
            row = db.execute(select(battle_logs).where(battle_logs.c.battle_id == battle_id)).one()
        view = unpack(row.spectator_view)
        assert view is not None  # the column can't be empty
        return SavedLogs(view, unpack(row.full_log), unpack(row.input_log))

    def season_totals(self, season_id: int) -> list[SeasonTotals]:
        """What each Pokémon did for each Coach, over the Season's Matches."""
        s = battle_stats.c
        with self._engine.connect() as db:
            rows = db.execute(
                select(
                    battles, *(c for c in s if c.name not in ("revealed", "set", "defense_boosts"))
                )
                .join(battles, battles.c.id == s.battle_id)
                .join(matches, matches.c.id == battles.c.match_id)
                .join(weeks, weeks.c.id == matches.c.week_id)
                .where(weeks.c.season_id == season_id)
                .where(matches.c.result.in_(COUNTS_STATS))
            ).all()
        together: dict[tuple[int | None, str], list[Row[Any]]] = {}
        for r in rows:
            slot = r.p1_slot_id if r.side == "p1" else r.p2_slot_id
            together.setdefault((slot, r.species_id), []).append(r)
        return [
            SeasonTotals(
                slot_id=slot,
                species_id=species,
                battles=len(all_),
                kos=sum(r.kos for r in all_),
                indirect_kos=sum(r.indirect_kos for r in all_),
                faints=sum(r.fainted for r in all_),
                damage_dealt=sum(r.damage_dealt for r in all_),
                damage_taken=sum(r.damage_taken for r in all_),
                switches_in=sum(r.switches_in for r in all_),
                absorbed=sum(r.absorbed for r in all_),
                healed=sum(r.healed for r in all_),
                statuses=sum(r.statuses for r in all_),
                status_damage=sum(r.status_damage for r in all_),
                hazard_damage=sum(r.hazard_damage for r in all_),
                turns_lost=sum(r.turns_lost for r in all_),
            )
            for (slot, species), all_ in together.items()
        ]

    def defense_boosts(self, season_id: int) -> list[SavedBoost]:
        """Every one in the Season's Matches on our own server. Replays don't show exact Sets."""
        s = battle_stats.c
        with self._engine.connect() as db:
            rows = db.execute(
                select(s.battle_id, s.side, s.species_id, s.defense_boosts, s.set)
                .add_columns(battles.c.p1_slot_id, battles.c.p2_slot_id)
                .join(battles, battles.c.id == s.battle_id)
                .join(matches, matches.c.id == battles.c.match_id)
                .join(weeks, weeks.c.id == matches.c.week_id)
                .where(weeks.c.season_id == season_id)
                .where(matches.c.result.in_(COUNTS_STATS))
                .where(s.set.is_not(None))
                .order_by(s.battle_id)
            ).all()
        sets = {(r.battle_id, r.side, r.species_id): r.set for r in rows}
        found = []
        for r in rows:
            for boost in r.defense_boosts or []:
                foe_set = sets.get((r.battle_id, other(r.side), boost["foe"]["species"]))
                if foe_set is not None:
                    found.append(
                        SavedBoost(
                            battle_id=r.battle_id,
                            slot_id=r.p1_slot_id if r.side == "p1" else r.p2_slot_id,
                            species_id=r.species_id,
                            user_set=r.set,
                            foe_set=foe_set,
                            **boost,
                        )
                    )
        return found

    # --- Helpers --------------------------------------------------------------------------------

    def _playing(self, name: str) -> list[tuple[Season, int]]:
        """The Seasons this Showdown name's Coach can play in, oldest first, with their Coach Slot:
        each League's current one, and any older one where they still have a Match left."""
        found = {}
        with self._engine.connect() as db:
            held = db.execute(
                select(slots.c.id, slots.c.league_id)
                .join(coaches, coaches.c.id == slots.c.coach_id)
                .where(coaches.c.showdown_userid == showdown_id(name))
            ).all()
            older = {slot.id: deciding.seasons_left(db, slot.id) for slot in held}
        for slot in held:
            current = self._seasons.current_season(slot.league_id)
            in_ = {s: self._seasons.season(s) for s in older[slot.id]}
            if current is not None:
                in_[current.id] = current
            for season in in_.values():
                if any(s.slot_id == slot.id for pool in season.pools for s in pool.order):
                    found[season.id] = (season, slot.id)
        return [found[id_] for id_ in sorted(found)]

    def _roster(self, season: Season, slot_id: int) -> CoachRoster | None:
        """None until their Pool's Draft is over."""
        pool = next((p for p in season.pools if slot_id in {s.slot_id for s in p.order}), None)
        if pool is None or pool.draft_status != "done":
            return None
        room = self._seasons.room(pool.id)
        assert room.draft is not None
        now = {p.species_id for p in room.rosters[slot_id]}
        drafted = {p.species_id for p in room.draft.rosters[slot_id]}
        added = {t.trade.added for t in self._seasons.trades(season) if t.trade.slot_id == slot_id}
        return CoachRoster(
            now=frozenset(now),
            ever=frozenset(now | drafted | added),
            tera_captains=frozenset(room.tera_captains.get(slot_id, ())),
        )

    def _listed(self, season: Season) -> frozenset[str]:
        """What the Tier List has a line for, banned ones too."""
        return frozenset(
            e.species_id
            for e in self._seasons.tier_list(season.id)
            if e.points is not None or e.banned
        )

    def _linked_names(self, slot_ids: tuple[int, ...]) -> dict[int, str]:
        with self._engine.connect() as db:
            rows = db.execute(
                select(slots.c.id, coaches.c.showdown_userid)
                .join(coaches, coaches.c.id == slots.c.coach_id)
                .where(slots.c.id.in_(slot_ids))
                .where(coaches.c.showdown_userid.is_not(None))
            )
            return {r.id: r.showdown_userid for r in rows}

    def _base(self, name: str, side: Side, placed: dict[tuple[Side, str], str]) -> str:
        """Where a Set's Pokémon ended up among the ones in the log, which can call it by the
        forme it took in battle."""
        if (side, name) in placed:
            return placed[side, name]
        numbers = self._format.dex_number
        number = numbers.get(species_key(name))
        return next(
            (
                id_
                for (s, shown), id_ in placed.items()
                if s == side
                and (
                    (number is not None and numbers.get(id_) == number)
                    or shown.startswith(f"{name}-")
                    or name.startswith(f"{shown}-")
                )
            ),
            species_key(name),
        )

    def _save(
        self,
        db: Connection,
        season: Season,
        match_id: int,
        slot_of: Mapping[Side, int],
        parsed: ParsedBattle,
        species: Mapping[tuple[Side, str], str],
        sets: Mapping[tuple[Side, str], dict[str, Any]],
        logs: SavedLogs,
        *,
        replace: bool,
        **about: Any,
    ) -> int:
        assert parsed.winner is not None  # `_read` refuses a tie
        # Whatever decided it before no longer does. It's kept, but belongs to no Match.
        db.execute(update(battles).where(battles.c.match_id == match_id).values(match_id=None))
        key = db.execute(
            insert(battles).values(
                league_id=season.league_id,
                match_id=match_id,
                p1_slot_id=slot_of["p1"],
                p2_slot_id=slot_of["p2"],
                **about,
            )
        ).inserted_primary_key
        assert key is not None
        battle_id = int(key[0])
        db.execute(
            insert(battle_stats),
            [
                {
                    "battle_id": battle_id,
                    "side": p.side,
                    "species_id": species[p.side, p.species],
                    "kos": p.kos,
                    "indirect_kos": p.indirect_kos,
                    "fainted": p.fainted,
                    "damage_dealt": p.damage_dealt,
                    "damage_taken": p.damage_taken,
                    "switches_in": p.switches_in,
                    "absorbed": p.absorbed,
                    "healed": p.healed,
                    "statuses": p.statuses,
                    "status_damage": p.status_damage,
                    "hazard_damage": p.hazard_damage,
                    "turns_lost": p.turns_lost,
                    "defense_boosts": [
                        {
                            "turn": b.turn,
                            "move": b.move,
                            "user": asdict(b.user),
                            "foe": {
                                **asdict(b.foe),
                                "species": species[other(p.side), b.foe.species],
                            },
                        }
                        for b in p.defense_boosts
                    ],
                    "revealed": p.revealed,
                    "set": sets.get((p.side, species[p.side, p.species])),
                }
                for p in parsed.pokemon
            ],
        )
        db.execute(
            insert(battle_logs).values(
                battle_id=battle_id,
                spectator_view=pack(logs.spectator_view),
                full_log=pack(logs.full_log),
                input_log=pack(logs.input_log),
            )
        )
        deciding.record_result(
            db,
            match_id,
            "battle",
            slot_of[parsed.winner],
            parsed.margin,
            self._now(),
            replace=replace,
        )
        return battle_id


def _read(log: str) -> ParsedBattle:
    try:
        parsed = read_battle(log)
    except ValueError:
        raise BattleError("not-a-battle", "That isn't a finished 1v1 battle.") from None
    if parsed.winner is None:
        raise BattleError("no-winner", "Nobody won that battle, so it can't decide a match.")
    return parsed


def _delete(db: Connection, battle_id: int) -> None:
    for table in (battle_logs, battle_stats):
        db.execute(table.delete().where(table.c.battle_id == battle_id))
    db.execute(battles.delete().where(battles.c.id == battle_id))
