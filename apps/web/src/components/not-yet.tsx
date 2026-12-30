/** A part of a page that has its place but no data yet. Says so, rather than showing made-up data. */
export function NotYet({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="card border-dashed bg-surface p-5">
      <h2 className="font-medium">
        {title} <span className="text-sm font-normal text-muted">(to come)</span>
      </h2>
      <p className="mt-1 text-sm text-muted">{children}</p>
    </section>
  );
}
