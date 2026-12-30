# Themes

The site has two themes at a time: one for **colors** and one for **shapes** (corners, buttons, text
boxes, card edges and shadows). They are separate, so any of one works with any of the other
(Zach, 2026-12-30). A **Coach** chooses both on the Account page, and the browser remembers them.

| Where | What it holds |
| --- | --- |
| `apps/web/src/themes/names.css` | Every name a page may use, the shared parts, and the few colors no theme changes |
| `apps/web/src/themes/colors/` | One file per color theme |
| `apps/web/src/themes/shapes/` | One file per shape theme |
| `apps/web/src/themes/index.ts` | The list of themes, and the defaults |

## Add a theme

1. Copy a file in `colors/` or `shapes/`, change the name in its first line and give every line a value.
2. Import it in `apps/web/src/app/globals.css`.
3. List it in `apps/web/src/themes/index.ts`.

`npm test` fails if a theme leaves a name out, isn't imported, or has text that is hard to read
(4.5 to 1 for text, 3 to 1 for chart marks).

## Write a page

- **Colors:** use a name that says the job, such as `text-bad` or `bg-surface`. Lint rejects
  Tailwind's stock colors and color codes.
- **Shared parts:** `btn-main`, `btn-quiet`, `field`, `card` and `panel`. Add layout beside them. A
  class beside them wins, so a tight table can still write `field px-2 py-1`.
- **Other corners:** `rounded-control`, `rounded-tile`, `rounded-card` and `rounded-panel`.
- **A new name** goes in `names.css` and in every theme.

## What no theme changes

Pokémon type colors, Discord's button, the edges that tell the prep sheet's cards apart, and
Showdown's battle window, which is its own page.
