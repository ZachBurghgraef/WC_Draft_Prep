// A plain link, not a client-side navigation: the route redirects to Discord.
export function DiscordButton({ href }: { href: string }) {
  return (
    <a
      href={href}
      className="inline-flex items-center gap-2 rounded-md bg-[#5865f2] px-4 py-2 font-medium text-white hover:bg-[#4752c4]"
    >
      Sign in with Discord
    </a>
  );
}
