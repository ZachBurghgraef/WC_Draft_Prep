/** The heading above a section: a small colored line, the title, and a note at the far side. */
export function SectionHeading({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string;
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <header className="mb-3 flex items-end justify-between gap-6">
      <div>
        <p className="text-[0.65rem] font-bold tracking-widest text-accent uppercase">{eyebrow}</p>
        <h2 className="text-xl font-bold tracking-tight">{title}</h2>
      </div>
      <div className="text-xs text-muted">{children}</div>
    </header>
  );
}
