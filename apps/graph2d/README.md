# Penguin Graph (`graph2d`)

A 2D graphing calculator in the spirit of Desmos, built with Svelte 5 and Vite. Dev port 49190.

```
npm install
npm run dev        # vite --host 0.0.0.0 --port 49190 --strictPort
npm test           # node --test tests/*.test.js  (parser, calculus, engine, demos)
npm run build      # subsets the icons, then builds into ../../docs/graph2d
```

URL parameters (used by the audit scripts): `?demo=<id>|blank`, `?theme=light|dark`, `?family=<colour family>`,
`?select=<row index>`, `?dialog=help|settings|style`.

## Layout of `src/`

| Path | What |
|---|---|
| `aviary/` | The skill's kit (copied, customised: see below) |
| `App.svelte`, `app.css` | Bars, panes, dialogs, shortcuts, files, slider animation |
| `lib/math/` | `parse.js` (MathLive LaTeX to AST), `latex.js` (AST to LaTeX), `derive.js` (symbolic calculus), `compile.js` / `evaluate.js` / `interval.js` (fast functions, tree interpreter, interval arithmetic), `numeric.js` (integrals, roots, regression fits) |
| `lib/math/engine/` | `lower.js` (inline functions, derivatives, degrees), `kinds.js` (static types), `classify.js` (what a row is), `analyze.js` (document to plot specs; slider fast path), `describe.js` |
| `lib/plot/` | Adaptive sampling: explicit curves, parametric/polar curves, implicit curves and shaded regions, points of interest |
| `lib/render/` | Draw operations shared by the canvas and the SVG export; grid; geometry cache |
| `lib/state/` | The document and its undo history, preferences, files (File System Access API with download fallback), sliders, shortcuts, row templates, palette |
| `lib/ui/` | `GraphView` (paper), `PanZoom` (SvelteLib), `MathField` (MathLive), rows, dialogs |
| `lib/demos/` | The demo documents |

## Changes to the kit (`src/aviary/`)

- `svelte/Dropdown.svelte`: `action` (a menu of commands that never shows a selection, used by File, Demos, Add and Calculus),
  `menuSquares` (menu wider than its trigger, in whole squares, aligned to the trigger's left edge or flipped to its right edge
  when it would leave the window), and `keepOpen` on an item.
- Svelte is pinned to 5.61.0: the kit's `class:` and `use:` directives warn from 5.62.

## Other decisions

- Icons: `src/lib/icons.json` holds only the mdi icons the app uses (`npm run icons` rebuilds it from the `mdi:name` strings in
  `src/`); the full set is 3 MB.
- MathLive fonts are served from `public/mathlive-fonts/` (relative URL, works from a subfolder).
- Slider values live in the row's LaTeX (`a=1.5`). Moving a slider takes the engine's fast path: scope values change, nothing
  is parsed or compiled again, and only the curves that depend on the slider are re-plotted (`stamp` in the geometry cache).
- While a slider moves (animation or drag) implicit curves and shaded regions are plotted with 4 px leaves instead of 2 px
  (`LIVE_LEAF_PX` in `lib/render/geometry.js`) and cheap specs are computed before dear ones; 200 ms after the last move the
  resting quality is computed again. Without this the shaded polar demo ran at 1 frame per second.
- Points of interest drop dense runs of 3 or more points within 12 px (`dropCoincident` in `lib/plot/poi.js`): a shaded
  region whose edge lies on a curve or an axis would otherwise sprout hundreds of grey dots.
- Narrow windows (760 px and below): the panes stack, the app bar hides the title and colour family and scrolls.
- Settings: Apply window turns the 1 : 1 lock off, so the window shows exactly the four numbers typed; turning 1 : 1 on again squares the paper.
- MathLive writes a typed `and` as `\land`, a typed `~` as `\~`, `abs(` as `\operatorname{\mathrm{abs}}` and `30°` as `30\degree`; the parser reads all four. The `log` shortcut is overridden to plain `\log` (MathLive's own is `\log_{#?}`).
