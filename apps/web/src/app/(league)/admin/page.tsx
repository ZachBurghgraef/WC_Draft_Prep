import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ConfirmButton } from "@/components/confirm-button";
import { api, type Slot } from "@/lib/access/api";
import { adminLeagues, requireCoach, sessionToken } from "@/lib/access/session";
import { leagueSeason, seasonSchedule, unfinishedSeasons } from "@/lib/season/load";
import { MatchAlerts } from "../match-alerts";
import { addSlot, removeCoach } from "./actions";
import { InviteControls } from "./invite-controls";

export const metadata: Metadata = { title: "Admin" };

export default function AdminPage() {
  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold">Admin</h1>
      <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
        <Leagues />
      </Suspense>
    </section>
  );
}

async function Leagues() {
  const coach = await requireCoach();
  const leagues = adminLeagues(coach);
  if (leagues.length === 0) {
    return <p className="text-sm text-muted">Only league admins can see this page.</p>;
  }
  const token = await sessionToken();
  return leagues.map(async (adminSlot) => {
    const slots = await api<Slot[]>(`/admin/leagues/${adminSlot.league_id}/slots`, { token });
    return (
      <div key={adminSlot.league_id} className="space-y-4">
        <Alerts leagueId={adminSlot.league_id} />
        <p>
          <Link href="/admin/season" className="text-accent underline">
            Season setup
          </Link>{" "}
          <span className="text-sm text-muted">rules, pools, draft order and point values</span>
        </p>
        <p>
          <Link href="/admin/schedule" className="text-accent underline">
            Schedule
          </Link>{" "}
          <span className="text-sm text-muted">who plays whom each week</span>
        </p>
        <h2 className="text-lg font-medium">{adminSlot.league_name}: coach slots</h2>
        <p className="text-sm text-muted">
          Each slot is a place for one coach. Create an invite link for an empty slot and send it to
          that person; it works once, for 7 days, and signing in with Discord claims the slot.
        </p>
        <table className="w-full text-sm">
          <thead className="text-left text-muted">
            <tr>
              <th className="py-1">Slot</th>
              <th>Coach</th>
              <th>Invite</th>
            </tr>
          </thead>
          <tbody>
            {slots.map((s) => (
              <tr key={s.id} className="border-t border-border">
                <td className="py-2">
                  {s.label}
                  {s.is_admin && <span className="ml-2 text-accent">Admin</span>}
                </td>
                <td>{s.coach_name ?? <span className="text-muted">open</span>}</td>
                <td>
                  {s.coach_name ? (
                    <ConfirmButton
                      action={removeCoach.bind(null, s.id)}
                      label={`Remove ${s.coach_name}`}
                      warning="This opens the slot and deletes their account, unless they're in another league."
                    />
                  ) : (
                    <InviteControls slotId={s.id} label={s.label} />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <form action={addSlot.bind(null, adminSlot.league_id)} className="flex gap-2">
          <input
            name="label"
            aria-label="New slot name"
            placeholder="Slot name, e.g. Slot 5"
            maxLength={64}
            required
            className="rounded border border-border bg-surface px-3 py-1.5 text-sm"
          />
          <button className="rounded bg-accent px-3 py-1.5 text-sm font-medium text-background">
            Add slot
          </button>
        </form>
      </div>
    );
  });
}

async function Alerts({ leagueId }: { leagueId: number }) {
  const [current, older] = await Promise.all([leagueSeason(leagueId), unfinishedSeasons(leagueId)]);
  if (!current) return null;
  return [current, ...older].map(async (season) => {
    const { weeks } = await seasonSchedule(season);
    return <MatchAlerts key={season.id} season={season} weeks={weeks} older={season !== current} />;
  });
}
