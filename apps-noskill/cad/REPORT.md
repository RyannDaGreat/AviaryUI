# Penguin CAD — report

A parametric solid modeller that runs entirely in the browser: Vite + Svelte 5 UI, three.js viewport, and the
**manifold-3d** solid kernel (WebAssembly, bundled in `dist/`, no CDN, no web fonts). It is a static site
(`base: './'`, output in `dist/`), so it works from any sub-folder, e.g. `/apps/penguin-cad/`.

## What the app does

**Sketching** (2D on the three standard planes, or on any flat face of the model)
- Tools: line (chains), rectangle, centre rectangle, rounded rectangle, circle, 3-point arc, spline (interpolating, open or closed), slot, regular polygon, point, corner fillet. Construction geometry toggle.
- Constraints: coincident, point-on-curve, horizontal, vertical, parallel, perpendicular, collinear, tangent, equal, symmetric, midpoint, concentric, fix.
- Driving dimensions: length/distance, horizontal, vertical, point-to-line, radius, diameter, angle. Click geometry, click to place, type a number **or an expression / parameter name** (`width/2 + 3`).
- Solved live (Levenberg–Marquardt, ~1–3 ms for 150 entities) while you drag points or curves. The panel reports fully / under / over-constrained and the degrees of freedom; conflicting constraints are highlighted red.
- Snapping to points, curves and grid; auto horizontal/vertical; the model's cross-section on the sketch plane is shown as a reference outline.
- Face sketches re-attach to the (moved) face when parameters change.

**Features** (feature tree on the left, editable parameters on the right, full rebuild on every change)
- Extrude (one side / symmetric / two sides / through all, reverse, draft angle, new body / join / cut / intersect, per-region selection), revolve (any sketch line or axis, partial angles), fillet and chamfer, linear pattern (1–2 directions), circular pattern, mirror (feature or whole body), move/rotate body.
- Global **Parameters** table; any numeric field and any dimension accepts expressions with those names. Derived parameters work (the gear's `root_r`, `hole_r`, …).
- Suppress, delete, duplicate, reorder, rename, hide sketches, and a **rollback** marker. Errors in one feature are shown on that feature (✖ / ⚠ with the message) and the rest of the model still builds.

**Viewport**: orbit / pan / zoom, perspective ⇄ orthographic, standard views (keys 1–7) and a clickable axis gizmo, edges on/off, wireframe, ground grid. **Section plane** (true boolean cut of the solid with orange cap faces, X/Y/Z, offset slider, flip). **Measure** (point-to-point with vertex snapping; edge length / circle diameter / radius). Mass properties (volume, area, bbox, mass from density).

**Files**
- Save / Save as / Open of `.pcad` project files (plain JSON); drag-and-drop a file on the start screen; autosave + “Continue last session”.
- Export: **STL** (binary), **OBJ**, **STEP** (faceted B-rep), sketch **SVG** and **DXF**.
- File System Access API where the browser exposes it (secure contexts); otherwise a download link + file chooser. Over plain `http://<LAN-IP>` the app says so in the status bar, the start screen and the About dialog, and the downloads still work.
- Undo/redo everywhere (200 steps; typing in one field is coalesced into one step): features, parameters, sketch edits, dimensions.

**Keyboard**: Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y, Ctrl+S / Ctrl+Shift+S / Ctrl+O / Ctrl+N, E C R F H P M X O Z, 1–7 views, Del, Enter, Ctrl+Enter (finish sketch), `?` for the full list; sketch tools L R C A S O G P F D V. A **Penguin Suite** link (`../../`) is in the header and on the start screen.

## Demos (menu *Demos* or the start screen; each shows a rendered thumbnail)
1. **Mounting bracket** — L-bracket from two extrudes, a gusset with mirror, slot cut in the wall, patterned mounting holes, filleted plate corners and chamfered wall top. Parameters: `width, depth, thick, height, hole_d, inset, rib_t, rib_x, corner`. All sketches fully constrained.
2. **Involute spur gear** — true involute tooth outline generated from `module, teeth, pressure`; bore, hub, web recess mirrored on both faces, circular pattern of lightening holes, keyway; derived parameters (`pitch_d`, `root_r`, `hole_r`, …). Changing teeth 24→32 or module 2.5→3 rebuilds the gear.
3. **Electronics enclosure with lid** — two bodies. Rounded-rectangle sketches with tangent/equal/dimension constraints, hollow-out cut, screw bosses and pilot holes (2×2 pattern), USB port, vent slots (pattern), bottom-edge fillet loop, lid with lip, lid screw holes and a chamfer. `explode` slides the lid (0 = closed).
4. **Chess bishop** — profile of lines and two **splines** revolved about the axis, a revolved finial ball, and an angled mitre-slit cut (dimensioned by `slit_len`, `slit_w`, `slit_angle`).
5. **Pipe flange** — revolved profile with constrained dimensions, circular bolt pattern, concave neck fillet.

## What was tested
All tests drive the **built** app (`vite build` → `dist/`) in headless Chromium via puppeteer (`--no-sandbox`, SwiftShader WebGL), served from the sub-folder `/apps/penguin-cad/` and opened through a **LAN IP over plain http** (not a secure context: no File System Access API, so the download/file-input fallback is what was exercised). Screenshots were inspected and fixes made (see `shots/`).
- `tests/e2e/final.mjs` (28 checks): start screen, hub link, five thumbnails, every demo opened from its start-screen card **and** from the Demos menu (no feature errors, meshes present), shortcuts dialog (`?`, Esc), all menus, ortho toggle, editing a parameter in the table, diameter and length dimensions driving geometry, autosave → reload → “Continue last session”, and the no-WebGL path (clear message, model still builds).
- `tests/e2e/flow.mjs` (14): sketch → rectangle/dimensions (invalid expression rejected with a toast) → extrude → edit distance → parameter-driven distance → undo/redo → sketch on a picked face → rounded-rect → cut → fillet edge picking.
- `tests/e2e/flow2.mjs` (15): section plane, measure, edge pick + fillet changes volume, **save → new → open via file chooser → identical volume**, export STL / OBJ / STEP / SVG / DXF with content checks.
- `tests/e2e/flow3.mjs` (17): parameter changes on every demo (bracket width, gear teeth and module, enclosure lid/length, bishop height, flange bolts), revolve/mirror/move from the UI, duplicate, rollback, suppress, delete.
- `tests/e2e/tools.mjs` (14): line chain with auto H/V, arc, spline, slot, polygon, circle, drag a point under constraints, constraint buttons (including the explanatory error), undo inside a sketch, delete, corner fillet, Esc.
- Node tests: `tests/solver.test.mjs` (17 solver cases incl. rounded rectangle, slot, drag, 200-line timing), `tests/export.test.mjs` (10: STL/OBJ/STEP/SVG/DXF; the STEP files were re-read with the OpenCascade importer `occt-import-js`: cube, cylinder, ring with hole and 2 bodies gave the right face counts/volumes), `tests/model.test.mjs` and `tests/fillet.test.mjs` (every demo; fillets/chamfers change volume by the analytically expected amount, e.g. 320 mm³ for the bracket chamfer).
- `npx vite build` finishes with no warnings.

Run them: `npm run test:unit`; for the UI serve `dist/` (or `npm run dev`) on port 49640 and `PCAD_URL=http://localhost:49640/ sh tests/e2e/run-all.sh`.

## Known gaps / honest limits
- **STEP is faceted** (planar polygons as `FACETED_BREP`), not analytic NURBS/cylinders — the kernel is mesh-based. It imports into OpenCascade-based tools as a shell/solid of planar faces. Not tried in commercial CAD.
- **Fillet/chamfer** work on sharp edges between flat or smoothly curved faces (straight edges, circles, mixed chains). Corners where several filleted edges meet are mitred rather than blended with a spherical patch; very large radii that exceed a face give an error on the feature rather than a fallback. Edges are matched by position when parameters change; a big topology change may lose an edge (reported as a warning).
- Sketch tools missing: trim/extend, offset, sketch mirror/pattern, ellipse, text, projected edges. Splines are interpolating (fit points), not editable NURBS control points. Dimensions on spline fit points only.
- No loft, sweep, shell, thread, draft-on-face, multi-body assembly mates. Draft (taper) on extrude is a uniform-scale approximation (exact for circles, approximate for others).
- Joining only creates one body when the tool overlaps or touches; otherwise a new body is created.
- The kernel runs on the main thread; very heavy models (hundreds of thousands of triangles) will stutter on rebuild.
- Face sketches follow a face that moves along its normal; they do not follow a face that is re-created elsewhere.
- Touch/mobile gestures in the sketcher are not implemented; layout targets desktop widths ≥ 1100 px.
- In the pre-fillet edge-picking state the model is shown *before* the fillet (so the selectable edges exist); the result appears when you press Done.

## Design choices (look, layout, why)
- **Dark “ice & ink” theme** (deep navy surfaces, icy cyan accent, a single warm orange “beak” accent used for the hub link, selection, section and dimension annotations). CAD users stare at this for hours and the models (light steel blue, tan lid) stand out against it. System font stack only — nothing fetched at runtime.
- **Classic CAD layout**: menu bar on top, a ribbon whose contents change with the mode (modelling vs sketching), feature tree + parameters on the left, properties on the right, big viewport in the middle, status bar with rebuild time and file mode. The right panel becomes a sketch panel (solver status, options, dimension and constraint lists) while sketching so everything you need stays visible without modal dialogs.
- **Sketching happens in the viewport**: the 3D camera turns orthographic and snaps to the plane, the model is drawn translucent behind the sketch, and a canvas overlay does the 2D editing. This gives real context (you see the face you are sketching on) and avoids a separate 2D app. “Finish sketch” is the first, green button in the ribbon so it is never pushed off-screen.
- **Immediate features**: Extrude/Cut/Revolve create the feature with sensible defaults and select it, so you tweak numbers live instead of filling in a dialog. Every number is an expression field showing its evaluated value, which makes the parameter-driven nature visible.
- **Status is never silent**: toasts for every non-obvious outcome (invalid expression, conflicting dimension, download vs direct save, autosave unavailable, kernel/WebGL failure), red/amber badges on features, a persistent “files: download mode” note on non-HTTPS origins.
- **Start screen with real thumbnails** (rendered offscreen from the actual demo models) so the first impression is the product, not a blank canvas.
- **Plain-object project model** (JSON) with deep Svelte `$state` reactivity: easy to save/undo (snapshots), easy to inspect, and the same data structure is used by demos, tests and the solver.
