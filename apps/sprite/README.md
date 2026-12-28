# Penguin Sprite

A pixel-art and sprite-animation editor that runs in the browser. Part of the Penguin Suite. Static site: Vite + Svelte 5, no server.

## Run

```
npm install
npx vite --host 0.0.0.0 --port 49050 --strictPort   # dev server
npx vite build                                      # writes ../../docs/sprite/
```

## What it does

- Tools: pencil, eraser, line, rectangle, ellipse, fill, dither, shade, rectangle select, magic wand, move, eyedropper, hand.
  Options: brush size, pixel-perfect strokes, mirror left-right and up-down, filled shapes, contiguous fill, dither level.
- Pixel-exact zoom and pan (PanZoom from SvelteLib, zoom steps on whole pixels) with a minimap.
- Palette (import and export `.hex` and `.gpl`, sorting, colour ramps), colour picker with hex, RGB, opacity; recent colours.
- Layers (visibility, lock, opacity, merge, reorder), tilemap layers with a tileset.
- Animation: frames, per-frame duration, tags (forward, reverse, ping-pong), onion skin, timeline, live preview at 1x, 2x, 3x.
- Files: save and open projects (`.penguin-sprite.json`), import PNG (as a layer or a new sprite; drop a file on the page),
  export PNG, a ZIP of PNG frames, sprite sheet with JSON, animated GIF.
- Keyboard: every command has a key (Shortcuts dialog); arrow keys nudge a selection or floating pixels, Shift for 10.
- Demos (Demos menu): Pip the Penguin (idle, walk, run, jump), Frostmere Village (tileset and map), Spell and Spark FX
  (effects sheet), Aurora Harbor (looping landscape).

## Shortcuts

Press `?` in the app, or open Keyboard shortcuts in the top bar.

## URL parameters (for links and automated checks)

`?demo=<id>` (penguin_hero, meadow_tiles, effects_sheet, harbor_dusk), `?blank=WxH`, `?theme=light|dark`,
`?family=nocturne|whiteboard|graphite|tide|sandstone`, `?dialog=<name>` (new, canvas, color, export, palette, ramp,
shortcuts, tags, tileset), `?tool=<id>`, `?frame=<n>`, `?zoom=<n>`. In the dev server `?gallery` shows the kit gallery.
The page exposes `window.penguinSprite = {ed, ui, refs}` for tests.

## Files

- `src/lib/` the engine: `doc.svelte.js` (document + undo), `editor.svelte.js` (tools, selection, floating pixels),
  `tools.js`, `raster_ops.js` (pure raster maths with doctests), `composite.js`, `render.js`, `commands.js` (one registry
  for menus and keys), `project_io.js` (new, open, save, import, exports), `io/` (PNG, GIF, sheets, palettes, project file).
- `src/components/` the page: bars, panes, dialogs. `src/demos/` the four demo projects, built in code (original art).
- `src/aviary/` the Aviary kit copy. `src/sveltelib/` PanZoom and MiniMap copied from SvelteLib.

## Changes to the kit and to SvelteLib copies

- `Dropdown.svelte`: `menuWidth` prop, a menu wider than its trigger with left edges aligned (menus of commands are
  eight squares wide under a three-square label) and a `disabled` prop (a dimmed trigger that cannot open).
- `PanZoom.svelte`: `snapZoom` prop (whole-pixel zoom levels) and an `api` export for the parent. `MiniMap.svelte`:
  `onnavigate` (click or drag the overview to move the view); one-pixel strokes.
- `vite.config.js`: a plugin that bundles only the Material Design icons the source names (`mdi:...`), instead of the 3 MB set.
- `app.css`: canvas tokens (checkerboard, grid, onion skin colours) per mode.
