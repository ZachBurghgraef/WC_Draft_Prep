import { PrepTabs } from "./tabs";

export default function PrepLayout({ children }: LayoutProps<"/prep">) {
  return (
    <section className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold">Prep Sheet</h1>
        <p className="text-sm text-muted">
          These are sample rosters. Once your league has drafted, this page will show your team and
          this week&apos;s opponent.
        </p>
      </header>
      <PrepTabs />
      {children}
    </section>
  );
}
