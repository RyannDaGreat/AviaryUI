# Penguin Store

A storefront demo for three fictional shops (outdoor gear, a coffee roaster, a synthesizer shop), built in the
Aviary UI style from the `aviary-ui-style` skill's kit. Static site: Vite + Svelte 5, hash routing, served from
`docs/store/`.

- `npm run dev` — dev server on port 49170 (writes the icon subset first).
- `npm run build` — builds to `../../docs/store/` (no warnings expected).
- `npm run icons` — re-run after using a new `mdi:` icon (`scripts/icons.mjs` writes `src/lib/icons.json`).
- Dev pages: `#/lab?store=<id>&colour=<n>` (every product's drawings and 3D snapshots), `#/gallery` (kit gallery; dev
  server only). `?seed=1` fills an empty browser with a sample cart, wishlist and orders; `?theme=` and `?family=`
  force the look (both before the `#`).

## Layout

| Path | What |
|---|---|
| `src/App.svelte` | Shell: top bar, routes, status bar, global shortcuts |
| `src/views/` | Catalog, Product, Cart, Checkout, Wishlist, Orders, Admin, Lab |
| `src/components/` | Cards, facets, media pane (pan/zoom + 3D), reviews, delivery estimate, admin editors |
| `src/lib/` | State + undo (`state.svelte.js`), routing, model, catalogue queries, pricing, orders, receipt, files, images, admin |
| `src/art/` | `kit.js` drawing helpers, `render.js` (store art module by store id, kind by product) |
| `src/three/` | The 3D viewer (three.js loaded on first use) |
| `src/data/stores/<id>/` | `store.js` catalogue, `art.js` SVG drawings, `models.js` 3D builders |
| `src/aviary/` | The kit copy (see changes below) |
| `src/lib/sveltelib/` | `PanZoom.svelte`, `MiniMap.svelte` copied from SvelteLib |

## Changes to the kit copy (`src/aviary/`)

- `bar/bar.css`: the main-action rule is `.theme-toolbar .theme-control.bar-primary` (was `.bar-primary`). The tide
  family clears toolbar control fills with `:root[data-family='tide'] .theme-toolbar .theme-control` (0,4,0), which beat
  the kit's (0,3,1) rule, so Run/Add-to-cart lost its accent fill at rest in tide.
- `bar/bar.css`: a `[role=group]` inside a bar keeps square ends. Tide's `[role='group'] > .theme-control:last-child`
  rounding (0,5,0) out-ranked the bar's flat rule and rounded the stepper's and category row's end controls.
- `themes/tide.css`: in dark mode an active, unhovered bar control uses a lighter mix of `--hover`; the plain `--hover`
  fill is almost exactly `--line`, so the active tab's side seams vanished (seam check: line runs of 42–63 px).
- `bar/bar.css`: bar controls drop the families' `:focus-visible` ring (tide, sandstone: 2 px accent outline), so focus
  looks like hover by mouse or keyboard, as the skill asks. Found by the crop-farm strips (FOCUS panel).
- `bar/bar.css`: `.theme-toolbar { user-select: none }`: a quick double click on the cart button selected its count.
- `svelte/SplitView.svelte` (`.sv-root`) and `svelte/SplitPane.svelte` (`.sp-pane`): `overflow: clip` instead of
  `hidden`. A hidden overflow still scrolls by script: the product page's "jump to reviews" (scrollIntoView) scrolled the
  split root by the handle's 6 px hit pad and slid the whole layout sideways.

## Changes to the SvelteLib copies

- `PanZoom.svelte`: `actions` is exported (`export const actions`) so the media bar's zoom buttons can drive it through
  `bind:this`.
- `PanZoom.svelte` (QA round): new props `wheelZoom` (a plain mouse wheel zooms about the pointer; by default only
  Ctrl+wheel / trackpad pinch zooms and the plain wheel pans) and `dragPan` (with the left button or one finger down, a
  zoomed view pans; the pan is clamped so the picture always covers the stage, also after zooming out). The original has no
  mouse pan at all. The media pane turns both on.

## Pinned versions

- `svelte` 5.61.0: 5.62+ deprecates `use:` actions and `class:` directives, which the kit uses throughout; with 5.62 the
  build prints dozens of deprecation warnings.
