# Penguin Vector — build report

Penguin Vector is a browser-based vector design tool in the spirit of Illustrator and Figma. It is a static site built with Vite and Svelte 5. Everything is bundled: the fonts, the boolean-operation engine, the PDF writer and the SVG importer. It makes no network requests at runtime and works from any sub-folder (`base: './'`, output in `./dist`).

Run it with `npm i && npx vite build`, then serve `dist/` from any static host. For development use `npx vite --host 0.0.0.0 --port 49630 --strictPort`.

## What the app does

**Drawing and editing**
- **Pen (P):** click for corner points, click-drag for smooth points with bezier handles. Click the first point to close, Enter to finish, Backspace to remove the last point. Clicking an end of a selected open path continues it, and clicking a segment of a selected path adds a point.
- **Direct selection / node editing (A):**
  - Select, shift-select and marquee-select anchors.
  - Drag anchors and handles. Smooth handles stay collinear; hold Alt to break them.
  - Drag a curve segment to reshape it.
  - Double-click an anchor to toggle smooth/corner, and double-click a segment to add a point.
  - Delete removes selected points.
  - Shapes convert to editable paths the moment you edit a node.
- **Pencil (N):** freehand strokes are fitted with bezier curves. A smoothing slider sets the tolerance, and a stroke that ends near its start closes into a shape.
- **Shapes:**
  - Rectangle (R) has a live corner-radius dot on the canvas and a radius field.
  - Ellipse (E).
  - Polygon (Y) and star (S) are drawn from the centre; the drag angle sets rotation, and sides, points and inner ratio are editable.
  - Line (L).
  - Shift constrains and Alt draws from the centre.
- **Selection tool:**
  - Move, resize via 8 oriented handles (rotated shapes stay parametric), rotate from the corner zones (Shift snaps to 15°), Alt-drag to duplicate, marquee select.
  - Double-click enters group isolation mode.
  - Right-click opens a context menu.
- **Booleans:** union, subtract, intersect and exclude, plus compound paths, clipping masks, convert to path, and reverse direction. The engine is paper.js, so curves are preserved.
- **Gradients:** linear and radial, with a stop editor (add stops by clicking the bar, drag, delete, per-stop colour and alpha), angle control, and on-canvas handles. The Gradient tool (G) drags out a new direction.
- **Strokes:** width, caps, joins, miter limit, dash presets and custom arrays, and six arrowhead styles at either end with a scale. The line is trimmed so heads sit cleanly on the tip.
- **Effects:** opacity, 11 blend modes, drop shadow and Gaussian blur.
- **Text:**
  - Six bundled fonts (Inter, Playfair Display, Bebas Neue, Pacifico, Space Mono, Caveat), with weight, italic, alignment, tracking and leading.
  - Put text on a path, with an adjustable start offset.
  - Create outlines.
  - Edit text in an on-canvas editor.
- **Layers, groups, artboards:**
  - The layers panel is a tree with visibility, lock, rename, drag-and-drop reordering and re-parenting, and expand/collapse.
  - Group, ungroup and arrange are supported.
  - Multiple artboards can be created with the Artboard tool, duplicated with their art, moved by dragging their title with their art, resized, and given a background or made transparent.
- **Align and distribute:** align to selection or to the artboard, plus distribute by centres and by spacing.
- **Smart guides and snapping:** guides snap to object and artboard edges and centres, with magenta guides and neighbour-distance badges. There is optional grid snapping, and Ctrl suppresses snapping.
- **Canvas:** infinite pan and zoom (wheel pans, Ctrl+wheel zooms, Space-drag, Hand and Zoom tools), rulers, a live minimap with click-to-navigate, outline mode and an optional grid.
- **History:** undo and redo cover every document edit (drawing, transforms, inspector fields, panel toggles, artboard edits), with 70 levels.
- **Files:**
  - Save and load a `.pvec` JSON file. It uses the File System Access API where available; otherwise it downloads a file and opens through a file input.
  - Autosave to localStorage with "Continue last session".
  - Export SVG (fonts embedded), PNG (1–4×, transparent option) and PDF (vector) per artboard, or all artboards, optionally as a ZIP.
  - Import SVG, including by drag and drop.

## Demo documents

All demo art is original, hand-built from bezier paths. Open them from the start screen, which shows live thumbnails, or from the **Demos** menu.

1. **Logo Exploration Sheet** (2 artboards, about 230 objects): twelve logo concepts for the invented "Kestrel Studio", plus a presentation board with colour variants and a palette.
2. **Aurora Nights Poster** (2 artboards, about 570 objects): a layered festival poster with blurred aurora curtains, a halftone moon, text on a path, and a social-media crop.
3. **Floe Icon Set** (3 artboards, about 550 objects): 32 outline icons on a 48px grid, a gradient-chip version and a style guide with dashed keylines.
4. **Polar Twilight Scene** (2 artboards, about 840 objects): an illustrated penguin colony with aurora, reflections clipped to the water, and fog and snow.
5. **Strokes & Gradients Lab** (1 artboard): every stroke, arrowhead, gradient, boolean, font and shape feature on one sheet. The booleans on it are computed live by the engine.

## What I tested

Every item below was driven by headless Chrome through puppeteer with real mouse and keyboard input (`--no-sandbox`, SwiftShader flags), one browser at a time. I viewed the screenshots and fixed what I found. The scripts are in `tools/`:

- `e2e-draw.mjs`: all drawing tools, text, move, resize, undo/redo, Ctrl+Y.
- `e2e-edit.mjs`:
  - The four booleans, each with undo.
  - Node editing: anchor drag, smooth toggle, handle drag, delete and add point.
  - The gradient editor, stroke caps, joins, dashes and arrowheads, shadow.
  - Align, distribute, group, ungroup, duplicate, smart guides appearing during a drag.
  - Fonts, text on a path, create outlines.
  - Layers, artboards, and the Artboard tool.
- `e2e-more.mjs`:
  - Rotate and resize a rotated rectangle, and the corner-radius widget.
  - Group isolation, clipping masks, compound paths, eyedropper, gradient tool and handles.
  - Layer hide, lock, drag-and-drop reorder and rename.
  - Wheel zoom and pan, Space-pan, minimap navigation, outline and grid, the shortcuts dialog, the context menu.
- `e2e-extra.mjs`: inspector numeric fields with undo, polygon and star parameters, align to the artboard, re-editing text, lock and hide shortcuts, the opacity slider, pencil auto-close, artboard rename, autosave and "Continue last session".
- `e2e-io.mjs`:
  - **All 5 demos** open from the Demos menu with no errors.
  - Native-API save and open (stubbed picker).
  - The no-API fallback (download, then a real file chooser).
  - SVG, PNG and PDF downloads validated by their headers, plus a ZIP of all artboards.
  - SVG import.
- `e2e-lan.mjs`: runs against `http://<LAN-IP>:49630`, which is a non-secure context. It confirms `isSecureContext === false` and no `showSaveFilePicker`, and that the start screen and status bar explain the limitation. Save downloads the file, copy/paste and undo work without the Clipboard API, and PNG export works.
- `e2e-dist.mjs`: the built `dist/` served from `/apps/penguin/vector/`. It checks for no 404s and no external requests, that the "Penguin Suite" link resolves to `../../`, and that the bundled fonts are available.
- `test-svgimport.mjs`: 200 assertions, including a round trip of every demo through our own exporter and importer.
- `pdf-all.mjs`: exports every demo artboard to PDF. I rasterised the PDFs with PyMuPDF and compared them to the screen.
- `perf.mjs`: interaction timing on the 840-object scene.

`npx vite build` completes with no warnings.

## Known gaps

- **Text:**
  - Text is point text only; there is no area or threaded text.
  - There is no OpenType feature UI.
  - Only the six bundled fonts are available, because system fonts can't be relied on to export the same way.
- **Stroke and path tools:**
  - There is no outline-stroke or offset-path command (booleans on strokes use the centre line).
  - Stroke alignment is always centred.
  - There are no variable-width strokes or per-corner radii.
- **Colour:** it is RGB only (no CMYK or colour management).
- **Gradients:** there are no mesh gradients, and gradient transforms beyond the two endpoints and radius are not supported.
- **PDF:**
  - Text is converted to outlines, so it is not selectable.
  - Objects using blur or drop shadow are embedded as bitmaps at up to 2×.
  - Each artboard exports as a single page; there is no multi-page PDF.
- **SVG import:** `<image>`, `<mask>`, `<pattern>` and most filters are skipped or approximated, and arrowhead markers are not reconstructed.
- **Clipboard:** copy and paste is internal to the app, so you can't paste into other applications. This also keeps it working over plain http.
- **Touch and mobile:** the editor targets mouse and keyboard, and touch and pen input is not tuned.
- **Performance:** very large documents with many large blurred objects are heavy in a software-rendered browser. To keep dragging and zooming responsive, filters and blend modes are switched off while you interact and come back when you stop. In the headless SwiftShader run, dragging a group in the 840-object scene took about 200 ms per move, so check it on a real GPU.
- **History:** it is capped at 70 snapshots and is not saved with the file.
- **Browsers:** Ctrl+N, Ctrl+T and Ctrl+W are reserved by browsers, so New Document is Alt+N.
- **Debug hook:** `window.__pv` exposes the app state for the automated tests. It is read-only in intent, and I left it in on purpose.

## Design choices

- **Dark, cool-slate UI with ice-blue and beak-orange accents.** Artwork on the canvas stays the brightest thing on screen, as in Figma and Illustrator. The accents nod to the penguin theme: ice-blue is selection and active state, orange marks the corner-radius and gradient handles and the suite link. The look comes from the product name. I bundled Inter for the UI, so the interface renders identically everywhere without relying on system fonts.
- **Layout follows the conventions designers already know.**
  - A tool column sits on the left, with the single-key shortcut printed on each tool.
  - A contextual options bar runs along the top. It holds tool options, align and distribute, and zoom, so frequent actions are one click away.
  - A right column holds the inspector above and layers and artboards below, with a draggable splitter between them.
  - A rulers-and-canvas centre, with the minimap floating bottom-right (as in Figma's navigator) and a status bar showing file-access capability.
- **The start screen is a gallery, not a splash.** The demos are the best way to learn what the tool can do, so they get live-rendered thumbnails, and "Continue last session" appears when an autosave exists. It also states the file-access capability up front.
- **Direct manipulation first, panels second.** Every property has an on-canvas handle where one makes sense: the corner radius dot, rotate zones, gradient handles, curve-segment dragging and guide badges. The inspector adds exact numeric control, including drag-to-scrub labels.
- **One document model, rendered as SVG.** Geometry is baked (no per-object matrix) and shapes stay parametric until you node-edit them. The renderer produces the same SVG for the canvas, SVG export, PNG export and thumbnails. PDF is written from the same model, so exports match what you see.
- **Never fail silently.** Every file, export and boolean error becomes a toast that says what happened. On plain http (a non-secure context) the app says so, explains that Save will download instead, and keeps working. A global handler catches anything unexpected.
- **Interaction stays responsive on heavy art.** Hit-testing uses cheap control-box rejection and is throttled to one pass per frame. The minimap re-renders only when a commit lands. Filters pause while you drag, pan or zoom, then return.
