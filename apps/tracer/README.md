# Penguin Tracer

A real-time path-tracing studio in the browser: a progressive GPU path tracer with a scene editor, material editor,
camera panel, procedural HDR worlds, a G-buffer-guided denoiser, PNG export and five demo scenes.

Run: `npx vite --host 0.0.0.0 --port 49250 --strictPort`. Build: `npx vite build` (to `../../docs/tracer`).

## Layout

| Path | What it is |
|---|---|
| `src/App.svelte` | App bar, the three panes (scene list, viewport, inspector), dialogs, shortcuts, file actions |
| `src/components/` | Viewport (owns the engine), Outliner, the inspector panels, Prop rows, NumberField, ColorField, MaterialPreview, RenderDialog, DemoDialog |
| `src/lib/state.svelte.js` | The live document, selection, modes, undo history |
| `src/lib/scene/doc.js` | Document format (JSON): camera, world, render, materials, objects |
| `src/lib/scene/build.js` | SceneSync: document -> three.js scene, incremental |
| `src/lib/scene/geometry.js`, `generators/*.js` | Primitives and procedural generators (one file each, auto-registered) |
| `src/lib/scene/patterns.js`, `patterns/*.js` | Procedural textures (one file each, auto-registered) |
| `src/lib/scene/assets.js` | Imported OBJ/GLB meshes, embedded (base64) in saved scenes |
| `src/lib/scene/presets.js` | Material presets |
| `src/lib/render/engine.js` | The engine: progressive loop, preview/full tracers, gizmo, picking, focus pick, PNG render |
| `src/lib/render/environment.js` | Procedural HDR environments baked to an equirect float texture |
| `src/lib/render/denoise.js` | Edge-avoiding À-Trous denoiser guided by a raster G-buffer |
| `src/lib/render/display.js` | Exposure, tone mapping (AgX, ACES, Neutral, Linear), sRGB |
| `src/lib/render/visibleLights.js` | Shader patch: area lights visible to camera rays |
| `src/demos/*.js` | Demo scenes (one file each, auto-registered); `thumbs/` their rendered thumbnails |
| `src/aviary/` | The Aviary kit (copied from the aviary-ui-style skill) |

The path tracer is `three-gpu-pathtracer` 0.0.28 (pinned: the last version that ships the WebGL2 renderer next to the
WebGPU one). The engine drives its two internal renderers directly (`_pathTracer`, `_lowResPathTracer`).

## Changes to the kit copy (`src/aviary/`)

- `svelte/Dropdown.svelte`, `svelte/SearchableDropdown.svelte`: lucide icons are imported one at a time
  (`lucide-svelte/icons/chevron-down`), because the package index pulled every icon into the bundle.
- `svelte/Modal.svelte`: Escape inside an open dropdown closes only the menu; the kit's capture handler closed the whole
  dialog first.
- Svelte is pinned to 5.61.0: the kit's `class:` and `use:` directives warn as deprecated from 5.62.

## App-level choices

- Icons: `vite.config.js` serves `virtual:icons`, the mdi collection cut down to the icons the source names
  (1 MB smaller bundle than adding the whole collection).
- Inspector rows are bars: a four-square label, then the control filling the pane (the free-space rule).
