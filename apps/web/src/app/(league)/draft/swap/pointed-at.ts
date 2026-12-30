import { createContext } from "react";
import type { DraftMon } from "@/lib/season/types";

/** Told which Pokémon on a draft board the pointer or keyboard is on, or null when it leaves. */
export const PointedAt = createContext<(mon: DraftMon | null) => void>(() => undefined);
