# Penguin Console

A fantasy 8-bit computer in the browser, called **FLOE-8**, with its own built-in tools: code editor, sprite editor,
map editor, sound-effect editor and music tracker. Carts are saved as PNG images that carry the whole cart inside.
Part of the Penguin Suite (Aviary UI style). App id `console`, dev port 49210.

## Glossary

- **FLOE-8**: the fantasy machine (its spec is below). "Penguin Console" is the app that hosts it.
- **Cart**: one program: Lua code + sprites + map + sound effects + instruments + patterns + songs + metadata.
- **Cart text**: the readable text form of a cart (`.floe` file). The PNG cart embeds the same text, deflated.
- **PNG cart**: a `.floe.png` image (a label picture of the game) that carries the cart in a private PNG chunk `flOe`.
- **Tile / sprite**: an 8x8 cell of the sprite sheet, numbered 0-255 left to right, top to bottom.
- **SFX**: a sound effect: 32 steps, each with its own pitch, wave, volume and effect.
- **Instrument**: a tracker voice: a wave plus an envelope and modulation.
- **Pattern**: 32 rows x 4 channels of tracker cells. **Song**: an order list of patterns plus a tempo.
- **Chip**: the sound synthesiser (4 voices) that plays SFX, songs and direct notes.
- **Tick**: one 1/120 s step of the chip's effect clock.

## FLOE-8 machine spec (SEMANTIC BINDING: floe8-spec)

The single source of truth in code is `src/machine/spec.js` (numbers) and `src/machine/api.js` (the Lua API list, which
drives the Lua bindings, the editor's completion and the API help).

| Part | Spec |
|---|---|
| Screen | 160 x 120 pixels, 16 colours (palette "Floe16"), 60 frames per second |
| Sprites | sheet of 128 x 128 pixels = 256 tiles of 8 x 8; 8 flag bits per tile |
| Map | 128 x 64 cells, one tile number per cell (0 = empty); one screen shows 20 x 15 cells |
| Sound | 4 channels; 8 waves: 0 square, 1 pulse 25%, 2 pulse 12.5%, 3 triangle, 4 saw, 5 sine, 6 noise, 7 FM bell |
| SFX | 64 slots; 32 steps each; step = pitch 0-63 (semitones above C2), wave 0-7, volume 0-7, effect 0-7; speed = ticks per step (1-255); loop start/end steps |
| SFX effects | 0 none, 1 slide (from the previous step's pitch), 2 vibrato, 3 drop (pitch falls), 4 swell (fade in), 5 fade out, 6 trill (alternates with the next step's pitch), 7 echo (repeat at half volume) |
| Instruments | 16; wave, attack, decay, sustain, release, volume, vibrato depth, vibrato speed, pitch sweep (all 0-15, sweep -8..7) |
| Patterns | 64; 32 rows x 4 channels; cell = note, instrument, volume, effect, parameter |
| Songs | 8; name, tempo in BPM (4 rows per beat), order list of pattern numbers, loop position |
| Input | 8 buttons per player: 0 left, 1 right, 2 up, 3 down, 4 A, 5 B, 6 X, 7 Y; player 1 keys: arrows, Z X A S; Enter = pause; gamepad (standard mapping); mouse position and buttons on the screen |
| Language | Lua 5.3 (fengari), with base, string, table, math, utf8 and coroutine libraries only |
| Callbacks | `init()` once, `update()` 60 times per second, `draw()` after each update |
| Storage | 64 numbers per cart that persist in the browser (`store`, `recall`) |

Tracker cell: note 0 = empty, 1-96 = C1..B8, 97 = note off. Instrument 0-15 or -1 (keep). Volume 0-15 or -1 (instrument
volume). Effect is a letter or empty, parameter 0-255 (two hex digits):

| Effect | Meaning |
|---|---|
| `A xy` | arpeggio: note, +x, +y semitones, one per tick |
| `U xx` | slide up xx/16 semitones per tick |
| `D xx` | slide down xx/16 semitones per tick |
| `P xx` | portamento towards the new note at xx/16 semitones per tick |
| `V xy` | vibrato: speed x, depth y |
| `F xy` | volume slide: up x, down y per row |
| `C xx` | cut the note after xx ticks |
| `T xx` | set tempo to xx BPM |

## Cart text format (`.floe`)

UTF-8 text. First line `FLOE8 1`. Sections start with a line `@@ <name>`; any section may be missing (then it is empty).

```
FLOE8 1
@@ meta
{"title": "Starfall", "author": "Penguin Suite", "description": "Shoot-'em-up", "controls": "arrows move   Z fire"}
@@ code
function init() ... end
@@ gfx
<up to 128 lines of up to 128 hex digits: one colour index per pixel; short lines and missing lines are 0>
@@ flags
<up to 256 two-hex-digit values, whitespace separated, tile 0 first>
@@ map
<up to 64 lines of up to 256 hex digits: two per cell>
@@ sfx
<one line per non-empty SFX: "id speed loopStart loopEnd" then 32 steps of 5 hex digits: pp w v e (pitch 2, wave 1, volume 1, effect 1)>
@@ inst
<one line per instrument: JSON object {"id", "name", "wave", "attack", "decay", "sustain", "release", "volume", "vibrato", "vibratoSpeed", "sweep"}>
@@ pattern <id>
<32 lines; each line 4 cells separated by " | "; a cell is "NNN II V FPP": note (C-4, C#4, === for off, ... empty), instrument (2 hex or ..), volume (1 hex or .), effect letter + 2 hex (or ...)>
@@ song
<one line per song: JSON object {"id", "name", "bpm", "order": [pattern ids], "loop": order index}>
```

The meta `controls` text is optional: the stopped screen shows it under the Run hint. Carts name keys in words (Z, X, A, S), never with the font's button glyphs. Run focuses the screen, so the keys go to the game.

Example pattern line: `C-4 00 F ... | ... .. . ... | E-5 03 . V24 | === .. . ...`

## Files

| Path | What it is |
|---|---|
| `src/machine/spec.js` | Machine constants and palette |
| `src/machine/font.js` | The built-in 4x6 pixel font |
| `src/machine/gfx.js` | Framebuffer and drawing primitives (pure JS, no DOM) |
| `src/machine/api.js` | Lua API list: name, signature, help, group |
| `src/machine/lua.js` | Lua VM: loads a cart's code, binds the API, runs callbacks, reports errors with lines |
| `src/machine/cart.js` | Cart model, cart text parse/serialise |
| `src/machine/pngcart.js` | PNG cart: label image plus the `flOe` chunk |
| `src/machine/audio/` | The chip (DSP shared by an AudioWorklet and a ScriptProcessor fallback), SFX and song sequencer |
| `src/machine/machine.js` | Runs a cart: fixed 60 Hz loop, input, audio, errors |
| `tools/run-cart.mjs` | Headless runner (Node): runs a cart for N frames with scripted input and writes PNG frames |
| `src/carts/*.floe` | The demo carts |

## Changes from QA (agents/reports/qa-console.md)

- Button glyphs 132-135 (A B X Y) are now a solid 5 x 5 block with the letter cut out as a 3 x 3 hole (the old open-top design read as "M").
- `Enter` pauses and resumes a running cart (when the screen, play mode or the page has focus); the gamepad Start button now also resumes (it only paused before).
- The app bar's icon-only tabs are one square wide (they were two), so the bar fits from 703 px; the run bar drops the fps readout, then the status word, as its pane narrows (`PlayerPane.svelte`, `BAR`).

## Kit changes (copy of the aviary-ui-style kit in `src/aviary/`)

Recorded as they are made.

- `svelte/SplitView.svelte`: `.sv-root` uses `overflow: clip` instead of `hidden`. With `hidden` it is still programmatically scrollable; the split handles' 6 px hit area overflows it, so a `scrollIntoView` inside a pane (CodeMirror near the bottom) scrolled the whole work area 6 px under the app bar. Every project needs this fix.

- Svelte 5.63 deprecates `class:` directives and `use:` actions (build warnings). `Ask`, `Dropdown`, `Modal` and `SplitPane` now use `class={[...]}` arrays and `{@attach fromAction(...)}` (`svelte/attachments`); `squares.js` stays an action and is attached with `fromAction`. Every project on this Svelte needs this.

- `themes/tide.css`: a pressed or active control at rest fills with `--hover` mixed 60% into `--panel`. In tide dark `--hover` (#2b4852) is almost `--line` (#314950), so the seams beside a pressed control vanished (found by hover_check).

- `svelte/Ask.svelte`: the main choice also gets the class `primary`. It had only `theme-primary`, but `base.css` styles dialog footer main actions as `.primary`, so Ask's main button showed as a plain button.

App-specific tokens live in `src/app.css`.

## Semantic bindings

- `floe8-spec`: `README.md` (machine spec table), `src/machine/spec.js`, `src/machine/api.js`.
- `app-bar-steps`: the `ICON_TABS` media query in `src/App.svelte` and the `@media` steps in its style.
- `floe-rules`: `tools/carts/floe-rules.mjs` and the rules section of `tools/carts/floe.lua`.

## Tools

- `node tools/run-cart.mjs <cart.floe> …` — headless runner (see the file header for options).
- `node tools/icons.mjs` — writes `src/icons.json`, the subset of mdi icons the source uses.
- `node tools/carts/<id>.mjs` — regenerates a demo cart from its generator and Lua source.

## Demo carts

Each is generated by `tools/carts/<id>.mjs` from `tools/carts/<id>.lua` (run `node tools/carts/<id>.mjs` after editing).

| id | Title | Genre | What it shows |
|---|---|---|---|
| `comet` | Comet Floe | shoot-'em-up | waves, power-ups, bombs, a guardian with bullet patterns; the planet surface is a 20x64 map strip scrolled under the stars; two songs |
| `floe` | Floe Slide | puzzle | 12 ice-sliding levels in the map, each proven solvable at its par by a breadth-first solver (`floe-rules.mjs`, `floe-levels.mjs`); undo, stars per level |
| `pip` | Pip's Peak | platformer | three scrolling levels in the map (ice, ledges, springs, crumbling blocks, crabs, checkpoints), coyote time and jump buffering |
| `rally` | Glacier Rush | racing | pseudo-3D road (projected segments filled with `trif`, hills hidden with `clip`), billboard sprites, traffic, a mountain panorama from the map, engine note |
| `aurora` | Aurora Loops | music toy | a 16-step loop sequencer played with `note()` and SFX drums (click-and-drag painting, tempo, four voices); the northern lights react to the notes; a title song in the tracker, a snowy horizon in the map, the loop saved with `store`/`recall` |

`floe-rules.mjs` and the Lua `try_move` in `floe.lua` implement the same rules (SEMANTIC BINDING: floe-rules).
