# Penguin Slides — report

A presentation editor that runs entirely in the browser. Static site, Svelte 5 + Vite, no CDN, no runtime font downloads
(all fonts are bundled, latin subset), nothing leaves the user's computer. Built to `./dist` with `base: './'`, so it
works from any sub-folder (`/anything/penguin-slides/`). The top bar and the start screen carry a **Penguin Suite**
link to `../../`.

```
npm install
npx vite build                                   # -> dist/
npx vite --host 0.0.0.0 --port 49510 --strictPort  # dev server
node tests/ui1.mjs …                              # browser tests (puppeteer), see "What I tested"
```

## What the app does

**Editing**
- Slide sorter: left filmstrip and a full-screen grid view, both with pointer-driven drag-to-reorder and a drop marker; context menu (new / duplicate / delete / hide / move); thumbnails scroll to the current slide.
- **Masters, layouts, themes**: 4 masters (Clean, Bold Band, Frame, Soft Gradient) × 8 layouts (title, content, section, two-content, comparison, title-only, big statement, blank). *View → Slide master* edits master decoration and each layout's placeholders (geometry, fonts, size, colour, alignment, background); add/delete layouts and masters; slides inherit placeholder geometry and text style, so edits propagate. 8 themes (colours + heading/body fonts); every colour in the file is a theme token, so switching theme re-colours the whole deck; custom colours/fonts per theme.
- **Text**: contenteditable rich text — bold/italic/underline/strike, font family (8 bundled fonts), size, colour, alignment, vertical alignment, line spacing, bullets, numbering (with nesting levels and Tab / Shift+Tab), paste as plain text. Formatting applies to the selection while editing, or to the whole object when it is only selected. Text boxes grow to fit.
- **Shapes** (26 kinds): fill (none/solid/gradient), outline (colour/width/dash), shadow, opacity, adjustable corner/point radius, text inside, rotation, flip.
- **Connectors**: straight / elbow / curved, 5 arrow-head styles, glued to a shape's connection dots — they follow when shapes move or resize.
- **Images**: file picker, drag-and-drop, paste from clipboard (large images are down-scaled); interactive **crop** (drag edges, drag the picture inside the frame, aspect presets), masks (square / rounded / circle), border, shadow, alt text.
- **Tables**: insert 2×2 … 6×5, edit cells in place, add/remove rows and columns, drag column/row borders, header & banded rows.
- **Charts**: column, bar, line, area, pie, donut (+stacked, smooth, labels, legend, grid, title). *Edit data* opens a spreadsheet-style grid (add/remove rows and series, per-series colour, paste from a spreadsheet); the chart updates live.
- **Arrange**: align (6) and distribute (2), z-order (4), group/ungroup, duplicate, copy/paste, nudge with arrow keys, multi-select (shift-click, marquee), resize/rotate handles (rotation-aware), Alt = no snap, Ctrl-drag duplicates.
- **Guides and snapping**: magenta guides to slide edges/centre and to other objects' edges/centres while moving, resizing and drawing; optional 20 px grid.
- **Undo/redo everywhere**: every edit (objects, text, notes, chart data, themes, masters, animations, transitions, slide order…) is one history step; typing in a text box is one step per editing session (native undo inside the box).

**Animation and presenting**
- Entrance (appear, fade, fly, zoom, wipe, spin, bounce, float), emphasis (pulse, grow, spin, teeter, flash) and exit (disappear, fade, fly, zoom, wipe) effects with direction, trigger (on click / with previous / after previous), duration and delay. **Timing pane**: one bar per effect on a time ruler; drag a bar to change its delay, drag its edge to change its duration; the Animate tab has the ordered list, reordering and a live *Preview*.
- 10 slide transitions (fade, push, wipe, cover, uncover, zoom, flip, split, dissolve) with direction and duration, "apply to all", optional auto-advance after N seconds.
- **Slideshow** (F5 / Shift+F5): full-screen (falls back to filling the window if the browser refuses), click / keys to advance, back-step restores animation state, jump to slide by typing a number, B/W blackout, laser pointer, pen (E erases), hidden slides skipped.
- **Presenter view** (Alt+F5): live current slide with animations, next-slide preview, speaker notes (adjustable size), elapsed timer (pause/reset), clock, and **Open audience window** — a second window that stays in sync through `BroadcastChannel` (works on plain http).
- Speaker notes per slide.

**Files**
- **Save / Open** `.pslides` (JSON; images embedded). Uses the File System Access API where it exists *and* the page is a secure context; otherwise a download + file chooser. When the page is opened over plain http (e.g. from a LAN IP) the start screen shows a notice and the first save/open explains why the download fallback is used — nothing fails silently. Autosave to `localStorage` with a "Continue where you left off" button (and a warning toast if the browser storage is full).
- **Export PowerPoint (.pptx)** via pptxgenjs + post-processing: native editable text/shapes/tables/charts, images with crop and masks, notes, backgrounds, master/layout decoration flattened onto slides, **transitions and entrance/emphasis/exit animations written as PowerPoint timing XML**. Layout, text, charts and images were verified by converting to PDF with LibreOffice and comparing against the editor; the transition/animation XML was checked for well-formedness and structure only — I could not open it in real PowerPoint.
- **Export PDF**: File → Export PDF opens the browser print dialog on a print layout (one 16:9 page per slide, backgrounds on); choose "Save as PDF".

**Demos** (start screen cards and the *Demos* menu)
1. **Dayloom product launch** — 14-slide keynote for an invented circadian desk lamp: shape-built hero art, glued-connector flow diagram that builds step by step, feature grid, line chart, pricing table, roadmap, TAM rings, the ask.
2. **The Carbon Cycle** — 14-slide science explainer: pie, bar, line and donut charts from real rounded figures, a connector diagram that animates through the cycle, equation slides, click-to-reveal quiz, nine different transitions, chained entrance/emphasis effects.
3. **Salt & Stone** — 14-slide photo essay. The "photographs" are original procedurally generated SVG landscapes (seven scenes, seeded) shown full-bleed, in cropped collages, polaroids, a circle-masked pair, a filmstrip and a route map; varied transitions.
4. **Penguin Slides tour** — 12-slide feature tour that doubles as documentation (themes/masters, rich text, shapes, connectors, tables, charts, grouping, crop, animations, transitions, export, shortcuts).

All content is original; no third-party names, logos or imagery; there are no payment or password fields anywhere.

**Keyboard**: Ctrl+S/O/Shift+S, Ctrl+Z / Ctrl+Y (Ctrl+Shift+Z), Ctrl+X/C/V/D, Delete, Ctrl+A, Ctrl+G / Ctrl+Shift+G, Ctrl+] / [ (with Shift: front/back), Ctrl+B/I/U, Ctrl+L/E/R, Ctrl+M new slide, Ctrl+Shift+D duplicate slide, arrows (Shift ×10), Enter/F2 edit, F5 / Shift+F5 / Alt+F5, Ctrl+P, Ctrl+0/+/−, `?` for the full list (also under Help).

## What I tested (all by driving the built-in UI headless with puppeteer; screenshots reviewed by eye)

`tests/*.mjs` (run against the dev server on :49510; `tests/lib.mjs` has the helpers):
- `ui1` text editing with live formatting (italic + size inline), bullets, numbering, table cell editing, chart dialog → edit data → change chart type.
- `ui2` draw shapes, elbow connector glued to two shapes and following a moved shape, multi-select, align, group/ungroup, z-order, image import through the file input, crop mode + handle drag, delete / undo / redo, new + duplicate slide, drag-reorder slides in the filmstrip.
- `ui3` Demos/Help menus, shortcuts dialog, add animations, timing pane (trigger change, bar drag), live preview, transitions (apply to all), layout switch, theme switch, **master view** (add a decoration to the master → appears on slides), slideshow (F5, steps, back, Esc), presenter view (notes, next-slide preview), **save → download** and **open via file input**, PPTX export download.
- `ui4` **plain-http LAN address (http://<lan-ip>:49510)**: `isSecureContext === false`, start-screen notice, save falls back to a download with an explanatory toast; **secure context with a stubbed File System Access API** (save + open through `showSaveFilePicker` / `showOpenFilePicker`); smart-guide snapping, rotate handle, resize of a rotated shape, arrow-key nudging, duplicate/copy/paste, slide sorter grid, right-click menu.
- `ui5` **PDF**: print media → `page.pdf()` gives one page per slide; **audience window**: opens, receives the deck, follows the presenter's slide changes.
- `ui6` undo of a text edit, table column/row border drag, selecting a connector by clicking it, text inside a shape via Enter, text-box tool with auto-grow.
- `demos-all` for **each of the four demos**: opens from the start card, screenshots every slide, runs the whole slideshow with every animation and transition to the end, exports PPTX, saves a `.pslides`, loads it back and checks that the deck JSON is byte-identical, and checks for console / page errors (none).
- `tests/pptx/run.mjs` (written with the exporter): XML well-formedness of every part, slide/chart/notes counts, shape-id uniqueness, timing/transition ordering. Exported decks were also converted with LibreOffice → PDF → PNG and compared against the editor.
- `dist.mjs`: the **production build served from a nested sub-folder** (`/a/b/ps/`): start screen, bundled fonts actually load, `Penguin Suite` link, all four demos open, lazy-loaded PPTX exporter chunk works, no failed requests or console errors.
- `npx vite build` finishes with no warnings (style-only Svelte a11y/deprecation notices are filtered in `vite.config.js`; real warnings are not).

## Known gaps
- 16:9 only (1280×720 units); no 4:3 / custom slide size.
- No find/replace, hyperlinks, sections, outline view, comments, SmartArt, video/audio, equation editor, format painter, rulers/user guides, equal-spacing guides.
- Animations apply per object (not per paragraph or per chart series). Animations on a **group** are not exported to PPTX (the group is flattened); the "flash" emphasis and "bounce" entrance degrade (skipped / fade) in PowerPoint. Auto-advance timing is not exported.
- Master/layout inheritance is by *copy-on-edit*: a layout's placeholder geometry flows to slides that were not moved by hand; in the PPTX every slide carries its own flattened copy of master decoration (no PowerPoint master is built).
- The eight bundled fonts are not embedded in the PPTX; PowerPoint substitutes if they are missing on the viewer's machine.
- PDF export uses the browser print dialog (the user chooses "Save as PDF"), so margins/orientation depend on the print settings chosen there; the page size is declared in CSS (`@page`).
- The procedural art is plain SVG (no filters, so it rasterises in ~100 ms); for display it is rasterised once to a bitmap, and for PPTX export once to a JPEG, so an exported photo deck is ~10 MB. Opening the photo deck on a software-rendered headless Chrome takes ~2 s.
- Not tried on Safari or Firefox (only Chromium via puppeteer); the code uses standard APIs (Web Animations, BroadcastChannel, File System Access with fallback) but `execCommand`-based text formatting is the least standardised part.
- Touch input is not a design target.

## Design choices (look and layout)
- **Familiar frame, quiet chrome.** The layout is the PowerPoint/Slides mental model — menu bar, one toolbar row, filmstrip on the left, canvas in the middle, a contextual inspector on the right, notes under the canvas, timing pane docked at the bottom — so nothing needs explaining. Chrome is neutral (navy top bar, white panels, pale blue-grey workspace with a faint dot grid) so slide content is the only strong colour; the single accent is an "arctic" blue with an orange "beak" accent reserved for the primary *Present* button and the connection dots.
- **Right panel instead of a ribbon.** A ribbon would hide controls behind tabs; a three-tab inspector (Format · Animate · Slide) always shows the properties of exactly what is selected, and the Slide tab keeps layouts, theme, background and transition together.
- **Everything is a theme token.** Colours are tokens (`accent1`, `bg2`…), not hex, in demos and masters, so a demo can be re-themed in one click and dark/light variants work without per-slide fixes. The presets pair fonts with colours (Space Grotesk/Inter, Playfair/Lora, Poppins, Bebas Neue…) rather than offering free-floating font choices.
- **One renderer for everything.** The editor canvas, thumbnails, slideshow, presenter view, print layout and demo cards all render the same DOM/SVG component at 1280×720 and scale it with a CSS transform, so what you edit is exactly what you present and print; shapes are SVG paths and charts are generated SVG (no chart library), which also keeps the bundle small (≈395 KB app + 395 KB lazily-loaded exporter, before gzip).
- **Direct manipulation first.** Handles scale inversely with zoom so they stay 10 px, guides are drawn at 1 px, text edits in place, crop works on the picture itself, and tools reset after one use — dense but unsurprising.
- **Fail loudly, never silently.** Every failure path (unsupported file API, blocked pop-up, blocked fullscreen, full storage, bad file, export errors) produces a toast that says what happened and what to do instead.
- **Data model kept small and explicit** (documented at the top of `src/lib/model.js`), which let separate pieces — the PPTX exporter, the demo decks and the editor — be built in parallel against the same contract.
