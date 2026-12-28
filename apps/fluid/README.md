# Penguin Fluid

A real-time GPU fluid painter (WebGL2). Paint with ink, paint, smoke, fire, glow, stir forces, walls and an eraser in a
2-D Navier–Stokes fluid; pigments mix like real paint (mixbox latent space), fire glows by black-body colour, and the
picture is lit and bloomed.

- Dev: `npx vite --host 0.0.0.0 --port 49220 --strictPort` · Build: `npx vite build` → `../../docs/fluid/`
- URL options: `?scene=<demo id>`, `?tab=flow|heat|dye|light|scene`, `?dialog=help|preset|import`, `?theme=light|dark`,
  `?family=<colour family>`, `?warp=N` (N simulation steps per frame, for testing on a software GPU), `?gallery` (dev only: kit gallery).

## Layout

| Path | What |
|---|---|
| `src/engine/glutil.js` | WebGL2 context, programs, half-float render targets (single, double, MRT) |
| `src/engine/shaders.js` | Every GLSL pass: splats, combustion, forces, vorticity, viscosity, pressure, MacCormack advection, scene shading, bloom |
| `src/engine/fluid.js` | The `Fluid` class: one simulation step, render, snapshots (undo), field export/import |
| `src/state/params.js` | Every parameter: default, slider range, hard limits with reasons |
| `src/state/brush.js` | Tools, modes, palette; brush and emitter splats |
| `src/state/studio.svelte.js` | Frame loop, strokes (multi-touch, pen pressure), sources, demos, undo/redo, files, recording |
| `src/state/presets.js` | Built-in presets; user presets kept in the browser |
| `src/io/` | File save/open (File System Access API with download/input fallback), `.pfluid` scene format, images |
| `src/scenes/` | Demo scenes |
| `src/ui/` | ColorPicker, ParamRow, BrushBar, SidePanel, anchored-overlay helpers |
| `src/aviary/` | Copy of the aviary-ui-style kit |

## Changes to the kit copy

None to the kit files themselves. App-level additions that follow the kit's rules:

- `src/app.css`: settings rows (`.param`) — full-width rows that share one line, raise on hover/focus above the pane
  divider so all four edges show; tokens `--swatch-inset`, `--tile-size`, `--tile-gap`.
- `src/ui/anchor.js`: `anchorPanel` (floating-ui: one-line overlap, flip with fallback placements, no shift) and
  `closeOnOutside` (outside press, Escape, focus leaving) for the colour picker.
- `src/ui/BarDropdown.svelte`: the kit Dropdown with its menu fixed-position and anchored by `anchorPanel`, used in every
  bar and in the settings list, because those scroll and would clip the kit's absolutely placed menu.
- `vite.config.js`: a `virtual:icons` plugin bundles only the mdi icons named in `src/` (416 kB instead of 3.3 MB);
  restart the dev server after adding a new icon name.
- `src/App.svelte`: below 800 px the settings pane is a sheet over the canvas (never wider than the window) instead of a split, and starts closed; a phone's closed panel does not overwrite the desktop choice.
- `src/io/images.js`: `hasTransparency` and `darkToAlpha`. Import as Walls uses the alpha of a cut-out, and the dark shapes (luminance below 128) of a picture with no transparency.
- Svelte is pinned to 5.61.0: the kit's `class:` / `use:` directives warn as deprecated from 5.62.
