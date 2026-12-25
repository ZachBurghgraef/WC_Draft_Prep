import { Explain } from "@/components/explain";
import { Sprite } from "@/components/sprite";
import { SIDES, type Side } from "@/components/team-label";
import { matchupOf, type Rosters } from "@/lib/prep/matchup";
import {
  HAZARDS,
  JOBS,
  REMOVAL,
  STATUS,
  supportRows,
  type Holder,
  type ToolGroup,
  type ToolRow,
} from "@/lib/prep/support-moves";
import { SectionHeading } from "./section-heading";

/** Kept for each pair of Rosters, because it only changes when one of them does. */
async function supportMoves(matchup: Rosters) {
  "use cache";
  const { format, you, opponent } = matchupOf(matchup);
  const rosters = { you: you.species, opponent: opponent.species };
  const withRows = (groups: readonly ToolGroup[]) =>
    Promise.all(
      groups.map(async ({ title, tools }) => ({
        title,
        rows: await supportRows(format, rosters, tools),
      })),
    );
  const [hazards, removal, status, jobs] = await Promise.all([
    supportRows(format, rosters, HAZARDS),
    supportRows(format, rosters, REMOVAL),
    withRows(STATUS),
    withRows(JOBS),
  ]);
  return { hazards, removal, status, jobs };
}

const CARD = "overflow-hidden rounded-xl border border-t-[3px] border-border bg-surface";

const STATUS_EDGES: Record<string, string> = {
  Burn: "border-t-[#d9653f]",
  Sleep: "border-t-[#7183c9]",
  Paralysis: "border-t-[#e0b13e]",
  "Poison / Toxic": "border-t-[#a45bc4]",
};

/** The words and color around each job's table. */
const JOB_LOOKS: Record<
  string,
  { eyebrow: string; note: string; column: string; edge: string } | undefined
> = {
  Pivoting: {
    eyebrow: "Momentum",
    note: "Ways to switch out and still keep the upper hand",
    column: "Pivoting tool",
    edge: "border-t-[#4a86b8]",
  },
  Setup: {
    eyebrow: "Snowballing",
    note: "Ways to raise stats. The answers are under Momentum control",
    column: "Setup tool",
    edge: "border-t-[#d9653f]",
  },
  "Momentum control": {
    eyebrow: "Stopping setup",
    note: "Ways to undo boosts, interrupt a plan or force a switch",
    column: "Control tool",
    edge: "border-t-[#e0b13e]",
  },
  "Screens and damage reduction": {
    eyebrow: "Taking less damage",
    note: "Protection for the whole team, and attacks that weaken the target",
    column: "Screen",
    edge: "border-t-[#7183c9]",
  },
  Trapping: {
    eyebrow: "No way out",
    note: "Moves and abilities that stop or punish a switch",
    column: "Trapping tool",
    edge: "border-t-[#b04f9a]",
  },
  Healing: {
    eyebrow: "Team recovery",
    note: "Ways to heal teammates. Moves that only heal the user aren't listed",
    column: "Healing tool",
    edge: "border-t-[#4f9e6c]",
  },
  "Speed control": {
    eyebrow: "Turn order",
    note: "Ways to change who moves first",
    column: "Speed tool",
    edge: "border-t-[#4a86b8]",
  },
  "Major support moves": {
    eyebrow: "Utility",
    note: "Includes moves that only matter in doubles",
    column: "Support move",
    edge: "border-t-[#66758a]",
  },
};

/** Who on each Roster can do each support job, yours on the left and the opponent's on the right. */
export async function SupportMoves({ matchup }: { matchup: Rosters }) {
  const { hazards, removal, status, jobs } = await supportMoves(matchup);
  return (
    <div className="space-y-10 overflow-x-auto [&>section]:min-w-4xl">
      <section>
        <SectionHeading eyebrow="Entry hazards" title="Hazards and removal">
          Hover a move or a Pokémon to see more
        </SectionHeading>
        <div className="grid grid-cols-[minmax(0,1.5fr)_minmax(0,3fr)] gap-3">
          <article className={`${CARD} border-t-[#7fae3c]`}>
            <CardHeading tag="Field control" title="Removal" big />
            <Rows group="removal" rows={removal} middle="8rem" />
          </article>
          <div className="grid grid-cols-3 grid-rows-2 gap-3">
            {hazards.map((row) => (
              <article key={row.label} className={`${CARD} flex flex-col border-t-[#b9cf4a]`}>
                <CardHeading tag="Hazard" title={<RowName group="hazards" row={row} />} />
                <div className="grid flex-1 grid-cols-2 divide-x divide-border">
                  {(["you", "opponent"] as const).map((side) => (
                    <div key={side} className="space-y-1.5 p-2">
                      <p
                        className={`font-mono text-[0.6rem] font-medium uppercase ${SIDES[side].text}`}
                      >
                        {side === "you" ? "Yours" : "Opponent"}
                      </p>
                      <Holders side={side} holders={row[side]} />
                    </div>
                  ))}
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section>
        <SectionHeading eyebrow="Status" title="Status spreading">
          Attacks with only a small chance of a status aren&apos;t listed
        </SectionHeading>
        <div className="grid grid-cols-2 gap-3">
          {status.map(({ title, rows }) => (
            <article key={title} className={`${CARD} ${STATUS_EDGES[title] ?? ""}`}>
              <CardHeading tag="Status" title={title} big />
              <Rows group={title} rows={rows} middle="9.5rem" />
            </article>
          ))}
        </div>
      </section>

      {jobs.map(({ title, rows }) => {
        const look = JOB_LOOKS[title];
        return (
          <section key={title}>
            <SectionHeading eyebrow={look?.eyebrow ?? "Support"} title={title}>
              {look?.note}
            </SectionHeading>
            <div className={`${CARD} ${look?.edge ?? ""}`}>
              <div className="grid grid-cols-3 border-b border-border bg-surface-2 px-4 py-3 text-xs font-semibold">
                <span className={SIDES.you.text}>{SIDES.you.label}</span>
                <span className="text-center font-mono text-[0.65rem] font-medium text-muted uppercase">
                  {look?.column}
                </span>
                <span className={`text-right ${SIDES.opponent.text}`}>{SIDES.opponent.label}</span>
              </div>
              <Rows group={title} rows={rows} middle="13rem" />
            </div>
          </section>
        );
      })}
    </div>
  );
}

function CardHeading({
  tag,
  title,
  big = false,
}: {
  tag: string;
  title: React.ReactNode;
  big?: boolean;
}) {
  return (
    <header className="border-b border-border bg-surface-2 px-3.5 py-3">
      <p className="font-mono text-[0.6rem] text-muted uppercase">{tag}</p>
      <h3 className={`font-bold ${big ? "text-base" : "text-sm"}`}>{title}</h3>
    </header>
  );
}

/** A row for each tool, with its name in a middle column of the given width. */
function Rows({ group, rows, middle }: { group: string; rows: ToolRow[]; middle: string }) {
  return (
    <ul className="divide-y divide-border" aria-label={group}>
      {rows.map((row) => (
        <li
          key={row.label}
          className="grid min-h-14 divide-x divide-border"
          style={{ gridTemplateColumns: `minmax(0,1fr) ${middle} minmax(0,1fr)` }}
        >
          <div className="flex items-center justify-end px-3 py-2">
            <Holders side="you" holders={row.you} toRight />
          </div>
          <div className="flex flex-col items-center justify-center px-2 py-1.5 text-center">
            {row.tag && (
              <span className="font-mono text-[0.6rem] leading-tight text-muted uppercase">
                {row.tag}
              </span>
            )}
            <span className="text-xs font-bold">
              <RowName group={group} row={row} />
            </span>
          </div>
          <div className="flex items-center px-3 py-2">
            <Holders side="opponent" holders={row.opponent} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function RowName({ group, row }: { group: string; row: ToolRow }) {
  const id = `support-${group}-${row.label}`.toLowerCase().replaceAll(/[^a-z0-9]+/g, "-");
  return (
    <Explain id={id} term={row.label} quiet>
      {row.about}
    </Explain>
  );
}

function Holders({
  side,
  holders,
  toRight = false,
}: {
  side: Side;
  holders: Holder[];
  toRight?: boolean;
}) {
  if (holders.length === 0) {
    return (
      <span className="text-muted">
        <span aria-hidden>–</span>
        <span className="sr-only">{SIDES[side].label}: nobody</span>
      </span>
    );
  }
  return (
    <ul
      aria-label={SIDES[side].label}
      className={`flex flex-wrap gap-1 ${toRight ? "justify-end" : ""}`}
    >
      {holders.map(({ name, sprite, using }) => {
        const text = `${name}: ${using.join(", ")}`;
        return (
          <li
            key={name}
            title={text}
            className={`grid size-10 place-items-center rounded-lg border ${SIDES[side].tile}`}
          >
            <Sprite id={sprite} size={34} />
            <span className="sr-only">{text}</span>
          </li>
        );
      })}
    </ul>
  );
}
