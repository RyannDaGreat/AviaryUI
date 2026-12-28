# Penguin Sculpt

A 3D sculpting app for the browser. Vite + Svelte 5 + three.js + three-mesh-bvh. Static: no server code.

```
npm install
npm run dev      # http://<lan-ip>:49070/
npm run build    # writes ../../docs/sculpt/
```

## Layout

- `src/engine/` — the sculpt engine: `SculptMesh` (growable typed arrays, adjacency, BVH), brushes, strokes with mirror
  copies, dynamic topology, undo history, whole-mesh operations (subdivide, mask, paint fill).
- `src/geometry/` — start primitives and the procedural demo sculptures (signed distance fields turned into meshes).
- `src/render/` — the viewport (renderer, camera, pointer to stroke), matcaps, lighting environments, materials.
- `src/io/` — OBJ and STL read, OBJ / STL / GLB write, the `.psculpt` session format, file pickers with a download fallback.
- `src/lib/` — app state (`state.svelte.js`), the editor (document operations), actions (menus and keys), the command
  registry, the demo worker.
- `src/ui/` — Svelte components: brush rail, bottom dock, inspector, slider, action menu, help.
- `src/aviary/` — the Aviary kit, copied from the skill. See changes below.

URL parameters for checks: `?demo=<id>`, `?shape=<sphere|cube|cylinder|torus|plane>`, `?theme=light|dark`,
`?family=<name>`, `?tab=look|mask|paint|mesh`, `?panel=0`, `?brush=<id>`, `?dyntopo=1`, `?symx=1` (y, z too),
`?kind=matcap|pbr`, `?matcap=<id>`, `?wire=1`, `?help=1`, `?palette=1`. `window.__sculpt` exposes the editor and state.

## Narrow windows and no WebGL

- Controls that also live on keys or in the command palette drop out as the window narrows (`.hide-1300`, `.hide-1100`, `.hide-860`, `.hide-820`
  in `src/app.css`; each breakpoint is commented there). The palette button always stays, so every command is reachable. Below 760 px the
  top-right cluster moves to a second row. Phone portrait widths (under about 560 px) still clip the right end of the top menus and the dock.
- A browser that cannot make a WebGL 2 context gets a plain three-line notice over the empty viewport (`webglAvailable()` in `src/render/viewport.js`).
- New plane and torus open from 35 degrees above (they lie flat; from the side a plane is invisible).
- A touch that lands as the first finger of a two- or three-finger gesture and has not moved makes no stroke (`Viewport.cancelStroke`).

## Changes to the Aviary kit copy (`src/aviary/`)

- `svelte/SearchableDropdown.svelte`: new prop `search` (default true). `search={false}` makes a plain list that still flips
  upward at the bottom edge (the dock's menus need that). The window margin no longer reads the search row.

## Icons

`scripts/gen-icons.mjs` scans `src/` for `mdi:<name>` and writes `src/lib/icons.generated.js` with only those icons. It runs
before `dev` and `build`. Importing the full mdi set would add 3 MB.
