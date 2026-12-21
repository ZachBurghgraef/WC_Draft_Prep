// Discord sign-in, the site's half: send the browser to Discord, then hand the code to the API,
// which swaps it with Discord for the user (the client secret lives only in the API).
// DISCORD_AUTHORIZE_URL points at the local stand-in until the real Discord app exists.

export const DISCORD_AUTHORIZE_URL = "https://discord.com/oauth2/authorize";

export function authorizeUrl(opts: {
  base?: string;
  clientId: string;
  redirectUri: string;
  state: string;
}): string {
  const url = new URL(opts.base ?? DISCORD_AUTHORIZE_URL);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", opts.clientId);
  url.searchParams.set("redirect_uri", opts.redirectUri);
  url.searchParams.set("scope", "identify");
  url.searchParams.set("state", opts.state);
  url.searchParams.set("prompt", "none");
  return url.toString();
}

/** What the sign-in start route keeps in a short-lived cookie until Discord sends the user back. */
export interface PendingSignIn {
  state: string;
  invite: string | null;
  next: string;
}

export function encodePending(p: PendingSignIn): string {
  return Buffer.from(JSON.stringify(p)).toString("base64url");
}

export function decodePending(raw: string | undefined): PendingSignIn | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(Buffer.from(raw, "base64url").toString()) as Partial<PendingSignIn>;
    if (typeof v.state !== "string" || typeof v.next !== "string") return null;
    return { state: v.state, invite: typeof v.invite === "string" ? v.invite : null, next: v.next };
  } catch {
    return null;
  }
}
