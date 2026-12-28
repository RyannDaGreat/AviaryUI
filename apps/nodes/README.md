# Penguin Nodes

A node-graph texture designer. Cables join nodes; every node is a WebGL2 shader, compiled from the graph and drawn live.
A 3D view shows the result as a PBR material. Maps export as PNG.

## Run

```
npm install
npm run dev     # dev server (port 49080)
npm run build   # writes ../../docs/nodes/
```

Useful URL parameters: `?demo=bricks|wood|lava|panels|marble|cobble|terrain|none`, `theme=light|dark`, `family=nocturne|whiteboard|graphite|tide|sandstone`,
`tab=2d|3d`, `mesh=sphere|cube|plane`, `drawer=0`, `minimap=0`, `tile=0`, `overlay=picker|help|export|palette`, `view=nodetest|gallery` (dev views).

## Layout

Full-bleed graph canvas. Two small bars float in the top corners, a zoom and overview cluster sits bottom-left, a 10-square drawer
slides over the right edge (viewer and inspector), and the shortcut bar runs along the bottom. No rail, no status bar.

## Kit copy: changes from `kit/` and SvelteLib

- `src/aviary/svelte/PanZoom.svelte` (from SvelteLib): added `wheelZoom` (a mouse wheel notch zooms, a trackpad scroll pans),
  `isMouseNotch`, `getActions()` export, a `margin` argument on `zoomToFit`, and Cmd as well as Ctrl for pinch zoom.
  Zoom limits are SvelteLib's defaults (0.01 to 1,000,000).
- `src/aviary/svelte/MiniMap.svelte` (from SvelteLib): unchanged.
- `src/aviary/svelte/Modal.svelte`: Escape closes an open menu inside the dialog first (the dialog closes on the next Escape).
  Before, the dialog closed and left the menu open behind it.
- Everything else under `src/aviary/` is the kit unchanged.
- `src/App.svelte` passes keydowns to the command registry only while no `<dialog>` is open (Delete or Ctrl+A in the help,
  export or "unsaved changes" dialog used to edit the graph behind it).
- `src/ui/typing.js` (`keepTyping`): text fields keep plain keys to themselves but let Ctrl/Cmd combos through, so Ctrl+K opens the palette from a field.
- `src/app.css` adds app tokens (`--port-*`, `--cable-*`, `--grid-line`, `--frame-*`, `--drawer-width`, `--checker-*`) and the hub link style.
- `vite.config.js` has a `mdiSubset` plugin: only the `mdi:` icons the source names go into the bundle (the full set is 3 MB).
  An unknown icon name fails the build.

## Source map

- `src/engine/`: node library (`nodes/*.js`, format in `registry.js`), GLSL chunks (`glsl/`), graph compiler (`compile.js`), renderer (`engine.js`), PBR preview (`preview3d.js`).
- `src/graph/`: document and undo (`doc.svelte.js`), canvas (`GraphCanvas.svelte`, `NodeCard.svelte`), editing commands, demos, files (`io.js`).
- `src/ui/`: drawer, viewers, inspector, parameter editors, node picker, dialogs.
- `src/commands.svelte.js`: every action registered once with its shortcut; menus, palette and shortcut bar read it.
