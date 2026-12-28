# Penguin Dominoes

A 3D domino toppling sandbox. Build layouts (lines, curves, spirals, stairs, bridges, picture walls, forks, balls, ramps,
pendulums, bells), then push the first tile from Build, walk through the field in first person, or watch a replay.

Run: `npm install`, then `npm run dev` (port 49310). Build: `npm run build` writes `../../docs/dominoes/`.

## Layout of the code

- `src/app/` is the logic, with no Svelte except `studio.svelte.js`.
  - `doc.js` layout document, compile, undo history. `generators.js` / `pictures.js` / `demos.js` tool generators, pixel pictures, demos.
  - `sim.js` Rapier world (tiles, statics, balls, pendulum, bell). `recorder.js` replay recording. `view.js` three.js instanced rendering.
  - `studio.svelte.js` the one object the UI reads. `gestures.js` pointer and keyboard.
- `src/ui/` Svelte components (bars, dialogs). `src/aviary/` the copied Aviary kit.
- `tools/icons.mjs` writes `src/icons.json` with only the mdi icons the source names.

## Changes to the Aviary kit copy (`src/aviary/`)

Copied from the skill's kit on 2026-12-21 (with the command registry, palette and shortcut bar).

- `svelte/Dropdown.svelte`, three changes:
  - The menu flips above its trigger (edge to edge) when it would run past the bottom of the window and there is room
    above. The kit's Dropdown only opens downward; the transport bar sits at the window bottom.
  - A `disabled` prop: the options bar disables a dropdown that does nothing for the current tool instead of hiding it.
  - The caret is an Iconify icon (`mdi:chevron-down`), not `lucide-svelte`. With lucide, the bundler pulled in every
    lucide icon (3,800 modules).
- Removed (the app does not use them, and they needed `lucide-svelte`): `SearchableDropdown`, `TabStrip`, `Ask`,
  `SplitPane`, `SplitView`, `ask.svelte.js`, `reorder.js`.
- Everything else is unmodified.

## Keyboard, palette and shortcut bar

`src/app/commands.js` registers every command once (shortcut, palette row, bar hint) in the kit's registry. Keys go
through `gestures.keyDown`, which handles only the first-person walking keys itself. Ctrl+K opens the palette.

## Decisions

- The 3D canvas is outside the kit's SplitPane (a pane remount would rebuild the GL context).
- Icons: only the used mdi icons are bundled (`tools/icons.mjs`), not the whole set.
- `vite.config.js` splits three.js and the physics engine into their own chunks, and raises `chunkSizeWarningLimit` to
  5,000 kB: the physics engine carries its WASM inside its JS, so that chunk is 4.3 MB.
- Physics: a fallen tile that lies still for 0.25 s is frozen into a fixed body (`sim.js`, `SETTLE_TIME`). The engine keeps
  every tile the wave touched awake, and on the 6,700-tile Stress Field that cost grows to about 11 s of wall time per
  simulated second; with freezing it stays under about 2. The price: a frozen tile cannot be pushed again.
- Balls and the pendulum bob have damping, or they roll and swing forever and a run never finishes.
- Focus: after a mouse click on a bar button or a menu row, `App.svelte` moves the focus to the canvas, so Space still starts the
  run (a focused button or a menu trigger would take Space for itself). Opening a menu keeps the focus on its trigger, which the
  menu's arrow keys need. Number boxes and dialogs keep theirs. Losing the window focus clears the held walking keys.
- Files: `validateDoc` (`doc.js`) checks every item, not just the outer shape, so a damaged layout file shows its reason in a toast
  instead of half-loading. The saved volume is applied when the app starts.
