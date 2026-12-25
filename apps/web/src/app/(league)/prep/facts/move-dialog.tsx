"use client";

import { createContext, use, useEffect, useRef, useState } from "react";
import type { Side } from "@/components/team-label";
import { TypeBadge } from "@/components/type-badge";
import {
  MOVES_PER_SET,
  saveWeekSets,
  useWeekSets,
  withMove,
  withoutMove,
} from "@/lib/prep/week-sets";

/** The move a Coach clicked, and what to say about it. */
export type ClickedMove = {
  side: Side;
  pokemon: string;
  move: string;
  type: string;
  facts: readonly string[];
  /** A more accurate move of the same type, which can be added instead. */
  safer?: string;
};

const OpenMove = createContext<(clicked: ClickedMove) => void>(() => undefined);

/** Which matchup the Sets belong to. */
const Matchup = createContext("sample");

/** Lets every move inside it open one pop-up, which explains it and adds it to the week's Set. */
export function MoveDialogProvider({
  matchup,
  children,
}: {
  matchup: string;
  children: React.ReactNode;
}) {
  const [clicked, setClicked] = useState<ClickedMove | null>(null);
  return (
    <Matchup value={matchup}>
      <OpenMove value={setClicked}>
        {children}
        {clicked && (
          <MoveDialog
            clicked={clicked}
            onClose={() => {
              setClicked(null);
            }}
          />
        )}
      </OpenMove>
    </Matchup>
  );
}

/** A move's name. Clicking it opens the pop-up, and a check shows that it is in the Set. */
export function MoveButton({ clicked }: { clicked: ClickedMove }) {
  const open = use(OpenMove);
  const chosen = useIsChosen(clicked.side, clicked.pokemon, clicked.move);
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={() => {
        open(clicked);
      }}
      className="cursor-pointer underline decoration-transparent decoration-dotted underline-offset-4 hover:decoration-foreground"
    >
      {clicked.move}
      {chosen && (
        <span className="ml-1 text-[#a5dc95]" title="In this week's set">
          ✓<span className="sr-only"> in this week&apos;s set</span>
        </span>
      )}
    </button>
  );
}

function useIsChosen(side: Side, pokemon: string, move: string) {
  const sets = useWeekSets(use(Matchup));
  return side === "you" && (sets[pokemon] ?? []).includes(move);
}

function MoveDialog({ clicked, onClose }: { clicked: ClickedMove; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const { side, pokemon, move, type, facts } = clicked;
  return (
    <dialog
      ref={dialog}
      aria-label={`${pokemon}'s ${move}`}
      onClose={onClose}
      onClick={(event) => {
        // The dialog's own box is covered by its content, so this is a click outside it.
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
      className="m-auto w-full max-w-sm rounded-xl border border-border bg-surface text-foreground shadow-xl backdrop:bg-black/60"
    >
      <div className="space-y-4 p-5 text-sm">
        <header className="flex items-center gap-2">
          <TypeBadge type={type} className="w-10 text-xs" />
          <h3 className="text-base font-bold">{move}</h3>
          <span className="text-muted">{pokemon}</span>
          <button
            type="button"
            aria-label="Close"
            onClick={() => dialog.current?.close()}
            className="ml-auto rounded px-2 text-lg text-muted hover:bg-surface-2"
          >
            ×
          </button>
        </header>
        <div className="space-y-1">
          {facts.map((fact) => (
            <p key={fact}>{fact}</p>
          ))}
        </div>
        {side === "you" && <SetEditor clicked={clicked} />}
      </div>
    </dialog>
  );
}

function SetEditor({ clicked: { pokemon, move, safer } }: { clicked: ClickedMove }) {
  const matchup = use(Matchup);
  const moves = useWeekSets(matchup)[pokemon] ?? [];
  const [adding, setAdding] = useState<string | null>(null);
  const options = [move, ...(safer ? [safer] : [])].filter((option) => !moves.includes(option));
  const add = (option: string, replacing?: string) => {
    saveWeekSets(matchup, (sets) => withMove(sets, pokemon, option, replacing));
    setAdding(null);
  };
  return (
    <section className="space-y-3 border-t border-border pt-4">
      <h4 className="font-bold">{pokemon}&apos;s set this week</h4>
      {adding && <p>The set is full. Which move should {adding} replace?</p>}
      <ol className="space-y-1">
        {Array.from({ length: MOVES_PER_SET }, (_, i) => moves[i]).map((chosen, i) => (
          <li
            key={chosen ?? i}
            className="flex h-9 items-center justify-between rounded-md border border-border bg-surface-2 px-3"
          >
            {chosen ?? <span className="text-muted">Empty</span>}
            {chosen && (
              <button
                type="button"
                aria-label={`${adding ? "Replace" : "Remove"} ${chosen}`}
                onClick={() => {
                  if (adding) add(adding, chosen);
                  else saveWeekSets(matchup, (sets) => withoutMove(sets, pokemon, chosen));
                }}
                className={`text-xs hover:underline ${adding ? "font-bold text-accent" : "text-muted"}`}
              >
                {adding ? "Replace" : "Remove"}
              </button>
            )}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => {
              if (moves.length < MOVES_PER_SET) add(option);
              else setAdding(option);
            }}
            className="rounded-md border border-you/50 bg-you/20 px-3 py-1.5 font-bold hover:bg-you/30"
          >
            Add {option}
          </button>
        ))}
      </div>
      <p className="text-xs text-muted">Saved in this browser only, for now.</p>
    </section>
  );
}
