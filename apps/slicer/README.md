# Penguin Slicer

A 3D-printing slicer that runs in the browser. Load models, place them on the plate, slice, look at the print layer by layer, export G-code.

## Run

```
npm install
npm run dev      # http://<lan ip>:49280
npm run build    # writes ../../docs/slicer
npm test         # engine, formats, G-code parser, demos, end to end (about 140 s)
```

URL parameters: `view=prepare|preview`, `theme=light|dark`, `family=nocturne|whiteboard|graphite|tide|sandstone`, `demo=<id>`, `dialog=help|serial`.

## Layout

| Folder | What is in it |
|---|---|
| `src/engine/` | The slicer. Triangle soup in, G-code text out. No DOM, runs in node and in the worker. `settings.js` holds the schema every settings control is made from. |
| `src/worker/` | The module worker: `sliceObjects`, then `parseGcode`, then typed arrays go to the page. |
| `src/formats/` | STL (binary and ASCII), OBJ, 3MF readers and writers. |
| `src/gcode/` | G-code parser, verifier and statistics. The preview draws what the parser reads, so a foreign G-code file previews the same way. |
| `src/demos/` | Generated models and the demo projects. |
| `src/viewport/` | three.js: the model view (`scene.js`) and the toolpath renderer (`toolpath.js`, one instanced box per extrusion segment). |
| `src/store/` | The one `Store` (models, settings, profiles, undo history, slice result, preview state). |
| `src/lib/` | Commands (`actions.js`), placement maths, profiles, files, project format, shortcuts, serial link. |
| `src/aviary/` | The Aviary kit, copied from the skill (see below). |
| `tests/` | `node tests/run.mjs` runs every file. |

Coordinates: origin at the front-left corner of the bed, +X right, +Y back, +Z up (the G-code convention). The origin offset for printers with a centre origin is applied when the G-code is written.

## Kit changes

The kit was copied into `src/aviary/` on 2026-12-21 and changed in these places.

- `svelte/Dropdown.svelte`, `svelte/SearchableDropdown.svelte`: icons are imported one at a time (`lucide-svelte/icons/chevron-down`, `/search`) instead of from the barrel, which pulled every icon into the bundle.
- `base.css`: added `--weight-bold` and `--search-underline-offset`. The matched-letter styling reads them and the kit did not define them. (Later kit versions define them too.)
- Not copied: the command palette, shortcut bar and registry that were added to the kit later. Shortcuts here live in `src/lib/shortcuts.js` and the help dialog.

App-level additions (outside the kit folder, in `src/app.css` and `src/components/`):

- Tokens `--thumb-width`, `--fill-mix`, `--setting-cell`, `--unit-width`, `--line-number-width`, `--swatch-size`.
- `.theme-toolbar.vertical`, a one-square-wide vertical bar for the layer slider.
- `Slider.svelte` (themed, horizontal or vertical), `MenuButton.svelte` (a Dropdown that runs commands), `PromptDialog.svelte`.

## Limits

The app sets no limit on model count, triangle count, layers, undo depth or profile count. The only bounds are the ones the physics or a file format force, and each has a comment beside it (for example the minimum layer height in `engine/settings.js`, where each setting with a minimum carries a `why`).

## Not done

- Web Serial sending is experimental and untested on a real printer. It needs a secure context (https or localhost) and a Chromium browser; the dialog says so when it is not available.
- The engine has no gap fill, no combing, grid-only support, no special bridge flow; vase mode prints the largest island only; estimates ignore heat-up time.
- No mesh repair beyond closing open contours. Open or non-manifold meshes get a notice.
