# Penguin Type

Font library and editor, one app of the Penguin Suite. Dev port 49300. Built output goes to `docs/fonts/`.

## Run

```
cd apps/fonts
npm install
npm run fonts      # fetch fonts from Fontsource/jsDelivr into .fontcache and build catalogue.json
npx vite --host 0.0.0.0 --port 49300 --strictPort
npx vite build     # writes ../../docs/fonts (code + data/catalogue.json + data/*.woff2)
```

`.fontcache/` is not committed. `npm run fonts` re-creates it (about 97 MB, 1,985 families, Latin subset).

## Layout

- `scripts/fetch-fonts.mjs`, `scripts/build-catalogue.mjs`: data pipeline. Sources: Fontsource API and jsDelivr (font files), Google Fonts metadata (designers, popularity, category).
- `vite.config.js`: two small plugins. `usedIcons` bundles only the `mdi:` icons named in `src/` (virtual module `virtual:icons`). `fontData` serves `/data/*` from `.fontcache` in dev and copies the catalogue and its woff2 files to `docs/fonts/data/` on build.
- `src/aviary/`: copy of the Aviary kit (themes, bar, dropdowns, modal, split panes, tabs, tooltips) plus SvelteLib `PanZoom` and `MiniMap`.
- `src/state.svelte.js`: app state and URL parameters (`view`, `theme`, `family`, `demo`, `detail`, `tab`).
- `src/lib/`: pure helpers (catalogue, font loading with `FontFace`, filters, pairing score, glyph inspection, file save/open, image export).
- `src/views/`: Library, Compare, Pairings, Poster, detail dialog and its tabs.
- `src/editor/`: the font editor (see `src/editor/README.md`).
- `src/demos.js`: Demos menu.

## Changes to the kit copy

- `Modal.svelte`: Escape closes an open dropdown inside the dialog first, and closes the dialog only when no menu is open.
- `controls/BarSlider.svelte` was added (label, range, value as one joined control).
- `lucide-svelte` stays installed because the kit imports it (npm marks it deprecated).

## Credits

Fonts by Google Fonts and their designers, under the SIL Open Font Licence, Apache 2.0 or Ubuntu Font Licence as shown per family.
