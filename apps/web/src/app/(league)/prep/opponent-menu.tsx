"use client";

import { usePathname, useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";

/** Switches the page to another opponent. Teras in the address go, because they were for this one. */
export function OpponentMenu({
  chosen,
  options,
}: {
  chosen: number;
  options: readonly { slotId: number; name: string }[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [shown, show] = useOptimistic(chosen);
  return (
    <>
      <select
        aria-label="Opponent"
        value={shown}
        onChange={(event) => {
          const slotId = Number(event.target.value);
          startTransition(() => {
            show(slotId);
            router.push(`${pathname}?vs=${slotId}`, { scroll: false });
          });
        }}
        className="h-8 rounded-md border border-border bg-surface-2 px-2 font-medium text-foreground"
      >
        {options.map(({ slotId, name }) => (
          <option key={slotId} value={slotId}>
            {name}
          </option>
        ))}
      </select>
      <span role="status" className="text-xs text-muted">
        {pending && "Loading their roster…"}
      </span>
    </>
  );
}
