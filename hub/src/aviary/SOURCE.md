# Aviary kit (templates)

Copy this folder into the project's library folder (for example `src/aviary/`) and import from there. The project owns its
copy and may change it; record changes in the project's manifest. Do not install it as a package. Do not paste its code
into components.

## Contents

| Path | What it is |
|---|---|
| `themes/themes-base.css` | Unit and colour tokens, theme toolbar/control/dialog rules (the shared Aviary base) |
| `themes/{nocturne,whiteboard,graphite,tide,sandstone}.css`, `themes/loam.css` | Colour families, each with light and dark mode (`data-family`, `data-theme` on `<html>`) |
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
| `javascript/tooltips.js` | Immediate tooltips from `title` / `aria-label` (`immediateTooltips()` once) |
| `javascript/fuzzy-search.js`, `reorder.js`, `scroll-edges.js` | Helpers the components use |

## npm packages

`svelte`, `@sveltejs/vite-plugin-svelte`, `vite`, `@floating-ui/dom`, `lucide-svelte`, `fzf`, `iconify-icon`, `@iconify-json/mdi`.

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
