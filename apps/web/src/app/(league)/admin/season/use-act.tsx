"use client";

import { useState, useTransition, type ReactNode } from "react";

/** Runs a setup action and shows what the API said if it refused. */
export function useAct(): {
  run: (action: () => Promise<string | null>) => void;
  pending: boolean;
  problem: ReactNode;
} {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return {
    run: (action) => start(async () => setError(await action())),
    pending,
    problem: error && (
      <p role="alert" className="text-sm text-red-400">
        {error}
      </p>
    ),
  };
}
