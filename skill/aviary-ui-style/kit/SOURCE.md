# Aviary kit (templates)

Copy this folder into the project's library folder (for example `src/aviary/`) and import from there. The project owns its
copy and may change it; record changes in the project's manifest. Do not install it as a package. Do not paste its code
into components.

## Contents

| Path | What it is |
|---|---|
| `themes/themes-base.css` | Unit and colour tokens, theme toolbar/control/dialog rules (the shared Aviary base) |
| `themes/{nocturne,whiteboard,graphite,tide,sandstone}.css` | Colour families, each with light and dark mode (`data-family`, `data-theme` on `<html>`) |
| `themes/loam.css` | Colour-only family (soil and moss dark, paper and grass light). Add it like any family: import it in `main.js` and put `"loam"` in the app's family list. Fonts stay the app's own; Penguin Voxel adds pixel fonts and icons on top |
| `themes/brand/` | Futura PT fonts, bundled so text widths are the same on every machine |
| `themes/requirements.md` | The theme rules, with the user's quotes and dates |
| `base.css` | Faces, page, theme button look, split-handle tokens, dialog footer buttons |
| `bar/bar.css` | Bar layout: one-line seams, whole squares (`.sq-1` … `.sq-8`), slots, framed and attached bars, bar text, fields, main action |
| `bar/squares.js` | Svelte action: snaps text of any length to whole squares (`use:squares={{min: 2}}`) |
| `svelte/Dropdown.svelte` | Menu: attached to its trigger, closes one way, keyboard, whole rows |
| `svelte/SearchableDropdown.svelte` | Dropdown with fuzzy search; flips instead of shifting to fit the window |
| `svelte/MatchedText.svelte` | Highlights search matches |
| `svelte/Modal.svelte` | Dialog: Cancel far left, actions right, main action last; footer buttons whole squares |
| `svelte/Ask.svelte` + `javascript/ask.svelte.js` | One-question dialog (`await ask(title, text, choices)`); mount `<Ask />` once |
| `svelte/SplitPane.svelte` + `SplitView.svelte` | Draggable panes on whole squares; one-line seams |
| `svelte/TabStrip.svelte` | Tab row with rename, close, reorder; put it inside a `.theme-toolbar` |
| `javascript/commands.js` | Command registry: one list of commands (`{id, label, group, keys, run, enabled, when, hint, ...}`) feeds the keyboard (`commands.listen()` once), the palette and the shortcut bar |
| `svelte/CommandPalette.svelte` + `javascript/palette-search.js` | Searchable list of every command; Ctrl/Cmd+K or Ctrl/Cmd+Shift+P; recent first; rows show key caps; rounded floating shell |
| `svelte/ShortcutBar.svelte` | Bottom bar naming the shortcuts that work in the current context |
| `svelte/KeyCombo.svelte` | A shortcut as key caps (⌘ K); gestures as icons |
| `javascript/tooltips.js` | Immediate tooltips from `title` / `aria-label` (`immediateTooltips()` once) |
| `javascript/fuzzy-search.js`, `reorder.js`, `scroll-edges.js` | Helpers the components use |

The palette and the bar are optional. Wiring: `const commands = createRegistry(); commands.register(...)`, `onMount(() => commands.listen(() => context))`, then `<ShortcutBar {commands} {context} />` as the last bar and `<CommandPalette {commands} {context} />` once. The palette registers its own shortcut.

## npm packages

`svelte` (5.7 or later: `commands.js` uses `createSubscriber`), `@sveltejs/vite-plugin-svelte`, `vite`, `@floating-ui/dom`, `lucide-svelte`, `fzf`, `iconify-icon`, `@iconify-json/mdi`. The palette and shortcut bar need nothing more.

## main.js

```js
import "iconify-icon";
import {addCollection} from "iconify-icon";
import mdi from "@iconify-json/mdi/icons.json";
import "./aviary/themes/themes-base.css";
import "./aviary/themes/nocturne.css";   // and any other families
import "./aviary/base.css";
import "./aviary/bar/bar.css";
import {immediateTooltips} from "./aviary/javascript/tooltips.js";

addCollection(mdi);  // bundled icons: no runtime Iconify API requests
// mount the app, then:
immediateTooltips();
```

Set `document.documentElement.dataset.family` and `.theme` (`light` or `dark`).

## Where it came from

From the Bluejay2 dump's `shared/` (commit 8b4a0217), by way of the NewMondrianUI dump's copy, which fixed:

- SearchableDropdown flips instead of shifting by a few pixels to fit the window.
- Modal footer buttons are whole squares (`squares.js`), one square tall, and the first one keeps the body's column.
- SplitPane counts whole squares and overlaps panes by one line.
- `bar/bar.css` collects the bar fixes: the first control keeps its left edge; a dropdown is as wide as a button of the same squares; framed bars draw inset side lines, so a bordered first control does not make a 2px line.
- `Ask.svelte` here has no DTAB diff view (that needs Monaco); add it back in a project that shows DTAB.

Verified 2026-12-20 by copying it into a fresh Vite + Svelte project with `gallery/Gallery.svelte`: build without warnings;
`checks/` found 0 hover-outline, seam and square defects (46 controls, 15 bars, 23 seams) and 0 misaligned menus (9 at
1600 px, 7 at 700 px wide), in light and dark mode and in a dialog.

Command palette, shortcut bar and registry added 2026-12-21, ported from Albatross (`Bluejay2/Albatross/src/lib/`: CommandPalette, InteractionBar, commands.js, KeyCombo, palette-search.js) without its graph, theme page and scopes. Same check: build without warnings; `checks/` 0 hover-outline, seam and square defects (48 controls, 17 bars, 25 seams), 0 misaligned menus (9 at 1600 px, 7 at 700 px); a palette script found 0 failures in geometry (16 squares wide, whole-pixel centre, one-square search row, half-square rows, whole-row list, one label column) and behaviour (both shortcuts, arrows skip disabled rows, Enter, Escape, backdrop, focus return, recent first, typing in a field). `base.css` gained the key and palette tokens, and `--weight-bold` and `--search-underline-offset`, which MatchedText always read but the kit never defined (matched letters were not bold).
