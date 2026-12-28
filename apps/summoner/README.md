# Penguin Summoner

An original monster-summoning duel card game: life-point race, summons with offers and special summons, spells and face-down ambushes, chains, battle positions. Rules are in `RULES.md`. 342 original cards in 14 archetypes, 14 prebuilt decks, a deck builder, an AI with four levels, hot-seat play, AI-vs-AI spectating, duel save/load and replay.

Dev server: `npm run dev` (port 49400). Build: `npm run build` (writes `../../docs/summoner/`). Tests: `npm test`. AI tournament: `npm run tournament -- strong=veteran base=greedy rounds=1 workers=60`.

## Folders

- `src/engine/` the rules engine (plain JSON state, a decision state machine, `Game.step(answer)`). `src/cards/` the card pool and decks (see its README to add a card). `src/ai/` the evaluator, planner and levels. `src/duel/` the duel screen (session, board, prompt, guide). `src/views/` home, deck builder, card library, new-duel dialog. `src/demos/` the demos and the builder tour.
- `scripts/` the tournament runner, weight tuner, card checker and icon scanner.

## Kit customisation

`src/aviary/` is the skill's kit, with one change (below). Everything the app adds is in `src/app.css` (tokens only, no bare sizes in components) and in components under `src/ui`, `src/duel`, `src/views`.

- `.theme-control.app-primary`: the kit styles the primary button only inside a modal footer; this rule gives the same look to a main action elsewhere (the game-over banner, the cover screen).
- `src/aviary/svelte/SearchableDropdown.svelte` has one added line: reopening a searchable dropdown clears the old search text (before, the last query stayed and hid all but one option).
- Filter menus in the card pool bar (`CardPool.svelte`) may shrink to two squares so the Clear button stays inside a narrow pane.
- `ui/Card.svelte` shrinks a long name or rules text to fit its box (the `fit` action, down to 30 percent); the full rules text is also printed under the card in the duel drawer, the deck builder and the library.
- The duel layout does not use `SplitPane`: the table fills the view, a small control cluster is docked at its top-left corner and the Actions, Log and AI panel is a drawer that slides over from the right (key H).
