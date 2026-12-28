# Penguin Vector

A vector design tool in the spirit of Illustrator and Figma, one app of the Penguin Suite. Svelte 5 + Vite, static build, no network.

```
npm install
npx vite --host 0.0.0.0 --port 49150 --strictPort    # dev
npx vite build                                       # static copy in ../../docs/vector (relative paths)
```

## What it does

- Draw: pen (bezier handles, Enter/Esc finish, click the first point to close), pencil (smoothed freehand), line, rectangle (corner radius), ellipse, polygon, star, text (click to type, or click an unfilled path to set text along it), gradient, eyedropper, artboard, hand, zoom.
- Edit: select / direct select (anchors, bezier handles, Alt-drag pulls handles out of a corner), resize and rotate knobs, nudge, snap and smart guides, grid, outline mode.
- Booleans: unite, subtract, intersect, exclude (paper.js, loaded on demand). Convert text or shapes to paths. Simplify a path.
- Inspector: transform (X/Y/W/H, lock aspect, rotate, flip), opacity, blend mode, blur, drop shadow, fill and stroke (none, solid, linear, radial with a colour picker and a gradient bar), stroke details (width, caps, joins, miter, dashes, arrowheads), shape and text properties, artboard and document settings, swatches. Several selected objects show common values or "Mixed".
- Paint: the gradient tool drags gradients on the canvas with handles; the eyedropper copies a style.
- Text: bundled fonts, size, weight, italic, spacing, leading, alignment, text on a path.
- Organise: layers, groups, clipping masks, lock, hide, arrange, align and distribute, flip and rotate by 90, multiple artboards.
- Canvas: infinite pan and zoom (SvelteLib PanZoom) with a clickable minimap.
- Files: save and open `.pvec.json`, import SVG, export SVG, PNG and PDF per artboard (zip when several).
- Demos (Demos menu): logo exploration sheet, poster, icon set, illustrated scene with a character sheet. All original art, built from the same model the tools edit.

URL parameters for tests and links: `?demo=logos|poster|icons|scene|blank&theme=light|dark&family=<colour family>&tool=<tool id>&board=<artboard number to zoom to>&select=all|<N>` (select everything, or the Nth top-level object).
The test hook `window.__vector.editor` exposes the editor store.

## Layout

```
src/doc/      document model, geometry, fonts, SVG out, boolean ops
src/editor/   store (undo, selection, gestures), what the commands do (actions.js), the one command list (commandlist.js) and its registry (registry.svelte.js), dialogs registry, look preferences
src/canvas/   Canvas (PanZoom stage), Overlay (handles), tools, TextEdit
src/panels/   Inspector (src/panels/inspector/*), Layers, Artboards
src/ui/       top bar, menus, tool column, context bar, status bar, dock
src/io/       files, svg import, png, pdf, zip, drop
src/dialogs/  New, Help, Export
src/demos/    the four demos
src/aviary/   the Aviary kit, copied in and owned by this app
```

## Commands, shortcuts, palette and shortcut bar

`src/editor/commandlist.js` is the one list of commands, and the only keymap: each entry has an id, label, group, icon, shortcut, the condition under which it applies (`when`, `enabled`), a palette badge (`state`) and the text of its shortcut-bar hint. The keyboard, the command palette (Ctrl/Cmd+K or Ctrl/Cmd+Shift+P), the shortcut bar along the bottom, the shortcut text in the menus and tool tips, and the Help dialog all read it from the registry in `registry.svelte.js`. What a command does lives in `actions.js`. `context` (in the registry) is what the conditions read: tool, selection, inside a group, editing text, pen path under way, open dialog, undo and redo, unsaved changes. Global shortcuts are off while any dialog is open. Space is held to pan (a command with `release`).

The shortcut bar is the last bar of the window, one square tall, under the status bar (they share one line). Its hints follow the context: tool armed, selection, inside a group, pen path, editing text, dialog open. Below 1000 px wide the top bar hides its Undo and Redo buttons (they stay in the Edit menu, on their keys and in the palette) and the dock's two tabs take two squares each, so nothing is cut off at 900 px.

Shift plus a tool letter no longer arms the tool (the old table accepted it); Caps Lock is fine.

## Changes to the Aviary kit copy (`src/aviary/`)

- `sveltelib/PanZoom.svelte`: wheel zoom also on Alt and Meta (was Ctrl only), so Ctrl, Cmd and Alt + wheel all zoom.
- `sveltelib/MiniMap.svelte`: new `onnavigate(worldX, worldY)` prop. The map takes pointer down and move (pointer capture) and recentres the view; the svg gets `role="application"` and a label.
- `svelte/Dropdown.svelte`: new props `wide` (menu as wide as its longest row, left edge still on the trigger) and `maxRows` (sets `--dd-menu-max-height` to that many rows). Used by the menu bar so shortcuts fit.

## App tokens (`src/app.css`)

`--checker-light/-dark`, `--artboard-shadow`, `--grid-line`, `--guide`, `--handle-fill`, `--stroke-bold`, `--overlay-dash`, `--overlay-dash-long`, `--soft-ink`, `--drop-line`, `--dim-opacity`, `--flag-opacity`. Inspector tokens are in `src/panels/inspector/inspector.css`.
Theme hooks `.theme-layout`, `.theme-surface`, `.theme-canvas` and `.theme-status` are used for the work area.

## Notes

- Icons: `vite.config.js` has a small plugin (`virtual:mdi-used`) that scans the source for `mdi:<name>` and bundles only those icons (the full mdi set is 2.8 MB and would trip Vite's chunk-size warning). Name an icon as a literal string `mdi:<name>`; an icon built from a variable would be missing. A name that does not exist in mdi fails the build.
- Inspector pickers (`panels/inspector/Select.svelte`) wrap the kit Dropdown and place its menu with floating-ui in the window, because the inspector scrolls and would clip an in-flow menu.
- The canvas stage's pointer handlers are attached in the `attach` action, not in markup, so the Svelte a11y rules need no ignore comment.
- svelte is pinned to 5.61.0: later versions deprecate the kit's `class:` and `use:` directives with warnings.
- Text is live SVG text on the canvas and in SVG and PNG export; PDF export outlines it. Selection boxes and the caret use opentype.js metrics, which are about 3 % narrower than browser text (the browser applies GPOS kerning).

## Changes to the kit copy for the palette and the bar

Started from the Penguin Slides copy of the four kit files (which carries the Penguin Motion fixes), and the kit's `KeyCombo.svelte` and `base.css`:

- `javascript/commands.js`: `createRegistry({activates})` (per key, which elements keep a plain Space or Enter), `keyWhen`, `passthrough`, `repeat` (a held key runs a command once unless it asks), `all()`, Shift compared exactly for punctuation when Mod or Alt is held, `GESTURE_ICONS.Arrows`. Added here: a punctuation shortcut also matches by its physical key (`PUNCTUATION_CODES`), so `Mod+Shift+]` works where Shift types `}`.
- `javascript/palette-search.js`: rows with every typed word as plain text come before scattered fuzzy hits; a blank search lists recent commands, then the registered order.
- `svelte/CommandPalette.svelte`: the top row keeps the highlight even when disabled (Enter does nothing); a text selection inside a contenteditable is restored on close; new `enabled` prop (false while a dialog is open: no key, no bar hint).
- `svelte/ShortcutBar.svelte`: `first` prop floats chosen hints to the front.
- `svelte/Modal.svelte` and `javascript/modal-state.svelte.js` (new): a reactive count of open dialogs, so the commands and the bar know a dialog has the keyboard.
- `base.css`: the palette and key tokens the kit added since this app copied it.
