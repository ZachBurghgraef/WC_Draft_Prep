// A plain link, not a client-side navigation: the route redirects to Discord.
export function DiscordButton({ href }: { href: string }) {
  return (
    <a
      href={href}
      className="inline-flex items-center gap-2 rounded-tile bg-discord px-4 py-2 font-medium text-on-discord hover:bg-discord-hover"
    >
      Sign in with Discord
    </a>
  );
}
