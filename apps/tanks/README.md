# Penguin Artillery

Turn-based artillery for penguins. Hills, canyons, islands, caves and ruins; wind; ground that falls when its support
is blown away; 50 weapons; one to seven opponents; five computer difficulty levels; puzzles; a sandbox.
Part of Penguin Suite. Static site, everything bundled, no network at run time.

## Run

```
npm install
npm run dev        # http://<lan ip>:49350/ (vite --host 0.0.0.0 --port 49350 --strictPort)
npm test           # engine, all 50 weapons, AI against random aim, puzzle solutions (plain Node, no browser)
npm run build      # writes ../../docs/tanks/
```

## Layout

| Path | What |
|---|---|
| `src/game/` | the game with no DOM: terrain (`terrain.js`), terrain themes (`gen.js`), physics, `game.js` (turns, scoring, snapshots), `ai.js`, `puzzles.js`, `weapons/*.js` |
| `src/view/` | canvas drawing (`render.js`, `sprites.js`, `particles.js`, `palette.js`) and the synthesized sound (`audio.js`) |
| `src/lib/` | `controller.svelte.js` (owns the game, the loop, keys, files), `demos.js`, `files.js`, `store.js` |
| `src/dialogs/` | start, new match, draft, results, weapons, settings, help, puzzles |
| `src/aviary/` | the skill's kit, copied (see below) |
| `tests/` | `engine.mjs`, `weapons.mjs`, `effects.mjs` (what each status, terrain and zone weapon does to a target tank), `ai.mjs`, `puzzles.mjs` |

The game is deterministic: a seed fixes the ground, the spawns, the wind and every AI decision. The same code runs in
the browser and in Node, so the tests play real matches.

## URL parameters (for checks)

`?demo=quick|four|sandbox|cave|attract|puzzle1..6`, `?view=start|setup|help|weapons|settings|puzzles|results|draft`,
`?theme=light|dark`, `?family=nocturne|whiteboard|graphite|tide|sandstone`, `?seed=text`, `?fast=1` (AI shots resolve
at once), `?speed=2` (game speed). `window.__tanks` is the controller, for scripts.

## Kit customizations

`src/aviary/` is the skill's kit, copied. One change to it:

- `svelte/Modal.svelte`: Escape closes the dialog only when no dropdown menu inside it is open. With the original, Escape on an open menu in a dialog closed the whole dialog (the menu never got the key). Worth moving back into the kit.

App-only additions live in `src/app.css`:
the app's own tokens (tile size, detail pane width, dialog width in squares), the players bar, the stage overlays,
tiles and the help text styles. `vite.config.js` has a small plugin (`virtual:icons`) that bundles only the `mdi:*`
icons the source names, instead of the whole 7000-icon set.

## Narrow windows

The app bar drops controls in tiers as the window narrows (`optional-1` to `optional-4` in `src/app.css`: colour family and fuel
at 1040 px, replay / undo / redo at 900, hint / sound / help / round at 780, the app name at 670). Every dropped control has a
key or lives in a menu or the command palette. Dialogs scroll sideways when they are wider than the window. Below about
600 px the controls bar no longer fits; the app targets desktop windows. With more than four players the player cells shrink to
three squares and show only name and hit points.

## Limits that exist on purpose

| Limit | Why |
|---|---|
| angle 0 to 180, power 0 to 100 | the barrel's range of motion and the meaning of power (launch speed is power / 100 of the top speed) |
| at most 8 players | each player needs a different colour; the palette has 8 |
| at least 2 players in a match | a match needs an opponent (the sandbox and puzzles take one) |
| chunk size cap in `consts.js` | a piece of ground larger than this is never cut loose: a falling piece is redrawn every frame |
| particle pool cap in `particles.js` | memory and frame time |
| wheel zoom is at least 1 | below 1 the world would be smaller than the window |
