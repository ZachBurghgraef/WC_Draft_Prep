"use client";

import { useState, useTransition } from "react";

/** A step that can't be undone: the first press explains it, the second one does it. The action
 * answers an error to show, or null. */
export function ConfirmButton({
  action,
  label,
  warning,
  primary = false,
}: {
  action: () => Promise<string | null>;
  label: string;
  warning: string;
  /** The main step on its page, so it looks like one. */
  primary?: boolean;
}) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (!asking) {
    return (
      <button
        type="button"
        onClick={() => setAsking(true)}
        className={
          primary
            ? "rounded bg-accent px-4 py-1.5 text-sm font-medium text-background"
            : "text-sm text-muted underline hover:text-foreground"
        }
      >
        {label}
      </button>
    );
  }
  return (
    <div className="space-y-1 text-sm">
      <p>{warning} This can&apos;t be undone.</p>
      <div className="flex gap-3">
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const refused = await action();
              setError(refused);
              // The page may stay, and a second press would do it again.
              if (!refused) setAsking(false);
            })
          }
          className="text-red-400 underline disabled:opacity-50"
        >
          Yes, {label.charAt(0).toLowerCase() + label.slice(1)}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            setAsking(false);
            setError(null);
          }}
          className="text-muted underline disabled:opacity-50"
        >
          Cancel
        </button>
      </div>
      {error && (
        <p role="alert" className="text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}
