export function Card({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="card min-w-0 space-y-3 bg-surface p-4">
      <header className="space-y-1">
        <h2 className="font-semibold">{title}</h2>
        {intro && <p className="text-sm text-muted">{intro}</p>}
      </header>
      {children}
    </section>
  );
}
