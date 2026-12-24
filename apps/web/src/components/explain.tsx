/** A term that explains itself: hover for the browser's tooltip, or tap to open the same words. */
export function Explain({ id, term, children }: { id: string; term: string; children: string }) {
  return (
    <>
      <button
        type="button"
        popoverTarget={id}
        title={children}
        className="cursor-help text-left underline decoration-border decoration-dotted underline-offset-4 hover:decoration-foreground"
      >
        {term}
      </button>
      <span
        id={id}
        popover="auto"
        className="m-auto max-w-xs rounded-md border border-border bg-surface-2 p-4 text-sm text-foreground shadow-xl"
      >
        <b className="block">{term}</b>
        {children}
      </span>
    </>
  );
}
