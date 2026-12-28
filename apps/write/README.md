# Penguin Write

A word processor in the browser. Paged layout that matches print, styles, tables, pictures, footnotes, contents, comments,
tracked changes, find and replace, Word import and export, PDF through the print dialog. Everything runs in the page; no
server, no account.

```
npm install
npm run dev      # http://<lan ip>:49130/
npm run build    # icons, then vite build into ../../docs/write
```

`npm run build` regenerates `src/icons.js` first (`scripts/make-icons.mjs` collects every `mdi:name` literal in `src/` and
writes only those icons, about 34 KB; the full mdi set is 3 MB). Icon names must be literals, not template strings.

## Layout

One window, no status bar. A centred page is the main thing. Two bars sit above it (the application bar with the seven
menus, the format bar) and one below (the shortcut bar). Page and word counts sit in the bottom left corner, the zoom in the
bottom right. Outline (left), comments (right) and find (top right) slide over the desk; the page moves over for the two
side panes. While you type, the bars fade to a faint trace and come back when the pointer moves. Focus mode hides them until
you hover. The start screen is a gallery of real first-page previews.

## URL switches

For links and browser checks: `?demo=<tour|letter|resume|report|manuscript>`, `?new`, `?start`, `?theme=light|dark`,
`?family=nocturne|whiteboard|graphite|tide|sandstone`, `?outline`, `?review`, `?find=word`, `?replace`, `?draft`, `?focus`,
`?zoom=1.25`, `?dialog=link|table|pagesetup|stats|shortcuts`, `?palette`, `?track`, `?gallery` (the kit gallery).
`window.penguinWrite` exposes `editor()`, `ui`, `commands`, `page()` and `context()` to scripts.

## Files

| Path | What |
|---|---|
| `src/App.svelte` | The shell; URL switches; autosave; drop to open |
| `src/ui/` | `TopBar`, `FormatBar`, `Corners`, `PageView` (the pages), `OutlinePanel`, `ReviewPanel`, `FindPanel`, `StartScreen`, `ColorMenu`, `dialogs/` |
| `src/lib/commands.js` | Every action, registered once; menus, format bar, palette, shortcut bar and keys read it |
| `src/lib/menus.js` | Menus as lists of command ids |
| `src/lib/editor/` | Tiptap extensions: pagination (`pagination.js`), nodes, review (comments and tracked changes), find, insert, query |
| `src/lib/doc/` | Document model helpers: page sizes, style sets, paragraph styles, the `.pwrite` format, the demo builder (`dsl.js`) |
| `src/lib/files/` | Open, save, export. DOCX out (`docx-export.js`), DOCX/HTML/Markdown/text in (`import.js`), HTML/Markdown/text out (`export.js`); loaded on first use |
| `src/lib/demos/` | The five demo documents |
| `src/aviary/` | The kit copy (see below) |

## Kit customizations

The kit in `src/aviary/` is a copy. Changes from the skill's version:

- `svelte/Menu.svelte` added: a menu that opens from a bar trigger with rows from an items list or a snippet (menus in the
  application bar, format bar and corner clusters). It uses `.dd`, `.dd-trigger` and `.dd-menu`, so the audit scripts treat
  it like the kit dropdown.
- `javascript/commands.js`: `eventKey` matches a letter or digit by its physical key code also when Shift is held (with
  Alt or Shift the layout's character differs: Shift+8 gives `*`), so `Mod+Shift+8` and similar shortcuts fire.
- No other kit file was changed.

## Format

`.pwrite` is JSON: `{format, version, doc}` where `doc` is the Tiptap document JSON with the page, header, footer, style set,
title and comment threads as document attributes. Pictures are data URLs inside it.

## Checks used

Scripts for browser checks live in `agents/.scratchpad/write/` (feature runs, file round trips, print to PDF, hover and
menu audits). Their results are in `agents/reports/write.md`.
