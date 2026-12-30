import type { Metadata } from "next";
import { Suspense } from "react";
import { DiscordButton } from "@/components/discord-button";
import { LocalTime } from "@/components/local-time";
import { api, ApiError, type InvitePreview } from "@/lib/access/api";
import { accessMessage } from "@/lib/access/messages";

export const metadata: Metadata = { title: "Join the league", robots: { index: false } };

export default function InvitePage({ params, searchParams }: PageProps<"/invite/[token]">) {
  return (
    <section className="mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-semibold">You&apos;re invited</h1>
      <Suspense fallback={<p className="text-sm text-muted">Checking your invite…</p>}>
        <Invite params={params} searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function Invite({ params, searchParams }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  const { error } = await searchParams;
  let invite: InvitePreview | null = null;
  try {
    invite = await api<InvitePreview>(`/invites/${encodeURIComponent(token)}`);
  } catch (err) {
    if (!(err instanceof ApiError) || err.status !== 404) throw err;
  }
  if (!invite) return <Problem text={accessMessage("unknown-invite")} />;
  if (invite.status !== "valid") return <Problem text={accessMessage(`invite-${invite.status}`)} />;
  const problem = accessMessage(typeof error === "string" ? error : null);
  return (
    <div className="space-y-4">
      <p className="text-muted">
        This link gives you the <strong className="text-foreground">{invite.slot_label}</strong>{" "}
        slot in <strong className="text-foreground">{invite.league_name}</strong>. Sign in with
        Discord to claim it. The link works once and expires{" "}
        <LocalTime iso={invite.expires_at} show="day" />.
      </p>
      {problem && <Problem text={problem} />}
      <DiscordButton href={`/auth/discord/start?invite=${encodeURIComponent(token)}`} />
    </div>
  );
}

function Problem({ text }: { text: string | null }) {
  return (
    <p role="alert" className="rounded-control border border-bad/40 bg-bad/10 p-3 text-sm">
      {text}
    </p>
  );
}
