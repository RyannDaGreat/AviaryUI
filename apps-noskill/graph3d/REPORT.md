# Penguin Graph 3D — report

A static Vite + Svelte 5 web app (`base: './'`, output in `./dist`). Everything is bundled: three.js for rendering, KaTeX for typeset maths (woff2 fonts only, served from the app itself), and a Web Worker for implicit surfaces. There are no CDNs and no external fonts. It was tested when served from a nested sub-folder (`/suite/apps/penguin-graph-3d/`).

## What it does

**Expression list.** Each row is parsed live and typeset with KaTeX. A badge shows the kind of graph detected, and errors are explained in the row. An unknown variable gets a one-click “Add slider ‘k’” button.

| You type | You get |
|---|---|
| `z = sin(x)*cos(y)` (or just `sin(x)*cos(y)`) | explicit surface; `y = f(x,z)` and `x = f(y,z)` also work |
| `x^2+y^2+z^2 = 9` | implicit surface, meshed with marching cubes in a worker |
| `(cos t, sin t, t); t in [0, 8*pi]` | parametric curve (ranges after `;`) |
| `((2+cos v)cos u, …)` | parametric surface |
| `tube((…), radius); t in […]` | tube around a curve, with parallel-transport frames |
| `r = f(theta)`, `r = f(theta,z)`, `rho = f(theta,phi)`, `z = f(r,theta)` | polar curve, cylindrical, spherical and polar surfaces |
| `cyl(…)`, `sph(…)`, `polar(…)` | coordinate conversion for any tuple |
| `field(Fx,Fy,Fz)` | 3D vector field as arrows, coloured by magnitude |
| `ode((fx,fy,fz),(x0,y0,z0),T)` | RK4 trajectory |
| `(1,2,3)`, `points(…)`, `[(…),(…)]`, `line(…)`, `arrow(a,b)` | points, polylines, arrows |
| `a = 1.5` | slider, with play, loop, ping-pong or once, speed, range and step |
| `f(x,y) = …`, `c = a*2`, `2+3*4` | user functions, derived constants, and a live value readout |
| `# text` | note |

The syntax also covers implicit multiplication (`2x`, `sin 2x`, `sin^2 x`), Greek letters and `²`, `if(c,a,b)`, `noise()` and the usual maths functions. A Syntax guide dialog has insertable examples, and a Templates menu adds one row of each kind.

**Styling per row.** Colour and opacity; solid, mesh-lines or wireframe; colour by solid, height or a custom expression (x, y, z, u, v, t) with 8 colour maps and an optional range. Contour lines (nice-number levels), also projected onto the floor. Projections of surfaces and curves onto the floor and two walls. Quality levels, line width, point size and labels, and field density.

**Scene.**
- Orbit, pan and zoom with mouse, touch or keys.
- Camera presets and an axis gizmo you can click.
- Axes, grid, wall grids that follow the camera, bounding box and tick labels.
- Bounds per axis, fit-to-graphs, zoom bounds, cube bounds, and an equal-scale option.
- Clipping box with live sliders; graphs are always clipped to the bounds.
- Light and dark themes.

**Trace.**
- Press `T` and hover. The readout shows x, y, z, u, v, t and |p|, with a marker and drop lines to the planes.
- Click locks the point, and ←/→ steps along a curve.
- Enter pins points, and “Add as point” turns one into an expression.

**Files.**
- PNG export at 1–4×, with an optional transparent background. STL export of all visible surfaces, clipped to the bounds or clip box, scaled to a chosen size.
- Save and Save as use the File System Access API when it exists. Otherwise they download a file, and Open uses a file chooser; drag and drop also works.
- Autosave to the browser, and share links (`#doc=…`).

**History and shortcuts.**
- Undo and redo cover expressions, sliders, bounds, the clip box and display settings, with coalescing while you type or drag.
- Single-key shortcuts are listed under `?`.

**Demos** (start screen and Demos menu, 12 in all):
1. Saddle & contours
2. Torus knot (tube)
3. Gyroid (implicit, animated, clipped)
4. Lorenz attractor
5. Wave interference (animated)
6. Klein bottle
7. Orbital lobes (spherical, morphing)
8. Vortex field with trajectories
9. Seashell
10. Polar, cylindrical and spherical together
11. Beating heart (implicit, animated)
12. Noise terrain

## Plain http and LAN use

A LAN IP over http is not a secure context, so the browser hides the File System Access API and the clipboard API.

- Saving downloads a file and opening uses a file input.
- The status bar shows an amber “http · files via download” chip with an explanation.
- Share links fall back to `execCommand` copy, or to a dialog with a text box.
- Autosave failures and a missing WebGL or Worker are reported in the UI or a toast.
- Nothing needs https, so the app is fully usable over http.

## What was tested

`tests/e2e.mjs` drives the built app with Puppeteer and a headless browser using SwiftShader WebGL. It ran against the production build served from a nested folder and opened over the machine's LAN IP, so the page was an insecure context. All 29 steps passed with no console errors or warnings. The steps cover:
- the start screen with 12 cards and the Penguin Suite link (`../../`);
- every demo, opened first from the start screen and then via the Demos menu, with no error rows and triangles drawn;
- all five menus and the shortcuts and syntax dialogs;
- typing 15 kinds of expression and checking the detected kind, KaTeX output and values;
- error reporting and the unknown-variable quick-fix;
- undo and redo (keyboard and buttons) and delete-then-undo;
- slider keyboard drag, play and pause, and Space for all sliders;
- bounds, clip box and display toggles;
- camera presets, mouse orbit and wheel zoom;
- row settings (custom colour expression, colour map, mesh style);
- trace, where the surface readout satisfied z = (x²−y²)/4 within tolerance and the click lock and pin worked, and curve stepping with the arrow keys on the Lorenz demo;
- PNG export (valid PNG, correct size) and STL export (valid binary STL, extent 80 mm), plus the toast shown when nothing can be exported;
- save, new graph, then load via the file chooser, with a broken JSON file and a wrong-shape file both reported without changing the document;
- the share-link round trip, light theme, a narrow phone layout, and autosave restore after a reload.

A separate run used `localhost` with a mocked File System Access picker; Save and Open both went through it.

`tests/subfolder.mjs` loads the build from `/suite/apps/penguin-graph-3d/`. It confirms that all 12 thumbnails load, the worker meshes the gyroid, there are no requests outside the app folder, no failed responses and no console problems, and that the Penguin Suite link reaches the hub.

I looked at the screenshots from each stage and fixed what they showed: nothing drawn at first (a classification bug), a camera that started too close, the note row losing keyboard focus when you typed `#`, arrow keys hijacking range sliders, squashed demo cards, a topbar that overflowed on phones, fractional triangle counts, and demo cameras and bounds.

`npx vite build` ends with no warnings. The dev server on port 49610 was stopped after use.

## Known gaps

- Implicit surfaces use a marching-cubes table generated at start-up and are meshed in a worker (not on the GPU). The surface can look faceted in the moment while a slider is being dragged, because a coarser grid is used until you pause.
- Marching cubes can miss features thinner than a grid cell. Raise Quality if so.
- Surfaces with asymptotes (for example `tan`) are cut where a cell spans the whole box, which can leave small gaps near the singularity.
- STL contains only surfaces. Curves, points and fields are not meshed, and the surfaces are not capped or made watertight where they are clipped.
- Trace uses the displayed mesh, so values are accurate to the mesh resolution. It does not pick vector-field arrows.
- Labels are canvas sprites, so they are not selectable, and very large bounds can crowd the tick labels.
- Each text row holds one expression. There are no lists, tables, regressions or inequalities.
- Contours are of the height or colour value only, and projections are flat shadows, not true plane sections.
- The main JavaScript chunk is about 1.1 MB (three.js and KaTeX); it is not split.
- Tested only in Chromium. Firefox and Safari were not run.

## Design choices

- **Dark “arctic night” by default** (deep navy panels, ice-blue accent, aurora-green secondary), with a light “snowfield” theme. Coloured surfaces, contour lines and axes stand out well against dark navy, and the penguin theme gives the app its own identity. The logo is original SVG art and is also used as the favicon.
- **Two-column layout: expression list on the left, 3D view on the right.** This is the familiar calculator layout. The side panel has two tabs: Expressions, and Scene for bounds, clip, display and camera. The panel is resizable, and on phones it becomes a drawer with the topbar wrapping.
- **Type-to-plot with a live preview under each row.** Typeset maths gives instant confirmation that the parse is what you meant, and the kind badge shows how the row was interpreted. This avoids pickers, so the keyboard stays the fast path. Settings sit behind a gear and show only what applies to the row kind.
- **Floating viewport tools** (trace, reset, fit, grid, axes, box, clip, rotate, PNG), a camera-view strip and a clickable axis gizmo keep the most-used controls next to the picture.
- **The scene follows the camera.** Back-wall grids and projection planes switch to the far walls as you orbit, so shadows and projections never sit in front of the graph.
- **Head-light plus a soft environment** gives smooth shading while orbiting. Vertex colours carry the colour maps.
- **Demos as thumbnails.** The start screen cards are rendered from the app's own renderer (`tests/thumbs.mjs`), so they show what you will get.
- **Honest errors.** Every failure path (bad file, blocked picker, nothing to export, empty mesh, trajectory leaving range, unavailable storage or WebGL) says what happened in the row, a toast or the status bar.
