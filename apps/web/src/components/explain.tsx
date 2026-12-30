/** A term that explains itself: hover for the browser's tooltip, or tap to open the same words. */
export function Explain({
  id,
  term,
  children,
  quiet = false,
}: {
  id: string;
  term: string;
  children: string;
  /** Underline the term only on hover, for places where nearly every word explains itself. */
  quiet?: boolean;
}) {
  return (
    <>
      <button
        type="button"
        popoverTarget={id}
        title={children}
        className={`cursor-help underline decoration-dotted underline-offset-4 hover:decoration-foreground ${quiet ? "decoration-transparent" : "text-left decoration-border"}`}
      >
        {term}
      </button>
      <span
        id={id}
        popover="auto"
        className="m-auto max-w-xs rounded-tile border border-border bg-surface-2 p-4 text-left text-sm font-normal whitespace-pre-line text-foreground shadow-xl"
      >
        <b className="block">{term}</b>
        {children}
      </span>
    </>
  );
}
