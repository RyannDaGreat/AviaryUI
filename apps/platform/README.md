# Penguin Platformer

A platformer level maker and player. Original penguin hero, enemies, art, sounds and music. Vite + Svelte 5 (pinned to 5.61.0, see below) and the Aviary UI kit.

```
npm install
npm run dev      # port 49090
npx vite build   # writes ../../docs/platform, base './'
node tests/beat.mjs            # bot proves every demo level is beatable
node tests/beat.mjs --replay   # re-runs the stored winning inputs in tests/replays.json
```

Dev routes: `?dev=gallery` (kit gallery), `?dev=art` (art sheet), `?dev=audio` (audio bench), `?dev=levels&id=<demo>` (level preview).
URL params: `?view=levels|editor`, `?family=`, `?theme=`, `?play=<demoId>`, `?edit=<demoId>`, `?dialog=sound|help`.

## Layout

- `src/game/` engine and everything the editor and player share. DOM-free and deterministic: `engine.js` (fixed 60 Hz tick), `physics.js`, `entities.js`, `level.js` (format, validation, file read/write), `runner.js` (canvas, loop, audio events), `render.js`, `art.js`, `audio.js`, `music.js`.
- `src/demos/` the designed levels, `index.js` exports `DEMOS` and `CAMPAIGN` ("Grand Tour").
- `src/ui/` editor state (`editor.svelte.js`, `workspace.svelte.js`), canvas, palette, inspector, dialogs.
- `src/aviary/` the copied kit. `src/lib/` PanZoom and MiniMap copied from SvelteLib.
- Files: `*.pplevel.json` (format `penguin-platformer-level`), `*.pppack.json` (format `penguin-platformer-pack`).

## Kit customizations (the kit is copied, so these are ours)

- `src/aviary/svelte/Modal.svelte`: added `export const isOpen = () => dialog.open;` so the app can tell whether a dialog is showing.
- `src/lib/PanZoom.svelte` (SvelteLib copy): added a `mouseWheelZooms` prop. A plain mouse wheel zooms 1.25x per notch; trackpad two-finger scrolling still pans. The `wheelNotches` heuristic tells a wheel from a trackpad: a vertical event of at least 40 px (browsers report 53, 100 or 120 per notch, scaled by display zoom) is a notch, smaller steps pan.
- The kit is otherwise unchanged.

## Project changes outside the kit

- `vite.config.js` has a small plugin (`virtual:mdi-used`) that builds the icon collection from the `mdi:` names found in `src/`. The kit's `addCollection(mdi)` bundles all 7000 icons (3 MB, and a Vite chunk-size warning). Add an icon by writing its `mdi:name` in a source file; a missing name fails the build.
- Enemies wake inside a box around the player, not around the camera (`engine.js`, `ACTIVATE_HALF_W/H`). The camera's size follows the window, and the game plays the same in every window. The bot proof relies on this.

## Deviations from the Aviary skill, with reasons

- Sound dialog volume rows use ten half-square cells. A whole square per step would make the row ten squares wide for a value that needs 10 steps. The measurement script flags them as "not whole square" on purpose.
- Command menus (File, Demos) are wider than their trigger and align at the left edge, because the rows carry shortcut hints. The trigger and menu still share the left edge and one line.
- The editor canvas and the game view are free-form drawing areas, not grid controls.
- `class:` and `use:` on kit components warn on Svelte 5.62 and newer, so `svelte` is pinned to exactly 5.61.0.
- Component styles that must beat the kit's `:root body ...` rules use `:global(:root body) .x`. A scoped rule starting with `:root body` is silently pruned by Svelte and never applies.
- `KEYS.pause` is Escape and P. Enter is not pause: Enter starts a play-test.

## Known defects not in this app

- The `tide` family draws 1px extra seams at active tab edges. The kit's own gallery shows it too (tide-dark).
- Narrow windows: the app bar needs 27 squares (1054 px at the default unit). Below that the page scrolls sideways instead of clipping the bars. Phones are not supported.
