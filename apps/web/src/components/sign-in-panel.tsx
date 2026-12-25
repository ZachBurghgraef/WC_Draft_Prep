import type { ReactNode } from "react";

/** What a signed-out visitor sees, on Home and on the sign-in page. */
export function SignInPanel({ children }: { children: ReactNode }) {
  return (
    <section className="mx-auto max-w-md space-y-4">
      <h1 className="text-2xl font-semibold">Sign in</h1>
      <p className="text-sm text-muted">
        The league is invite-only. Coaches sign in with Discord. If you&apos;re new, open the invite
        link an admin sent you instead.
      </p>
      {children}
    </section>
  );
}
