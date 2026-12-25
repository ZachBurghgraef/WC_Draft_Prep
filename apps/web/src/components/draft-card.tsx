import Link from "next/link";
import { LocalTime } from "@/components/local-time";
import type { DraftStatus, Pool } from "@/lib/season/types";

const STATUS: Record<DraftStatus, string> = {
  waiting: "Not started",
  live: "Drafting now",
  paused: "Paused",
  done: "Finished",
};

/** One Pool's Draft: when it is and who's in it. */
export function DraftCard({
  pool,
  mine,
  children,
}: {
  pool: Pool;
  mine: boolean;
  children?: React.ReactNode;
}) {
  return (
    <li
      className={`space-y-3 rounded-lg border bg-surface p-5 ${mine ? "border-accent" : "border-border"}`}
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-medium">
          {pool.name} draft{mine && <span className="text-accent"> (yours)</span>}
        </h2>
        <span className="text-sm text-muted">{STATUS[pool.draft_status]}</span>
      </div>
      {pool.draft_status !== "done" && (
        <p>{pool.draft_at ? <LocalTime iso={pool.draft_at} /> : "No time set yet"}</p>
      )}
      <p className="text-sm text-muted">
        {pool.order.length === 0
          ? "Nobody is in it yet."
          : `Coaches: ${pool.order.map((slot) => slot.coach_name ?? slot.label).join(", ")}`}
      </p>
      {children && <div className="flex flex-wrap gap-4 text-sm">{children}</div>}
    </li>
  );
}

export function DraftCardLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="text-accent underline">
      {children}
    </Link>
  );
}
