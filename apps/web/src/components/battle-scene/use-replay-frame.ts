import { useCallback, useEffect, useRef, useState } from "react";
import { isFrameEvent, type FrameCommand, type FrameEvent } from "./frame";

/** How long to wait for Showdown's scripts. */
const LOAD_TIMEOUT_MS = 15_000;

/** Talks to an iframe showing `REPLAY_FRAME`. `onEvent` has to stay the same between renders. */
export function useReplayFrame(onEvent: (event: FrameEvent) => void) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");

  const send = useCallback((command: FrameCommand) => {
    // The sandboxed frame has no origin to name, and nothing here is private.
    frame.current?.contentWindow?.postMessage(command, "*");
  }, []);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow || !isFrameEvent(event.data)) return;
      if (event.data.type === "ready") setStatus("ready");
      onEvent(event.data);
    };
    window.addEventListener("message", onMessage);
    // With Showdown's scripts cached, the frame can be ready before this page is.
    send({ type: "hello" });
    const timer = setTimeout(
      () => setStatus((now) => (now === "loading" ? "unavailable" : now)),
      LOAD_TIMEOUT_MS,
    );
    return () => {
      window.removeEventListener("message", onMessage);
      clearTimeout(timer);
    };
  }, [onEvent, send]);

  return { frame, status, send };
}
