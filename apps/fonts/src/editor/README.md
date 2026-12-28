# Penguin Type editor

The font editor half of Penguin Type. Open a library font or a font file, draw and edit outlines, set metrics and kerning,
export an OpenType or WOFF2 file, save a project and come back to it later.

The app imports only `./editor/api.js` and mounts `<EditorView active={boolean} />` (kept mounted, hidden under other views;
keys act only while `active`).

## Public API (`api.js`)

| Export | Does |
|---|---|
| `editorStatus` | `$state` `{hasFont, dirty, name}` for the shell |
| `openLibraryFont(entry, key)` | opens one bundled style of a catalogue family |
| `openLocalFile(file)` | opens a TTF, OTF, WOFF, WOFF2 or a saved project (decided by the first byte) |
| `newFont(familyName)` | an empty font: `.notdef` and space |
| `openProject(text)` | opens project JSON text |
| `loadEditorDemo(id)` | `"edited-variant"` or `"from-scratch"` |

Every function throws an `Error` with a plain message when it fails; the editor's own buttons show it in a banner and the
status bar. Nothing is swallowed.

## Structure

| File | Role |
|---|---|
| `pathmodel.js` | contours, points, segments, hit tests, pen steps, transforms (pure, `@example`s) |
| `fontdoc.js` | the immutable document, every edit as a pure function, project save and load |
| `kerning.js`, `layout.js` | reading kerning out of a font; laying text out with kerning and substitutions |
| `sfnt.js`, `gpos.js` | byte-level table directory, `kern` table, GPOS kerning table |
| `export.js`, `load.js`, `ot.js` | OTF and WOFF2 export; reading font files; the opentype.js entry |
| `store.svelte.js` | `editor`: all state (runes) and every action; undo and redo |
| `EditorView.svelte` | file bar, layout, shortcuts, start screen |
| `GlyphList`, `GlyphCanvas`, `Inspector`, `PreviewPane`, `LibraryPicker`, `Prompt`, `Field`, `VirtualList` `.svelte` | the panels and dialogs |
| `editor.css` | the `--editor-*` tokens |
| `editordemos.js` | the two demos, built by calling the same store actions the buttons call |

## Document and history

`doc = {meta, glyphs, kerning, subs, gsub}`; it is never mutated. `commit(next, label)` pushes the old document on the undo
stack. A drag keeps its outline in `editor.live` and commits once on release, so a drag is one undo step.

* Glyph: `{name, unicodes, advance, cmds, added?, edited?}`. `cmds` are opentype.js path commands (M L Q C Z) and are the
  source of truth. A glyph read from a font parses its outline lazily.
* Contours (the editing view of `cmds`): `{closed, pts: [{x, y, t: "on" | "q" | "c", smooth?}]}`. `pts[0]` is on-curve;
  control points of the closing segment are at the end of the array.
* Quadratic stays quadratic in the editor, in the project file and in the preview. Only the exporter converts, because the
  OTF writer is CFF (cubic).
* Kerning: `{"left|right": value}` by glyph names. Class kerning in a font is expanded into pairs for glyphs that have a character.
* `subs`: `{feature, from, to}` single substitutions under `ss01` to `ss20` or `salt`. Everything else in the font's own GSUB is carried unchanged.

## Project format (`*.penguintype.json`)

```
{ "format": "penguin-type-project", "version": 1,
  "meta":   {unitsPerEm, ascender, descender, xHeight, capHeight, weightClass, ..., names: {fontFamily, fontSubfamily, ...}},
  "glyphs": [{name, unicodes, advance, outline: "M0 0L10 0Q5 5 10 10Z", added?, edited?}],
  "kerning": [[left, right, value], ...],
  "subs":   [{feature, from, to}],
  "gsub":   <the font's own GSUB table as JSON, or null> }
```

A project holds every outline, so it reopens without the original font. A newer `version` is refused with a message.

## Export

OTF is written by opentype.js (CFF outlines; quadratic curves become cubic exactly as it writes them, coordinates rounded
to whole units). The exporter then adds:

* a **GPOS** table with a `kern` feature (pair adjustment, format 1, in extension lookups, split into subtables so no offset
  passes 16 bits). **Browsers read kerning only from GPOS**: Chrome ignores a legacy `kern` table. This was measured with
  `FontFace` and text widths in `agents/.scratchpad/fonts/editor/debug_kern.cjs`.
* a legacy **kern** table (format 0) for older software. One subtable holds at most 10920 pairs ((65535 - 14) / 6, its
  length is a 16-bit number); the strongest pairs are kept and a note says how many were only written to GPOS.
* the stylistic alternates (`subs`) in GSUB, listed under every script and language system of the font (opentype.js adds a
  new feature to `DFLT` only, which a browser setting Latin text never uses).

If opentype.js cannot write the font's own GSUB (for example contextual lookups), the file is written with only the
editor's alternates and a note says so plainly. A variable font is exported as its default instance, with a note.
WOFF2 is the OTF compressed with `woff2-encoder`.

## Known gaps

* Variable fonts are reduced to their default instance. Axes, `fvar`, `gvar`, `HVAR` are dropped.
* Composite glyphs are flattened to outlines (opentype.js resolves them); hinting, `GPOS` features other than kerning,
  mark positioning, `GDEF`, colour tables and `SVG`/`COLR` are not carried into the export.
* GSUB: only single substitutions of `ss01` to `ss20` and `salt` are editable.
* TTC collections are refused with a message; export one font from it first.
* Glyphs of the original font can be cleared but not deleted (the font's tables refer to glyph indices); glyphs added in the editor can be deleted.
* Kit changes: `aviary/svelte/PanZoom.svelte` gained `wheelZooms`, `wheelZoomSensitivity`, a bindable `api` and a mouse-wheel
  heuristic (a plain notched wheel zooms, a trackpad scroll pans); `MiniMap.svelte` takes a `maxSize` prop and token-based
  styling. Both are worth folding back into the skill's kit.

## Tests

`agents/.scratchpad/fonts/editor/test_logic.mjs` (pure logic, export and reopen of eight library fonts, GPOS with many
pairs) and the puppeteer scenarios `flow_a.cjs`, `flow_b.cjs`, `demos_check.cjs` in the same folder.
