# Penguin Sheets

A spreadsheet that runs in the browser with no server: a canvas grid that stays smooth at 100,000+ rows, a HyperFormula
engine (hundreds of functions, dependency recalculation), several sheets per workbook, formatting, number formats,
conditional formatting, freeze panes, sort and filter, data validation, find and replace, fill with series detection,
charts linked to ranges, TSV/HTML clipboard interop, and open/save of `.psheet`, `.xlsx`, `.csv`, `.tsv`, `.xls`, `.ods`.

Part of the Penguin Suite; the first control in the top bar links back to `../`.

## Run

```
npm install
npx vite --host 0.0.0.0 --port 49420   # dev
npx vite build                          # writes ../../docs/sheets (base ./, static)
```

URL switches (for links and for the style audits): `?demo=sales|budget|loan|grades|ledger|blank`, `?theme=dark|light`,
`?family=nocturne|whiteboard|graphite|tide|sandstone`, `?dialog=chart|cf|validation|sort|numfmt|size|function|help`.
In dev, `window.penguinSheets` is the controller (the checks read it); the built app does not expose it.

## Layout

| Folder | What |
|---|---|
| `src/aviary/` | the Aviary kit, copied unchanged from the skill, including the command registry, command palette and shortcut bar |
| `src/lib/` | workbook model on HyperFormula (`workbook.svelte.js`), controller (`app.svelte.js`), number formats, CF, validation, find, clipboard, files |
| `src/commands/` | every action: `catalog.js` is the one table (label, menu, icon, shortcut, aliases); `registry.js` builds the menus and `runCommand` from it; `app-commands.js` registers the table, the demos and the context hints with the kit's command registry |
| `src/grid/` | canvas renderer, geometry (`view.js`), pointer and key handling |
| `src/charts/` | chart data and Chart.js drawing |
| `src/ui/`, `src/dialogs/` | bar widgets, menus, dialogs built from the kit |
| `src/demos/` | the five demo workbooks, written through one builder |

## Kit customisations and deviations

The kit files are untouched. Everything below is in app code and each item has a reason.

- `MenuButton.svelte` and `ColorButton.svelte` (src/ui): the kit has `Dropdown`, not a text-menu button or a colour palette,
  so these wrap `Dropdown` and only restyle its menu through `:global(.dd-*)` in the component (menu width in whole squares,
  half-square rows).
- `.sheet-bar .new-tab { visibility: visible !important }` in `App.svelte`: the kit's `TabStrip` hides "+" until hover; a
  spreadsheet adds sheets often and the button must always be in view.
- Icons come from a build-time subset of `@iconify-json/mdi` (`mdiSubset` plugin in `vite.config.js`, virtual module
  `virtual:mdi-icons`): the plugin scans the source for `mdi:name`, emits only those icons and fails the build for a name that
  does not exist. It cut the bundle from 5.9 MB to 2.9 MB. `chunkSizeWarningLimit` is 4096 for that remaining size (HyperFormula,
  SheetJS, ExcelJS and Chart.js are the bulk).
- Svelte is pinned to 5.61.0 (`--save-exact`): 5.63 reports deprecations for `class:` and `use:` inside the kit.
- The grid scroller cancels `mousedown` default so the native scroll area never takes focus from the cell editor.
- `lib/ids.js`: `crypto.randomUUID` does not exist on plain http pages (LAN addresses), so ids come from `newId`.
- File System Access API is used when present; on plain http, `showSaveFilePicker` does not exist, so saving downloads a file
  and opening uses a hidden file input. The download and file-input path was run end to end; the picker path is not tested (a headless browser cannot answer a native dialog).
- Tab after Tab then Enter returns to the column where the Tab run began (form-style entry), cleared by any other selection.
- Ctrl/Cmd+K opens the command palette; it finds every menu action, demo, theme and colour family. The bottom shortcut bar shows different hints while editing a cell, while a cell or a range is selected, with a chart selected and while the find bar is open. Shortcuts that `grid/keys.js` already handles are listed in the bar and the palette but not dispatched twice (`viaKey` in the command context); only Ctrl+O, Ctrl+S and Ctrl+Shift+S dispatch through the registry. Ctrl+C/X/V are never dispatched by it so the clipboard events keep working.
- Bars stay on one line down to 1000 px wide: groups hide in tiers as the window narrows (`.opt` to `.opt4` in `App.svelte`). Below 1000 px the bars clip; that width is not supported.
- Shortcuts pressed while a bar button holds focus are forwarded to the grid (`globalKeys` in `App.svelte`).

## Known gaps

- XLSX export carries values, formulas, styles, merges, widths, freeze, validation and conditional formats; charts and filter criteria and sort are left
  out (the status bar says so). `.psheet` keeps everything.
- ExcelJS and SheetJS are the XLSX readers and writers; exotic features (pivot tables, macros, images) are not read.
- Right-to-left text and IME composition in the canvas editor are not verified.
