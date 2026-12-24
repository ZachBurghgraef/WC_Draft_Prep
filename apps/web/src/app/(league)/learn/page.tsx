import type { Metadata } from "next";
import Link from "next/link";
import { LESSON_GROUPS, LESSONS } from "@/lib/learn";

export const metadata: Metadata = { title: "Learn" };

export default function LearnPage() {
  return (
    <section className="space-y-8">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold">Learn</h1>
        <p className="max-w-2xl text-sm text-muted">
          Each lesson is one short battle. Watch the mistake, rewind, then play it better yourself.
          Take them in any order.
        </p>
      </header>
      {LESSON_GROUPS.map((group) => (
        <section key={group.id} className="space-y-3">
          <div>
            <h2 className="font-medium">{group.title}</h2>
            <p className="text-sm text-muted">{group.blurb}</p>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {LESSONS.filter((lesson) => lesson.group === group.id).map((lesson) => (
              <li key={lesson.id}>
                <Link
                  href={`/learn/${lesson.id}`}
                  className="block h-full rounded-lg border border-border bg-surface p-4 transition hover:border-accent/60 hover:bg-surface-2"
                >
                  <h3 className="text-sm font-medium">{lesson.title}</h3>
                  <p className="mt-1 text-sm text-muted">{lesson.summary}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </section>
  );
}
