import Link from "next/link";

const TABS = [
  { href: "/planner", label: "Planner" },
  { href: "/draft/room", label: "Draft Board" },
] as const;

/** Switches between planning a Draft and the live one (.scratch/site-structure/spec.md). */
export function DraftTabs({ current }: { current: (typeof TABS)[number]["href"] }) {
  return (
    <nav aria-label="Draft" className="flex gap-4 border-b border-border text-sm">
      {TABS.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={tab.href === current ? "page" : undefined}
          className={`-mb-px border-b-2 pb-2 ${
            tab.href === current
              ? "border-accent text-foreground"
              : "border-transparent text-muted hover:text-foreground"
          }`}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
