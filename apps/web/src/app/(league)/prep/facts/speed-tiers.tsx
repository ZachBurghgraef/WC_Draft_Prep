"use client";

import { useState } from "react";
import { SpeedChart } from "@/components/speed-chart";
import { withSpread, type SpeedRow } from "@/lib/speed";

/** The speed chart, with the speeds a Coach assigns. They last until the page is reloaded. */
export function SpeedTiers({ rows: initial }: { rows: readonly SpeedRow[] }) {
  const [rows, setRows] = useState(initial);
  return (
    <SpeedChart
      rows={rows}
      onAssign={(assigned, spread) =>
        setRows((all) => all.map((row) => (row === assigned ? withSpread(row, spread) : row)))
      }
    />
  );
}
