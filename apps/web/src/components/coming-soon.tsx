export function ComingSoon({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <div className="rounded-lg border border-dashed border-border bg-surface p-6 text-sm leading-6 text-muted">
        {children}
      </div>
    </section>
  );
}
