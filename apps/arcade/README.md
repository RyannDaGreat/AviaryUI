# Penguin Arcade

An archive of real Flash games, played by the Ruffle emulator, in a browser tab. Every game is the original `.swf` its author
published (nothing is remade); each has its credits, source URL and a licence note on its page.

Run: `npm install`, then `npm run dev` (port 49270) or `npm run build` (writes `../../docs/arcade/`). Both first run
`scripts/icons.mjs` (bundles only the mdi icons the source names) and `scripts/ruffle.mjs` (copies the npm package
`@ruffle-rs/ruffle` into `public/ruffle/`, so the site serves Ruffle itself: no CDN).

Ruffle's own "hardware acceleration is disabled" modal is hidden (`quietHardwareWarning` in `src/lib/ruffle.js`); the status line reports it instead.

## Where things are

| Path | What |
|---|---|
| `public/games/<slug>/htdocs/<host>/<path>` | A game's files, laid out like the Flashpoint archive's web tree. The catalogue's `swf` field says which is the main one |
| `public/covers/<slug>.jpg` | Cover art, captured from the game running in Ruffle |
| `src/data/games/<slug>.json` | One catalogue entry per game (credits, year, portal, genre, description, controls, sources, licence, Ruffle notes) |
| `src/data/catalog.js`, `demos.js` | Loads the entries; the Demos collections |
| `src/lib/ruffle.js` | Loads Ruffle; builds its options and the URL rewrite rules that send a game's absolute asset URLs to its bundled copy |
| `src/lib/saves.js`, `backup.js`, `files.js` | Flash saves (SharedObjects in localStorage), backup files, and saving/opening files (File System Access API, with a download link and file input fallback) |
| `src/lib/state.svelte.js` | Favourites, play history, preferences, undo and redo |
| `src/views/`, `src/components/` | Library, Play, Archive; cards, player, info panel, theatre |
| `src/aviary/` | The Aviary kit, copied from the skill |

## Changes to the Aviary kit

- `Dropdown.svelte`, `SearchableDropdown.svelte`: lucide icons imported one by one (`lucide-svelte/icons/chevron-down`), not from the full library.
- `app.css` sets `--menu-row-height` to half a square (the skill says menu rows are half a square; the kit's 18 px is not).
- No kit file was otherwise edited. `src/aviary/themes/*` is used as copied (all five families, light and dark).

## Routes

`#/` library (`?q=&genre=&decade=&sort=&fav=1` after the `?` in the hash), `#/demo/<id>`, `#/play/<id>`, `#/open` (a local file), `#/archive`.
Page URL params: `?theme=light|dark`, `?family=nocturne|whiteboard|graphite|tide|sandstone`, `?layout=grid|list`, `?scale=fit|integer|actual`.
