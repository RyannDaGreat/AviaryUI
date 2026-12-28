# Penguin Pinball

A pinball game and table editor that runs in the browser. Six original tables, a physics engine written for it, synthesised
sound, a dot-matrix display, and a visual editor with a rule editor and instant test play. Static site: no server, no accounts.

Dev server: `npm run dev` (port 49330). Build: `npm run build` (writes `../../docs/pinball`). Tests: `npm test`.

## What is in it

- **Play view**: dot-matrix display above a tilted playfield (a CSS perspective tilt of the field canvas), goals and high scores on
  the left, controls on the right. Sideways layout for wide screens with a tall table, touch zones and buttons on phones.
- **Edit view**: tool column, pan/zoom canvas (SvelteLib PanZoom with a mini map), inspector with Part, Table and Rules tabs.
  Every part type is placeable, movable and reshapable with handles; Test (Ctrl+Enter) plays the table you are editing.
- **Tables** (choose with the table menu or `T`):
  - First Flip: the beginner table (meadow). Long ball save, easy lanes, a drop bank, a mystery saucer.
  - Penguin Carnival: easy to medium. Three rides (ring toss saucer, high striker ramp, bumper cars), a ticket counter cashed at the
    prize shelf, a wheel of fortune on three spinners, a Ferris wheel wire, Big Top lock and multiball, Grand Finale wizard mode.
  - Orbit Station: space station. A wire ring over the top shot from either side, a tractor beam magnet, three missions (Repair, Refuel,
    Launch), Station Multiball with growing jackpots, Warp wizard mode.
  - Lantern Rock: haunted lighthouse. A sweeping beam over the lanes, ghost sailor drop bank, a spiral stair ramp and a wire, three missions
    (Rescue the Keeper, Ring the Bell, Storm Night), lamp room lock and multiball, Lamp Blaze wizard mode.
  - Abyss Run: deep sea. One central sub ramp that takes you down a depth level per shot, missions by depth, a kraken saucer lock,
    chest drop bank, whirlpool magnet, Kraken Multiball, Trench wizard mode.
  - Needle: the expert table. Short flippers, six letter targets, a centre ramp, wire orbits, two vaults, Thread and Wizard modes.
- **Files**: File menu or `Ctrl+O` / `Ctrl+S`. Tables are JSON (`*.pinball.json`). In a secure context the browser's file picker is
  used; over plain http the table downloads and opens through a file input.
- **High scores**: per table, kept in browser storage (`penguin-pinball:scores:<table id>`). The editor keeps an autosaved working copy
  (`penguin-pinball:working`), offered in the table menu.

## Keys

Play: `Z` or Left arrow = left flipper, `/` or Right arrow = right flipper, `Space` (hold, release) = plunger, `A` `D` `W` = nudge,
`Enter` = start, `P` = pause, `M` = mute, `T` = tables, `E` = editor.
A gamepad works only in a secure context (https or localhost); the settings dialog says so on plain http.

Editor: `V` select, `W` wall, `C` curve, `O` post, `B` bumper, `S` sling, `T` target, `D` drop target, `N` spinner, `R` rollover,
`U` saucer, `M` magnet, `G` gate, `F` flipper, `P` plunger, `L` light, `A` ramp, `I` wire, `X` text decor. `Ctrl+Z` / `Ctrl+Shift+Z`
undo and redo, `Delete` remove, `Ctrl+D` duplicate, `H` mirror, `Ctrl+A` select all, arrows nudge (Shift = big step), `Enter` finishes a
path, `Esc` cancels, `0` fits the view, `Shift+G` snap, `Shift+C` show colliders, `Ctrl+K` command palette.

URL parameters for checks and links: `?theme=light|dark`, `family=<colour family>`, `view=edit`, `table=<table id>`.

## How it is built

- `src/game/`: `physics.js` (substepped ball with continuous collision against moving flippers), `table.js` (part types and defaults),
  `rules.js` + `expr.js` (the rules language), `game.js` (modes, locks, multiball, combos, jackpots, ball save, tilt), `render.js` +
  `art.js` + `particles.js` + `dmd.js` (drawing), `audio.js` (WebAudio synth, music presets), `input.js`, `storage.js`, `files.js`,
  `tables/` (the six tables as plain data).
- `src/ui/`: `PlayView`, `EditorView` (+ `editor/` geometry, tools, history, fields, overlay), `Inspector`, `RuleEditor` (+ `rule-editor/`),
  `TableChooser`.
- `tests/`: `physics.mjs` (tunnelling, cradle, plunger, ramps, a 20 minute soak), `rules.mjs`, `tables.mjs` (per table: structure, rules,
  every scoring part reachable, no escaped or stuck ball, a bot plays), `editor.mjs` (geometry and history), `needle.mjs` (scripted
  proof of the Needle rules). `dev/rules-demo.html` is a stand-alone page for the rule editor; the build ignores it.

## Changes to the kit and libraries (copies owned by this app)

- `src/app.css`: back-link and bar rules, the `.prop-row` property rows (3/4 square high), and `.prop-row .dd-cell`: a dropdown that spans
  five squares and sits on the row lines. The kit trigger has a one-square minimum height, so the rule resets it inside a row.
- `src/aviary/svelte/SearchableDropdown.svelte`: new `search` prop (false gives a plain list without a search row), a `decorate(query, found)`
  hook that adds a "use what I typed" row, and the query resets when the menu closes (used by the rule editor).
- `src/aviary/svelte/Dropdown.svelte`: a key press with Ctrl, Meta or Alt held is left to the app (before, Ctrl+Enter on a focused dropdown opened the menu
  instead of starting a test play).
- `src/lib/PanZoom.svelte` (SvelteLib copy): `notchZoom` and `notchSensitivity` props so a mouse wheel zooms in steps while a trackpad
  stays smooth, and `api` / `getViewport` exports for fit and zoom commands.
- `vite.config.js`: a small `mdi-subset` plugin bundles only the Material Design icons named in the source (a literal `"mdi:name"`).
  An unknown name fails the build. The kit's `addCollection(mdi)` would bundle all 7000 icons (3 MB).
- `src/App.svelte`: a media query below 760 px window width keeps only the main bar controls (`.narrow-hide`); the shortcut bar is hidden
  on touch screens. Below 760 px the Play and Edit tabs show an icon (one square each) so the bar fits a phone.
- `src/ui/PlayView.svelte`: the Start and Paused overlays sit above the touch zones (the big Start button was covered by them on a phone).
- `src/ui/EditorView.svelte`: the inspector starts at no more than half the width (it pushed the canvas off a phone screen); a double click on a
  point handle removes the point (a pointer event always reports detail 0, so the old double-press check never fired).
- `svelte` is pinned to 5.61.0 (the kit's `class:` and `use:` directives warn on 5.62 and later).
