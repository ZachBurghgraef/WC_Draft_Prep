import "server-only";
import { Battle, Dex, extractChannelMessages, type ID } from "@pkmn/sim";
import type { GameFormat, StatId } from "@/lib/format";
import { speedRow, type SpeedRow } from "@/lib/speed";
import type {
  Lesson,
  LessonOption,
  LessonPokemon,
  PlayableLesson,
  PlayableOption,
  ReplayStep,
} from "./types";

const STATS: readonly StatId[] = ["hp", "atk", "def", "spa", "spd", "spe"];
const SEEDS_TO_TRY = 200;

/** Lines that mean luck, not the choice, decided what happened. */
const LUCK = /^\|(-crit|-miss|cant\|[^|]*\|(flinch|par|frz))/;

/** A full Set, with plain defaults for whatever the lesson leaves out. */
export function toSet(pokemon: LessonPokemon, gen: number) {
  const dex = Dex.forGen(gen);
  const species = dex.species.get(pokemon.species);
  if (!species.exists) throw new Error(`Unknown Pokémon ${pokemon.species}`);
  const moves = pokemon.moves.map((name) => {
    const move = dex.moves.get(name);
    if (!move.exists) throw new Error(`Unknown move ${name}`);
    return move.id;
  });
  if (pokemon.item && !dex.items.get(pokemon.item).exists) {
    throw new Error(`Unknown item ${pokemon.item}`);
  }
  // The validator asks for at least one EV, so Pokémon that only sit on the bench get a few.
  const evs: NonNullable<LessonPokemon["evs"]> = pokemon.evs ?? { hp: 4 };
  return {
    name: species.name,
    species: species.name,
    item: pokemon.item ?? "",
    ability: pokemon.ability ?? species.abilities[0],
    moves,
    nature: pokemon.nature ?? "Serious",
    // Same gender every time, so a replay doesn't change between options.
    gender: species.gender || "M",
    evs: Object.fromEntries(STATS.map((s) => [s, evs[s] ?? 0])) as Record<StatId, number>,
    ivs: Object.fromEntries(STATS.map((s) => [s, 31])) as Record<StatId, number>,
    level: 100,
    teraType: pokemon.teraType,
  };
}

/** Both teams for one option, with its item or team swaps applied. */
export function teamsFor(lesson: Lesson, option: LessonOption) {
  const you = (option.you ?? lesson.you).map((p, i) => (i === 0 ? { ...p, ...option.lead } : p));
  return { you, foe: option.foe ?? lesson.foe };
}

export type OptionRun = { opening: string[]; turns: string[][]; hadLuck: boolean };

/** Play one option with one random seed. */
export function runOption(
  lesson: Lesson,
  option: LessonOption,
  format: GameFormat,
  seed: number,
): OptionRun {
  const { you, foe } = teamsFor(lesson, option);

  const battle = new Battle({
    formatid: `gen${format.gen}customgame` as ID,
    format: {
      ...Dex.forGen(format.gen).formats.get(`gen${format.gen}customgame`),
      name: "Learn",
      // No team preview, and their health shows as a percentage, as in a real Battle.
      ruleset: ["HP Percentage Mod"],
      debug: false,
      onBegin() {
        [you, foe].forEach((team, side) => {
          team.forEach((p, i) => {
            const pokemon = this.sides[side]?.pokemon[i];
            if (pokemon && p.health) pokemon.sethp(Math.ceil((pokemon.maxhp * p.health) / 100));
          });
        });
      },
    },
    seed: `${seed},${seed},${seed},${seed}`,
    p1: { name: "You", avatar: "1", team: you.map((p) => toSet(p, format.gen)) },
    p2: { name: "Opponent", avatar: "2", team: foe.map((p) => toSet(p, format.gen)) },
  });

  const source = battle.sides[1].active[0];
  if (!source) throw new Error(`${lesson.id}: nobody to battle`);
  if (lesson.field?.weather) battle.field.setWeather(lesson.field.weather, source);
  if (lesson.field?.terrain) battle.field.setTerrain(lesson.field.terrain, source);
  if (lesson.field?.stealthRock) battle.sides[0].addSideCondition("stealthrock", source);

  let read = 0;
  const readLog = () => {
    const lines = battle.log.slice(read);
    read = battle.log.length;
    // The learner's view: exact health for their own side only. Timestamps would differ per run.
    return extractChannelMessages(lines.join("\n"), [1])[1].filter(
      (line) => !line.startsWith("|t:|"),
    );
  };

  const opening = readLog();
  const turns: string[][] = [];
  for (const [i, turn] of option.turns.entries()) {
    for (const [side, choice] of [turn.you, turn.foe].entries()) {
      if (choice && !battle.sides[side]?.choose(choice)) {
        const reason = battle.sides[side]?.choice.error;
        throw new Error(
          `${lesson.id}/${option.id} turn ${i + 1}: can't choose "${choice}". ${reason}`,
        );
      }
    }
    if (!battle.allChoicesDone()) {
      throw new Error(`${lesson.id}/${option.id} turn ${i + 1}: a side still has to choose`);
    }
    battle.commitChoices();
    const log = readLog();
    turns.push(log);
    // Luck can end a battle early, so the rest of the script may not fit any more.
    if (log.some((line) => LUCK.test(line))) return { opening, turns, hadLuck: true };
  }
  return { opening, turns, hadLuck: false };
}

/** The speed chart's rows for an option: both leads, each with the Speed it has here. */
function speedsFor(lesson: Lesson, option: LessonOption, format: GameFormat): SpeedRow[] {
  const { you, foe } = teamsFor(lesson, option);
  const row = (side: SpeedRow["side"]) => (lead: LessonPokemon) => {
    const set = toSet(lead, format.gen);
    return speedRow(format, side, set.species, set);
  };
  return [...you.slice(0, 1).map(row("you")), ...foe.slice(0, 1).map(row("opponent"))];
}

/**
 * Play an option the way it usually goes: the first seed with no critical hit, miss or flinch, so
 * the outcome comes from the choice. The tests check the lesson's claims over many seeds.
 */
function playOption(lesson: Lesson, option: LessonOption, format: GameFormat): PlayableOption {
  for (let seed = 1; seed <= SEEDS_TO_TRY; seed++) {
    const run = runOption(lesson, option, format, seed);
    if (run.hadLuck) continue;
    const steps: ReplayStep[] = option.turns.map((turn, i) => ({
      log: run.turns[i] ?? [],
      note: turn.note,
    }));
    return {
      id: option.id,
      label: option.label,
      best: option.best ?? false,
      why: option.why,
      opening: run.opening,
      steps,
      ...(lesson.speedChart && { speeds: speedsFor(lesson, option, format) }),
    };
  }
  throw new Error(`${lesson.id}/${option.id}: no run without luck in ${SEEDS_TO_TRY} tries`);
}

/** Everything the page needs to play a lesson, with no simulator in the browser. */
export function playLesson(lesson: Lesson, format: GameFormat): PlayableLesson {
  return {
    id: lesson.id,
    title: lesson.title,
    situation: lesson.situation,
    question: lesson.question,
    takeaway: lesson.takeaway,
    mistake: lesson.mistake,
    options: lesson.options.map((option) => playOption(lesson, option, format)),
  };
}
