# Penguin Burrow

An original 2D side-view mining, building and adventure sandbox. Part of the Penguin Suite.
Design: `DESIGN.md`. Content contract: `src/game/data/SCHEMA.md`. Entity contract: `src/game/core/ENTITIES.md`.

## Run

```
npm install
npx vite --host 0.0.0.0 --port 49380 --strictPort   # dev
npx vite build                                       # writes ../../docs/burrow
npm test                                             # node tests (no browser needed)
```

URL parameters (for tests and links): `?view=title|settings|help|inventory|crafting|map|creative`, `?demo=<key>`, `?theme=light|dark`, `?family=<name>`.

## Layout

- `src/game/` has no DOM code. It runs in Node, which is how the tests run it.
  - `data/` tiles, items, recipes, loot, drops, shops, buffs, projectiles, creatures, NPCs, bosses, loadouts.
  - `world/` the `World` class, lighting, trees, biomes, and `gen/` (the staged world generator, also run in a worker).
  - `core/` the `Game` class and everything it owns: physics, player, combat, use of items, creatures, spawner, NPCs, bosses, events, crafting, saving.
  - `render/` WebGL2 renderer: world textures plus one fullscreen shader (autotile, liquids, light), sprite batch, sky.
  - `art/` pixel art drawn in code. `audio/` synthesized sound and music.
- `src/ui/` Svelte 5 interface and the engine glue (`engine.js`, `input.js`, `session.js`).
- `src/aviary/` the Aviary kit, copied from the skill (see below).

## Changes to the Aviary kit copy

The kit in `src/aviary/` is the skill's current `kit/`, unchanged, with one addition:

- `svelte/PanZoom.svelte`, copied from SvelteLib `src/lib/PanZoom.svelte` (wheel pans, Ctrl+wheel and pinch zoom). Used by the map panel.

The game canvas lives outside the kit's `SplitPane`.
