# Penguin Photo

A layer-based image editor in the browser. Paint, retouch, select, transform and grade a picture with layers, blend modes,
masks and adjustment layers that stay editable. Everything runs on the page: no server, no upload.

## Run

```
npm install
npm run dev      # http://<lan ip>:49020/
npm run build    # writes ../../docs/photo/ (static, relative paths, works from a subfolder)
```

URL parameters open a view directly: `?demo=<poster|lake|glass|chart>`, `?tool=<id>`, `?panel=<layers|adjust|history|navigator|none>`,
`?dialog=<id>&props=<json>`, `?theme=<light|dark>`, `?family=<nocturne|whiteboard|graphite|tide|sandstone>`.

## Layout

One top bar (Penguin Photo link, menus, panel buttons). The picture fills the rest. Small square-unit clusters sit on it:
zoom (top left), size and pointer position (top right), and the tool dock with the tool's options (bottom centre). Layers,
Properties, History and Navigator slide over the picture from the right edge, one at a time. The kit's command palette
(Ctrl/Cmd+K) and shortcut bar are kept; every menu action is a registered command with its shortcut.

## Source map (`src/`)

| Folder | What is in it |
|---|---|
| `engine/` | Document model (immutable tree of raster, text, adjustment, group and fill nodes), surfaces, masks, selections, filters, adjustments, gradient, project file, text rendering |
| `engine/gl/` | WebGL2 compositor: half-float targets, 27 blend modes, adjustments, masks, clip groups, selection outline |
| `state/` | `app` (shared UI state), `Editor` (one open document with history and view), shared renderer, window events |
| `tools/` | One file per tool family; `registry.js` lists them. A tool is `{cursor, down, move, up, hover, keydown, commit, cancel, activate, deactivate, optionChanged, overlay}` |
| `commands/` | The command table (id -> label, shortcut, run) and the kit registry built from it |
| `ui/` | Top bar, menus, drawer panels, clusters, dialogs |
| `demos/` | Four original demo documents, drawn by code |
| `aviary/` | The Aviary kit copy (see below) |

## Kit customisations (copied kit, changed here)

- `aviary/svelte/PanZoom.svelte`: wheel and gesture handling moved to a non-passive `gestures` action; a mouse-wheel
  notch is told from a trackpad scroll (`looksLikeMouseWheel`) so a notch zooms and a two-finger scroll pans; the
  actions are exported as `api`.
- `aviary/svelte/Dropdown.svelte`: new `up` prop (class `dd-up`) opens the list above its trigger, still sharing one line.
- `aviary/svelte/MiniMap.svelte` is used display-only.
- `aviary/javascript/commands.js` `matchesBinding`: a punctuation binding such as Ctrl+] no longer also matches
  Shift+Ctrl+] (that threw "Shortcut conflict"), and a binding with Shift matches the shifted key a US keyboard
  reports (`}` for Shift+]).

## Notes

- Save and open use the File System Access API when the page is a secure context; plain http falls back to a download
  link and a file input. Paste works through the page's `paste` event (Ctrl/Cmd+V), which needs no permission.
- Adding a layer mask switches the brush to the mask, so the next stroke hides pixels. The paint bucket grows its
  fill one pixel under the outline, so no grey halo stays between a stroke and its fill.
- A picture cannot be larger than the GPU texture limit (`MAX_TEXTURE_SIZE`, 16384 on most desktop cards) on a side. The New, Image size and Canvas size dialogs say so and disable the button; opening a larger file fails with a message.
- Edit > Paste uses the page's own clipboard when the browser denies clipboard reading.
- The editor is for desktop windows: the top bar keeps every panel button down to about 900 pixels wide, and a phone
  width clips menus and panel buttons (the tool dock scrolls).
- Healing brush is a tone-matched clone stamp (colour offset matched per dab), not a texture-synthesis fill.
- The gradient draws only the visible part while dragging and the whole area when released.
