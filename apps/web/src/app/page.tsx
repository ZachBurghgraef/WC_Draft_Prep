import Link from "next/link";
import { NAV_ITEMS } from "@/components/site-nav";

export default function Home() {
  return (
    <div className="space-y-10">
      <section className="space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight">Draft league prep, in one place.</h1>
        <p className="max-w-2xl text-muted">
          Plan your draft, scout your weekly opponent, review replays, and learn the game through a
          Pokémon knowledge graph. Built on Pokémon Showdown&apos;s data and simulator.
        </p>
      </section>
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {NAV_ITEMS.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="rounded-lg border border-border bg-surface p-5 transition hover:border-accent/60 hover:bg-surface-2"
          >
            <h2 className="font-medium">{item.label}</h2>
            <p className="mt-1 text-sm text-muted">{item.blurb}</p>
          </Link>
        ))}
      </section>
    </div>
  );
}
