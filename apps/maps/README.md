# Penguin Maps

A map you can draw on, route on and take with you. It runs in the browser, needs no account and no key, and keeps nothing on a server.
Map data comes from OpenStreetMap through OpenFreeMap. Satellite pictures come from Esri World Imagery, terrain from the open Terrarium elevation tiles.

## Run it

```
npm install
npx vite --host 0.0.0.0 --port 49340 --strictPort   # dev server
npx vite build                                       # writes ../../docs/maps
```

The built copy uses relative paths, so it works from any folder or from `file://` for everything except the map tiles, which need the network.
Page address options (they make every view reachable for tests): `?theme=light|dark`, `?family=tide|nocturne|whiteboard|graphite|sandstone`,
`?view=search|route|items|measure|layers|places`, `?demo=<id>`, `?palette=1`, `?help=1`, `?test=1` (puts `__map` and `__app` on `window`).

## What it does

- Map: MapLibre GL with a style written in `src/lib/style.js`. Its colours come from the kit's theme tokens, so each colour family and light/dark mode restyles the map.
  Layers: streets or satellite, terrain shading, 3D terrain, 3D buildings, transit, trails, globe.
- Search: Photon (OpenStreetMap data). Waits for you to stop typing, caches answers for the session. Click the map to drop a pin and ask for its address (Nominatim, one request per button press).
- Routes: OSRM at routing.openstreetmap.de for walking, cycling and driving. Turn-by-turn steps, distance, time, an elevation profile, draggable points, drag the line to add a stop, right-click a stop to remove it.
- Drawing: points with notes and photos, labels, lines, areas. Measure a distance or an area.
- Places: bookmarks of the view (centre, zoom, tilt, turn).
- Files: save and open a whole map (`.penguinmap.json`, photos included), import GPX, KML, GeoJSON, export all three, save the view as a PNG, print.
  Chromium and Edge on https use the file picker; every other case downloads a file and opens through a file input.
- Location: "Find me" asks the browser. Browsers only allow this on https or localhost; on a plain http address the app says so.
- Offline: when tiles cannot load, a notice over the map and the status bar say so. Drawings, routes and bookmarks keep working and can be saved.
- Demos: Lisbon old town walk, Quandary Peak hike (a GPX track on 3D terrain), Pacific coast road trip, Places I've been (photos, globe), Vondelpark bike loop.

## Keys

V select, P place, T label, L line, G area, R route, M measure, Shift+M measure area, Enter finish, Backspace remove the last point, Esc cancel or deselect,
Delete remove, Ctrl+D duplicate, Ctrl+Z undo, Ctrl+Shift+Z or Ctrl+Y redo, Ctrl+S save, Ctrl+O open, Ctrl+I import, Ctrl+E export GeoJSON, Ctrl+P print,
/ search, B bookmark the view, N north up and flat, S satellite, H terrain shading, 1 to 6 side tabs, Ctrl+K commands, ? help.

## Changes to the Aviary kit (`src/aviary/`, a copy of the skill's `kit/`)

- `svelte/Dropdown.svelte`, `svelte/SearchableDropdown.svelte`: the chevron and magnifier icons come from Iconify (`iconify-icon`) instead of `lucide-svelte`.
  Reason: lucide-svelte was only used here. Dropping it keeps one icon source and the bundle smaller.
- `src/app.css` sets `--menu-row-height` to half a square. The kit's value is 18px, which is 0.45 of a square, and the skill says menu rows are half a square.

## Choices that differ from the skill defaults

- Icons: `vite.config.js` has a small plugin (`virtual:icons`) that bundles only the Material Design Icons used in the source as `"mdi:name"` strings. Using `addCollection(mdi)` would add 3 MB. The plugin throws on an unknown icon name.
- `chunkSizeWarningLimit` is 1100 kB. MapLibre GL is about 1 MB in one piece and cannot be split. Turf and MapLibre are in their own chunks; demos load on demand.
- Drawing tools are written in `src/lib/interaction.js` instead of using terra-draw. The tools must share one undo history, draw handles in the app's own style, and a route is a different object (waypoints plus a fetched path) that has its own drag rules.
- GPX export is written in `src/lib/formats.js`. The `togpx` package assigns to an undeclared variable and fails in strict mode (every ES module). KML export uses `tokml` without its simplestyle option, which points pins at a mapbox.com icon address that no longer answers.
- The map canvas sits over a slot element outside SplitPane (`MapView.svelte`) so dragging a divider never reloads the WebGL context.
- Terrain: 3D terrain uses a second DEM source (`terrain`, tile level 11 at most) next to the one for shading (`dem`). One source for both makes MapLibre warn, and deeper terrain tiles at a tilted view pile up faster than they load and leave the map blank.
  Moving the camera while terrain is on always jumps (`goToView`, `fitBounds`), because a flight with terrain on can end blank.
- Selection is cleared when a drawing tool is chosen (the route tool keeps it, since it extends the selected route). Only a new label takes the keyboard in the inspector, so the tool keys keep working after a drawing.
- Narrow windows: the status bar and the elevation bar use container queries to drop the word "contributors" and the profile source note. The top bar hides the app name below 1140 px. Below about 900 px the bars still overflow: the app is built for a desktop window.
- No `:focus-visible`: focus looks the same for mouse and keyboard, as the skill asks.
- No arbitrary limits: the only numeric limits are in comments next to the technical reason (maps' maximum pitch, DEM tile level, photo size for the file).

## Libraries

Svelte 5.61.0 (pinned: the kit's `class:` and `use:` warn from 5.62), Vite 8, maplibre-gl, @turf/turf, @tmcw/togeojson, tokml, @floating-ui/dom, fzf, iconify-icon, copy-to-clipboard, @fontsource/jetbrains-mono.

## Tests

`agents/.scratchpad/maps/doctests.mjs` runs the `@example` lines of the pure library files (`node ../../agents/.scratchpad/maps/doctests.mjs` from this folder).
The puppeteer scripts in `agents/.scratchpad/maps/` drive every tool, demo, file format and menu; `checks/` holds the skill's measurement scripts with the WebGL flags added.
