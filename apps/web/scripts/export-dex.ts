// Exports the slice of Pokémon Showdown data the knowledge graph needs to JSON.
// Showdown (via @pkmn/dex) stays the single source of truth; the Python service
// turns this file into RDF triples. Run: npm run export-dex [-- <format id>]
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDexExport } from "../src/lib/export-dex";
import { DEFAULT_FORMAT_ID, getFormat } from "../src/lib/format";

const out = resolve(dirname(fileURLToPath(import.meta.url)), "../../../services/api/data/dex.json");
const format = getFormat(process.argv[2] ?? DEFAULT_FORMAT_ID);
const data = buildDexExport(format);

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(data, null, 2));
console.log(
  `Wrote ${data.species.length} species and ${data.types.length} types (${format.name}) to ${out}`,
);
