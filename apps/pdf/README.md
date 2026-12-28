# Penguin PDF

Read, mark up, fill in and reorganise PDF files in a browser tab. Nothing leaves your computer. Files, notes and form values
are written into the PDF itself, so any other reader shows them.

Run: `npm install`, then `npm run dev` (port 49110) or `npm run build` (writes `../../docs/pdf/`). Both first run
`scripts/copy-pdfjs.mjs` (copies the pdf.js cmaps, standard fonts, wasm and colour profiles into `public/pdfjs/`, so the
site serves them itself), `scripts/gen-icons.mjs` (bundles only the mdi icons the source names, into `src/icons.json`;
fails if a name does not exist) and `scripts/make-demos.mjs` (draws the four demo PDFs with pdf-lib into `public/demos/`).

URL parameters (so a link or a check opens a view directly): `?demo=report|application|magazine|review`, `&page=3`,
`&zoom=width|page|1.5`, `&mode=continuous|single|spread|cover`, `&rotate=90`, `&view=organize`, `&tool=highlight`,
`&find=text`, `&margin=pages|outline|find|comments|none`, `&dialog=info|split|keys`, `&theme=light|dark`,
`&family=tide|nocturne|whiteboard|graphite|sandstone`, `?gallery` (the kit's gallery, dev only).

## Where things are

| Path | What |
|---|---|
| `src/App.svelte` | The shell: top bar, margin pane, desk, docks; the command registry; URL parameters; drop zone |
| `src/components/Viewer.svelte` | The desk: one PanZoom world holding every page, the four layout modes, the page rail |
| `src/components/PageView.svelte` | One page: canvas, sharp detail canvas, pdf.js text layer, annotation SVG, form widgets, every pointer gesture |
| `src/components/Docks.svelte` | The square-unit clusters on the page: tools, style bar, page and zoom; page actions in Organize |
| `src/components/Margin.svelte`, `PageTiles.svelte` | Left pane: Pages (thumbnails, drag to reorder), Outline, Find, Comments |
| `src/components/Organize.svelte`, `Start.svelte`, `Dialogs.svelte`, `CommentCard.svelte`, `FormLayer.svelte`, `AnnotShape.svelte` | Page grid; start screen; dialogs; comment popover; AcroForm widgets; one annotation in SVG |
| `src/lib/model.js`, `doc.svelte.js` | The document model (sources, pages, annotations, forms, undo) and its reactive class |
| `src/lib/pdf/write.js` | Saving: a new PDF built with pdf-lib from the model (copyPages, annotation dictionaries with appearance streams, form transplant, outline, garbage collection, optional flatten) |
| `src/lib/pdf/importAnnots.js` | Reading markup annotations out of a file into the model, so they can be edited |
| `src/lib/pdf/appearance.js` | Annotation geometry and PDF drawing operators; `AnnotShape.svelte` draws from the same numbers, so screen and file agree |
| `src/lib/pdfjs.js`, `render.js`, `thumbs.svelte.js`, `search.js`, `find.js`, `outline.js` | pdf.js set-up, page rendering, thumbnails, text search, outline |
| `src/lib/links.js` | Links of a page (contents entries, web addresses): read from pdf.js, hit test; `actions.js` `followLink` follows them; `write.js` retargets them on save |
| `src/lib/layout.js`, `annots.js`, `pageOps.js` | Pure functions: page layout, hit tests and resizing, page list operations |
| `src/lib/app.svelte.js`, `actions.js`, `files.js` | App state, opening and saving, print; actions; the file pickers (File System Access, with input and download fallbacks) |
| `scripts/demos/` | The demo PDF generators: `report`, `application`, `magazine`, `review` (+ shared `pdfkit`, `charts`, `scenes`, `raster`, `noise`, `layout`) |
| `src/aviary/` | The Aviary kit, copied from the skill |
| `src/lib/sveltelib/` | PanZoom and MiniMap, copied from SvelteLib |

## Changes to the Aviary kit and SvelteLib

- `Dropdown.svelte`: new props `up` (the menu opens upward and rests on the trigger's top edge: the docks are at the bottom of the
  window) and `disabled`. Escape stops propagating once the menu has closed, so the app's own Escape (back to Select) does not also run.
- `app.css` sets `--menu-row-height` to half a square (the skill says menu rows are half a square; the kit's 18 px is not).
- Added from the skill's kit: `CommandPalette`, `KeyCombo`, `ShortcutBar` (not mounted), `commands.js`, `palette-search.js`.
- `PanZoom.svelte`: `getActions()` / `getViewport()`, `constrain`, drag-to-pan hook, animated `setViewport`, wheel line/page deltas. No zoom limits are set.
- Everything else is used as copied (all five theme families, light and dark).

## Limits that have a reason

- A page picture is at most 2^24 pixels (`MAX_CANVAS_PIXELS` in `render.js`): iOS Safari renders larger canvases blank. Past that, the visible part is drawn again as a sharp "detail" canvas, so there is no zoom limit.
- Password-protected files open for reading (their notes are shown, not editable), and saving them stops with a clear message: pdf-lib cannot read or write encrypted files.
- Signature fields are shown, not signed. Form JavaScript (calculate, format, validate) is not run: pdf.js scripting is not bundled.
