"use client";

import { useEffect, useState } from "react";
import type { DraftRoom } from "@/lib/season/types";

const RETRY_MS = 2000;

interface Live {
  room: DraftRoom;
  /** When the current turn ends, on this browser's clock. null while nothing is counting down. */
  endsAt: number | null;
  connected: boolean;
}

const endOf = (room: DraftRoom) =>
  room.status === "live" && room.seconds_left !== null
    ? Date.now() + room.seconds_left * 1000
    : null;

/** The draft room, kept up to date: each request waits on the server until something changes. */
export function useLiveRoom(initial: DraftRoom): Live {
  const [live, setLive] = useState<Live>({ room: initial, endsAt: null, connected: true });

  useEffect(() => {
    const stop = new AbortController();
    const stopped = () => stop.signal.aborted;
    let version = initial.version;

    async function listen() {
      let first = true;
      while (!stopped()) {
        try {
          // The first request asks for a version that never exists, so it answers at once and
          // starts the countdown from the server's time, not from when the page was made.
          const after = first ? -1 : version;
          const res = await fetch(`/draft/room/live?pool=${initial.pool_id}&after=${after}`, {
            signal: stop.signal,
            cache: "no-store",
          });
          if (!res.ok || res.redirected) throw new Error(`draft room answered ${res.status}`);
          const room = (await res.json()) as DraftRoom;
          version = room.version;
          first = false;
          setLive({ room, endsAt: endOf(room), connected: true });
        } catch {
          if (stopped()) return;
          first = true;
          setLive((was) => ({ ...was, connected: false }));
          await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
        }
      }
    }

    void listen();
    return () => stop.abort();
  }, [initial.pool_id, initial.version]);

  return live;
}
