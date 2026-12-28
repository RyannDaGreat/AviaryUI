# Penguin Duel

An original two-player collectible card game with a full rules engine, 389 cards in five factions, 17 prebuilt decks, a deck builder, and an AI that searches ahead. Svelte 5 and Vite, no server: it is a static site.

Rules: `RULES.md` (also the Rules tab in the app). Tests: `npm test` (rules, combat, spells, layers, triggers, the puzzle, the coach, the UI helpers).

## Run

```
npm install
npm run dev      # http://<lan ip>:49390
npm run build    # writes ../../docs/duel
npm test
```

## What is in it

- **Play**: Versus AI (three levels: Easy, Medium, Hard), Spectate (two AIs, with pause, step, speed and the reason for each decision), Hot-seat (a curtain hides the hand of the player who is not looking).
- **Table**: click a card to play or cast it, click again to choose targets on the board; attackers and blockers are picked by clicking. Everything also works from the keyboard. Priority stops are smart by default (Every step is one dropdown away). Undo and redo while your own decisions reveal nothing hidden; replay scrubs the whole match.
- **Decks**: search and filter 389 cards, edit a deck with a cost curve and a legality line, undo and redo every edit, Fill from a colour choice, keep decks in this browser, save and load decks as files.
- **Files**: save and load a whole match (config, seed and actions) or a deck. File System Access API where the page is a secure context; a download link and a file input everywhere else, including plain http on a LAN address.
- **Demos**: Quick match, Watch two AIs, Tutorial (a coach ticks off steps in a real match), Win this turn (a puzzle; `tools/solve.mjs` proves it is solvable and `tests/puzzle.test.js` plays the line), Deck builder tour, Hot-seat.

## Shortcuts

| Key | Does |
|---|---|
| Space or Enter | the main button (Keep, To combat, Resolve, Attack, Confirm) |
| Backspace | the second button (Mulligan, No attack, No blocks, Clear) |
| Escape | drop a half-built choice |
| 1 to 9 | click the nth card of your hand |
| A | select every creature that can attack |
| Ctrl+Z, Ctrl+Shift+Z or Ctrl+Y | undo, redo (a move at the table, or a deck edit in the Decks view) |
| P, . | pause or resume the AI, step it once |
| Alt+1, Alt+2, Alt+3 | Play, Decks, Rules |
| Ctrl+S, Ctrl+O | save, load a match |
| N | new match |
| Ctrl+Shift+L | light or dark |
| Ctrl+K | command palette (every command, with its key) |

## URL parameters (for links and checks)

`?view=play|decks|rules`, `?demo=quick|spectate|tutorial|puzzle|builder|hotseat`, `?theme=light|dark`, `?family=nocturne|whiteboard|graphite|tide|sandstone`, `?palette=1`, `?concede=1` (ends the demo match at once, to show the end dialog).

## Layout

The table is the whole window: one app bar on top, then the board with each player's bar as its own rail (life, library, hand, graveyard), the turn track as the centre line, your hand and one action bar as a dock at the bottom. The right pane holds only what the table cannot: the card preview, the match log, and the coach. The home view is the new-match form above a gallery of demo tiles. The window height steps down in three stages (smaller cards, then a smaller square unit) so the whole board fits from 1080px down to 650px without scrolling. When the window is narrow, the least needed controls leave the app bar and the action bar one by one (step name, pause and step, priority stops) so the main button is never cut off; the priority stops then have a command in the palette.

## Structure

```
src/engine/   rules engine: plain-data state, seeded RNG, stack and priority, layers, combat. No DOM.
src/cards/    389 card definitions as data, per faction.
src/art/      procedural SVG card art and symbols.
src/ai/       evaluation, heuristic policy, determinised UCT search, worker.
src/game/     match controller, narrowing choices to clicks, priority stops, hand-built positions.
src/decks/    prebuilt decks, deck rules and statistics, auto-build, filters.
src/demos/    demo list, the tutorial and puzzle coaches, their positions.
src/ui/       Svelte components.
src/aviary/   the Aviary kit, copied unchanged from the skill.
tools/        card checker, fuzzer, tournament runner, puzzle solver.
```

## Kit changes

None. `src/aviary/` is identical to the skill's `kit/`. App styles live in `src/duel.css` (tokens) and in each component.

## AI strength

See `agents/reports/duel.md` for the tournament numbers. Run your own: `node tools/tournament.mjs --a=hard --b=medium --games=40`. Each game is played twice with the seats swapped.
