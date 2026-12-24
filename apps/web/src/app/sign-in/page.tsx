import type { Metadata } from "next";
import { Suspense } from "react";
import { DiscordButton } from "@/components/discord-button";
import { accessMessage } from "@/lib/access/messages";
import { safeNext } from "@/lib/access/routes";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  return (
    <section className="mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-semibold">Sign in</h1>
      <p className="text-sm text-muted">
        The league is invite-only. Coaches sign in with Discord. If you&apos;re new, open the invite
        link an admin sent you instead.
      </p>
      <Suspense>
        <SignInForm searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function SignInForm({ searchParams }: Pick<PageProps<"/sign-in">, "searchParams">) {
  const params = await searchParams;
  const error = accessMessage(typeof params.error === "string" ? params.error : null);
  const next = safeNext(typeof params.next === "string" ? params.next : null);
  return (
    <div className="space-y-4">
      {error && (
        <p role="alert" className="rounded border border-red-500/40 bg-red-500/10 p-3 text-sm">
          {error}
        </p>
      )}
      <DiscordButton href={`/auth/discord/start?next=${encodeURIComponent(next)}`} />
    </div>
  );
}
