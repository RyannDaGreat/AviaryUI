# Penguin Console — report

A static Vite + Svelte 5 site (`base: './'`, builds to `./dist`, everything bundled: fonts, Lua VM, demos) that is a complete fantasy 8-bit computer, **PENGUIN-16**, with its own authoring tools and five original demo cartridges.

## The machine (original design)

| | |
|---|---|
| Screen | 128×128, 16-colour fixed "Antarctic" palette (remappable with `pal()`), 3×5 font in 4×6 cells |
| Sprites / map | 256 sprites 8×8 (128×128 sheet) + 8 flag bits each; 128×64 tile map |
| Sound | 4 channels, 8 waveforms, 64 SFX × 32 steps (pitch/wave/volume/effect per step, speed, loop), 16 ADSR instruments, 64 tracker patterns × 32 rows × 4 channels, order list with loop |
| Code | Lua 5.3 via **fengari**; `init()/update()/draw()` at fixed 60 fps; ~50 API functions (drawing, map, input for 2 players, sound, persistent `dget/dset`, helpers). Reference is in the in-app **API help** panel and `docs/DEMO_AUTHORING.md` |
| Safety | Infinite loops are interrupted by an instruction-count hook after 1.5 s; errors show message + line + traceback, clickable in the console; a live linter shows syntax errors while typing |
| Cartridge | **PNG image** (320 px wide) with a label (the game's own screenshot), title and author drawn on it; the data (deflate-compressed, CRC-checked) is hidden in the two low bits of the R, G, B channels. Also `.pgn` raw binary and `.lua` export. Cart PNGs can be dragged onto the page. |

## The app

* **Code editor** – own textarea+highlight implementation: Lua syntax colouring (API names, constants), line numbers, current/error line, auto-indent, auto-close brackets/quotes, Tab/Shift+Tab, comment toggle, duplicate/move line, autocomplete (API + your identifiers, with signatures), find/replace, signature hint bar, searchable API reference panel (click to insert), own undo/redo stack.
* **Sprite editor** – pencil, eraser, fill, line, rect/filled, ellipse/filled, picker, selection with copy/cut/paste; flip, rotate, shift; 1×1/2×2/4×4 edit blocks; 8 flag bits; live preview on 3 backgrounds; import any image (quantised to the palette); export sheet PNG; undo/redo.
* **Map editor** – zoom 1–4×, grid, pencil/eraser/fill/line/rect/pick/select, multi-tile stamps picked from the sheet, copy/paste regions, "screen frame" overlay (a 16×16-tile screen follows the cursor), pan with middle-drag/Space, undo/redo.
* **SFX editor** – 64 slots with mini previews, pitch grid + volume/wave/effect lanes, brush, speed, loop points, audition on click, play cursor, copy/paste, transpose, reverse, and one-click generators (coin, laser, boom, jump, power-up, hit, blip, siren, random).
* **Music tracker** – order list, 64 patterns, keyboard note entry (piano layout, octave, step), hex instrument/volume columns, per-channel mute, 16 instruments with ADSR/vibrato and envelope preview, song/pattern playback with follow, pattern copy/paste/duplicate/transpose, **WAV export**.
* **Run / stop / pause**, console with clickable errors, fps readout, on-screen pad, CRT filter, **full-window / browser full-screen play** (Alt+Enter), keyboard (2 players), **gamepads**, mouse, **GIF recorder** (F9), screenshot (F8), cart label capture (F7).
* **Start screen** with live thumbnails (each demo is run headlessly for ~3 s to render its thumbnail) and per-demo "Play", "Open code", "⬇ PNG"; **Demos** menu; `?demo=<id>&run=1&tab=<tab>` URL parameters.
* Undo/redo in **every** editor (Ctrl+Z / Ctrl+Y, Edit menu, toolbar buttons) plus F1 shortcut sheet. Auto-save to browser storage with "Continue last session".
* A **Penguin Suite** link (`href="../../"`) in the top bar and on the start screen.

### Saving & loading, and plain-http LAN use
`File System Access API` is used when the page is a secure context and the browser has it. Otherwise (plain `http://192.168…`, Firefox/Safari, or an automated browser where native dialogs cannot be driven) saving is a normal download and opening is an `<input type=file>`; the start screen and Help state which mode is active. Audio uses a `ScriptProcessorNode` (AudioWorklet is unavailable on insecure origins), so sound also works over http. Errors (bad file, blocked audio, no Web Audio, storage full) always produce a visible toast/console message, never silent failure. Nothing needs https.

## Demo cartridges (all original: code, art, SFX, music)
1. **Aurora Raid** (shoot-'em-up): parallax aurora sky, 10 waves in 2 stages, 6 enemy types, 2 three-phase bosses, power-ups, bombs, score chain, high score, music for calm/stage/boss.
2. **Floe Hopper** (platformer): 128-tile-wide scrolling world in 4 zones, coyote time/jump buffer/variable jump, belly-slide, crabs/seals/snowballs/gulls/icicles, springs, crumbling and moving platforms, checkpoints, 90 fish, parallax, per-zone music.
3. **Glacier Glide** (puzzle): 15 sliding-ice levels (all solved by a BFS solver; par = optimal), undo, restart, stars, level select with progress saved.
4. **Snowdrift GP** (racing): pseudo-3D road with hills/curves, scaled roadside sprites, 5 rivals, 3 themed tracks (day, aurora night, ice tunnel), drift/turbo, boost pads, slipstream, laps, checkpoints, best time saved.
5. **Aurora Synth** (music/visual toy): four generative scenes synced to a 5-pattern tracker song; play notes with the keys to spawn visuals.
(plus the tiny **Hello Ice** starter). The same carts ship as real PNG files in `dist/carts/*.pgn.png` (`npm run carts` regenerates them).

## What was tested (all with puppeteer, headless, `--no-sandbox`; ≤1 browser at a time, always closed)
* `tools/apitest.mjs` – ~45 assertions on the Lua API, sandbox, error reporting (runtime, syntax, bad argument).
* `tools/run.mjs` – every demo headless in Node for 1500+ frames with random/held input (no Lua errors, 0.5–2 ms/frame, audio peak <0.45, no NaN); agents additionally drove every demo's title/play/game-over/win states with scripts and verified puzzle solvability.
* `tools/e2e.mjs` (46 checks, over the **LAN IP, i.e. non-secure http**): start screen, Penguin Suite link, every demo played with keyboard, editor typing/auto-indent/undo/redo, runtime error with line, syntax error, infinite-loop guard, sprite draw/drag/undo/redo/fill/flags, map paint/undo, SFX place/generate/play, tracker entry/play, PNG save → fresh cart → load through the file chooser (title, code, sprites, sfx restored), `.pgn` and `.lua` export, Alt+Enter full-screen, Esc, menus, F1.
* `tools/e2e2.mjs` (21 checks): the **built** bundle served from `/apps/penguin-console/dist/` (sub-folder, no missing assets, fonts loaded), each shipped cart PNG loaded and run, File System Access path with a mocked picker, gamepad (mocked `getGamepads`), on-screen pad, drag-and-drop load, invalid file → error toast.
* `tools/e2e3.mjs` (17 checks): URL parameters, sprite select/copy/paste, tracker editing/order list/instrument undo, WAV export, live syntax check, GIF recording, autosave + continue.
* I looked at screenshots of every tab, the start screen, every demo, the full-screen view, menus, help and the cartridge PNG, and fixed layout problems found (SFX/Music/Map/Sprite panels overflowing next to the dock, clipped icons, cartridge text overlap, dock buttons wrapping).
* `npx vite build` succeeds with no warnings.

## Known gaps
* Audio can only be verified numerically here (peak levels, no NaN); I could not listen to it. Mixing/balance of the demo music is by ear of the authors' scripts, not a human.
* Game difficulty tuning (e.g. boss HP in Aurora Raid, racer time limits) was done with scripted bots, not human play-testing.
* The synth is naive (no band-limiting) – it sounds suitably "chip" but aliases at high pitches.
* `ScriptProcessorNode` is deprecated (Chrome prints a console notice) but is the only option on insecure origins.
* Fengari integers are 32-bit; Lua code that relies on 64-bit overflow behaves differently.
* In PNG carts the data lives in the low bits: re-saving/resizing the image in an editor or a browser with canvas-fingerprint protection destroys it (the CRC detects this and the app says so).
* GIF export is 30 fps, 2× scale, max 20 s. No mobile-specific layout beyond the on-screen pad in full-screen play.
* Dragging maps between tabs, tile flags overlay, and sprite animation preview are not implemented.

## Design choices
* **Look**: a "polar night" dark UI (deep navy panels, ice-blue focus, beak-yellow highlights) drawn from the console's own palette so tools and games feel like one product; Silkscreen (bundled) pixel font for chrome, JetBrains Mono for code; hard 2 px borders and chunky drop-shadow buttons instead of soft shadows; a little pixel penguin logo drawn in code.
* **Layout**: classic IDE: menu bar + run controls on top, tool tabs (Code, Sprites, Map, SFX, Music; Alt+1..5) on the left, and a permanent **device dock** on the right (screen, controls, pad, console) so you can edit assets while the game keeps running and hear/see changes at once. At narrow widths the dock shrinks/stacks and tool panes scroll instead of clipping.
* **Fixed, small spec** (128×128, 16 colours, 4 channels) keeps carts tiny (8–15 KB) so the whole cart fits inside a PNG, and makes every editor simple enough to be fully keyboard- and mouse-driven.
* **PNG carts with real label art** make cartridges shareable images; the label is the game's own screen (captured automatically after 2.5 s, F7 to recapture, or a headless attract-mode run when saving a cart that was never run).
* **No external dependencies at runtime**: fengari, fflate and the fonts are bundled; the Node-only modules fengari tries to `require` are stubbed in `vite.config.js`.
* **Never fail silently**: every file/audio/storage failure raises a toast and a console line; capability fallbacks are explained in the UI.

## Running
`npm run dev` (port 49560) · `npm run build` → `dist/` · `npm run carts` regenerates `public/carts/*.png` · tests in `tools/`.
