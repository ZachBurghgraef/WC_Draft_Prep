import type { Metadata } from "next";
import { Suspense } from "react";
import { requireCoach } from "@/lib/access/session";
import { ConfirmButton } from "@/components/confirm-button";
import { deleteAccount } from "./actions";
import { LookPicker } from "@/themes/look-picker";
import { ShowdownNameForm } from "./showdown-name-form";

export const metadata: Metadata = { title: "Account" };

export default function AccountPage() {
  return (
    <section className="max-w-xl space-y-6">
      <h1 className="text-2xl font-semibold">Account</h1>
      <Suspense>
        <AccountDetails />
      </Suspense>
    </section>
  );
}

async function AccountDetails() {
  const coach = await requireCoach();
  return (
    <>
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
        <dt className="text-muted">Discord</dt>
        <dd>
          {coach.display_name} <span className="text-muted">(@{coach.discord_username})</span>
        </dd>
        <dt className="text-muted">Leagues</dt>
        <dd>
          {coach.slots.map((s) => (
            <div key={s.id}>
              {s.league_name}: {s.label}
              {s.is_admin && <span className="ml-2 text-accent">Admin</span>}
            </div>
          ))}
        </dd>
      </dl>
      <div className="space-y-2">
        <h2 className="font-medium">Showdown username</h2>
        <p className="text-sm text-muted">
          The league&apos;s battle server only lets in the Showdown username linked here. It must be
          registered on Pokémon Showdown (have a password). To link it, you get a code to type on
          the battle server while logged in as that name.
        </p>
        <ShowdownNameForm current={coach.showdown_userid} pending={coach.pending_showdown_link} />
      </div>
      <div className="space-y-2">
        <h2 className="font-medium">How the site looks</h2>
        <p className="text-sm text-muted">Only you see this, and only in this browser.</p>
        <LookPicker />
      </div>
      <form action="/auth/sign-out" method="post">
        <button className="text-sm text-muted underline hover:text-foreground">Sign out</button>
      </form>
      <div className="space-y-2">
        <h2 className="font-medium">What the league knows about you</h2>
        <p className="text-sm text-muted">
          Your Discord name, the Showdown username you link, and a scrambled form of your Discord ID
          that only tells us it&apos;s you when you sign in again. We never see your email, messages
          or servers.
        </p>
        <ConfirmButton
          action={deleteAccount}
          label="Delete my account"
          warning="This deletes all of that and gives up your place in the league."
        />
      </div>
    </>
  );
}
