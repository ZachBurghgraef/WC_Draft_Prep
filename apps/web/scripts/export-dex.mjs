// Exports the slice of Pokémon Showdown data the knowledge graph needs to JSON.
// Showdown (via @pkmn/dex) stays the single source of truth; the Python service
// turns this file into RDF triples. Run: npm run export-dex
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Dex } from "@pkmn/dex";
import { Generations } from "@pkmn/data";

const out = resolve(dirname(fileURLToPath(import.meta.url)), "../../../services/api/data/dex.json");
const gen = new Generations(Dex).get(9);

const types = Array.from(gen.types)
  .filter((t) => t.name !== "Stellar")
  .map((t) => ({ id: t.id, name: t.name, effectiveness: { ...t.effectiveness } }));

const species = Array.from(gen.species)
  .filter((s) => !s.isNonstandard)
  .map((s) => ({
    id: s.id,
    name: s.name,
    num: s.num,
    types: [...s.types],
    baseStats: { ...s.baseStats },
    abilities: Object.values(s.abilities),
    evos: s.evos ?? [],
    prevo: s.prevo || null,
    tier: s.tier,
  }));

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify({ gen: 9, types, species }, null, 2));
console.log(`Wrote ${species.length} species and ${types.length} types to ${out}`);
