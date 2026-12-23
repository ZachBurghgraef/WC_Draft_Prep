import { Suspense } from "react";
import { requireCoach } from "@/lib/access/session";

// Every page in this group is for signed-in Coaches only (ADR 0007). The proxy already sent
// visitors without a session cookie to sign-in; here the API confirms the session is real
// before any of the page is sent.
export default function LeagueLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Checking your sign-in…</p>}>
      <SignedIn>{children}</SignedIn>
    </Suspense>
  );
}

async function SignedIn({ children }: { children: React.ReactNode }) {
  await requireCoach();
  return children;
}
