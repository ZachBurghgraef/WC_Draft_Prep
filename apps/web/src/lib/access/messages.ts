// Plain-language text for the API's refusal codes and the sign-in flow's own errors.
const MESSAGES: Record<string, string> = {
  "needs-invite":
    "There's no account for that Discord user yet. Accounts are created from an invite link: ask a league admin for one.",
  "invite-used": "That invite link has already been used. Ask a league admin for a new one.",
  "invite-expired": "That invite link has expired. Ask a league admin for a new one.",
  "invite-revoked": "That invite link was replaced or cancelled. Ask a league admin for a new one.",
  "unknown-invite": "That invite link isn't valid. Check you copied all of it.",
  "slot-claimed": "That league slot already has a coach.",
  "already-in-league": "Your Discord account already holds a slot in this league.",
  "discord-refused": "Discord didn't confirm the sign-in. Try again.",
  "discord-cancelled": "Sign-in was cancelled.",
  "state-mismatch": "That sign-in attempt expired or came from another tab. Try again.",
  "not-configured": "Discord sign-in isn't set up on this server yet.",
  "api-unavailable": "The league server didn't answer. Try again in a minute.",
};

export function accessMessage(code: string | null | undefined): string | null {
  if (!code) return null;
  return MESSAGES[code] ?? "Something went wrong signing in. Try again.";
}
