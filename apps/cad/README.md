# Penguin CAD

A parametric CAD app for the Penguin Suite. Svelte 5 + Vite, static, built from the `aviary-ui-style` kit.

## What it is

- **Sketches** on the three base planes (offset by a parameter) or on a flat face of the model: line, rectangle, centre
  rectangle, circle, 3-point arc, centre arc, spline, point and smart dimensions. Snapping adds the constraints for you.
- **Constraints**, solved live by FreeCAD's planegcs (WebAssembly): coincident, horizontal, vertical, parallel,
  perpendicular, tangent, equal, symmetric, midpoint, fix, and driving or reference dimensions that take expressions
  (`w/2`). The sketch shows the degrees of freedom left.
- **Features** on a real B-rep kernel (OpenCascade through replicad, in a Web Worker): extrude (one side, both, symmetric,
  taper), revolve (about the sketch axes or a line), cut / join / intersect, fillet, chamfer, shell, linear (1D or 2D)
  and circular patterns, mirror, and an involute spur gear generator.
- **Feature tree** with a rollback bar, suppression, rename, reorder, delete with dependents, and an inspector that edits
  every field live. **Parameters** name any size; every field accepts expressions over them and the model rebuilds.
- **3D view** (three.js): orbit, pan, zoom to cursor, view cube, standard views, perspective / orthographic, shaded /
  edges / wireframe / x-ray, section plane with filled caps, measure tool (distance, length, radius, area, angle).
- **Files**: save and open projects (`.pcad`, JSON); export STL, STEP, OBJ, sketch SVG and DXF, PNG of the view.
- **Demos**: mounting bracket, spur gear, electronics enclosure with lid, chess piece, pipe flange, sketch lab.

## Run

```
npm install
npx vite --host 0.0.0.0 --port 49060 --strictPort     # dev
npx vite build                                         # writes ../../docs/cad
```

URL parameters (used by the audit scripts): `demo=<id>`, `edit=<feature id>`, `pick=plane`, `view=<name>`, `section=<axis>`,
`measure`, `theme=light|dark`, `family=<colour family>`.

## Layout of `src/`

| Path | What |
|---|---|
| `App.svelte` | the shell: bars, panes, picking |
| `ui/` | bars, feature tree, parameters panel, inspector, status bar, store (`store.svelte.js`), project commands (`project.js`) |
| `ui/commandlist.js` | every command, once: label, icon, key, condition, bar hint. The only key map |
| `ui/registry.svelte.js`, `ui/commandspec.js` | the registry, the `context` the commands read, the keyboard listener; pure helpers (`keysText`, `live`) |
| `ui/actions.js` | what the commands do (start and end features and sketches, leave, constrain, tree and parameter edits) |
| `ui/viewport/` | the three.js view and its helpers |
| `ui/sketch/` | the sketch editor (`SketchCanvas.svelte`) and its pure helpers |
| `cad/model.js` | the document contract (read it first) |
| `cad/kernel/` | rebuild of the feature history on OpenCascade, in a worker; gear generator |
| `cad/sketch/` | constraint solver, regions, geometry |
| `cad/io/` | open / save, exports |
| `cad/demos/` | the demo documents |
| `aviary/` | the copied kit (see below) |

## Changes to the kit copy (`src/aviary/`)

- `Dropdown.svelte`, `SearchableDropdown.svelte`: lucide icons imported one at a time (the barrel import makes the dev
  server load every icon).
- Svelte is pinned to 5.61.0: the kit's `class:` and `use:` raise deprecation warnings from 5.62.
- `ui/ActionMenu.svelte` (app code) wraps `Dropdown` for command menus; it may be wider than its trigger by whole squares.
- `ui/icons.js` adds the `cad` icon collection (sketch tool and constraint glyphs that mdi lacks).
- Command palette (Ctrl+K, Ctrl+Shift+P) and the shortcut bar along the bottom: `commands.js`, `palette-search.js`,
  `modal-state.svelte.js`, `CommandPalette.svelte`, `KeyCombo.svelte`, `ShortcutBar.svelte` copied from the kit (with the
  fixes the other Penguin apps made: word matches before fuzzy ones, a greyed top row does nothing, `repeat`, `keyWhen`,
  punctuation shortcuts by physical key, an `enabled` prop on the palette). `Modal.svelte` counts open dialogs
  (`modal-state.svelte.js`) so global shortcuts and the bar know a dialog has the keyboard. `base.css` has the palette and key tokens.
- `SketchCanvas.svelte` no longer reads keys; `back()` and `confirmDimension()` are exports the commands call.
