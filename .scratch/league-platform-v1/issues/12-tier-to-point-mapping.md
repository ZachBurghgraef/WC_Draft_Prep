Type: grilling
Status: resolved

# Map Smogon tiers to Point Values

## Question

How does each Smogon Gen 9 tier turn into a default Point Value (for example a fixed points-per-tier table, or a range within each tier using usage stats), and what Point Budget does that imply for an 8 or 9 Pokémon Roster? Pokémon that are Uber or banned in OU: excluded by default or allowed at a top price?

## Answer (partial, 2026-12-20)

~~Uber-tier Pokémon not draftable by default.~~ Superseded the same day by ADR 0008: the
default ruleset is Smogon's Gen 9 Draft format, which has no tier-based ban. Draftability and
cost come from the draft's point pool; the default budget is **90 points for 8 Pokémon**.
Still open: where default Point Values come from. Smogon's format page says costs are on each
draft's spreadsheet (there's a spreadsheet archive), so either import a recent Smogon draft
pool or derive costs from Smogon tiers. Needs a look at the archive (research).

## Answer (2026-12-20)

Use the Smogon/Showdown defaults. Showdown has no point values of its own; Smogon's Gen 9 Draft
format sets the **budget (90 points for 8 Pokémon)** and lists each Pokémon's cost in the draft's
spreadsheet. So the default **Tier List** imports the **most recent Smogon Gen 9 draft pool's
costs** from its spreadsheet archive. Assumption until that import exists: a Pokémon missing
from the pool is undraftable by default and an Admin can add it with a cost.
