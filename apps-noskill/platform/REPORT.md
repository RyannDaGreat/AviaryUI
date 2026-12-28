# Penguin Platformer — report

A static Svelte 5 + Vite web app: an original pixel-art platformer **and** a full level maker, with synthesized sound and chiptune music. Everything (art, sound, music, levels, names) is original and generated in code — no image/audio files, no CDN, no web fonts, no network requests at runtime.

* Build: `npx vite build` → `dist/` (relative `base: './'`, so it runs from any sub-folder). Build output has **no warnings**.
* Dev server (only ever on port 49550): `npx vite --host 0.0.0.0 --port 49550 --strictPort`.
* "Penguin Suite" link (`../../`) is on the title screen, in the editor header and in the pause menu.

## What the app does

**Title screen** – animated aurora-backdrop with a running penguin, *Play campaign*, *New level*, *Continue editing* (autosave), *Open file…*, six demo cards (live-rendered thumbnails, **Play** or **Edit a copy**), level-pack and "My levels" managers, controls/about dialogs. Drag-and-drop a level/pack file anywhere to open it.

**Player / physics** (fixed 60 Hz step, pixel units, 16 px tiles)
* Acceleration curves (separate ground / air / ice values, fast turn-around), walk vs. run (`X`/`Shift`), duck and belly-slide.
* Coyote time (0.1 s), jump buffering (0.13 s), variable jump height (tap ≈ 1.5 tiles, hold ≈ 4.2 tiles), apex hang, faster fall, corner correction on ceilings, wall-slide + wall-jump, ladders/vines, drop-through planks.
* Hearts (start 2, max 3), invulnerability frames, knock-back, hit-stop, screen shake, flash, particles (dust, debris, sparkles, bursts), floating score popups, checkpoints that keep blocks/coins state, time limit with hurry-up music.
* Power-ups: Fish (+heart), Wing Feather (double jump), Snow Orb (snowballs), Aurora Star (10 s invincibility), Hourglass (+20 s); coin blocks, power blocks, breakable bricks, crumble blocks, conveyors, slippery ice, springs, one-way planks, moving / dropping platforms, spikes (4 directions), lava, saws, keys and locked doors in three colours, signs, igloo goal.
* Enemies with distinct behaviours: **Shell Crab** (walker, turns at ledges), **Spike Urchin** (un-stompable walker), **Cave Flutter** (sine-wave flyer), **Leap Frog** (hops toward you), **Snow Cannon** (shoots), **Buzz Drone** (homes in), **Ice Slammer** (drops when you walk under it), and the boss **Grand Walrus** (pace → wind-up → charge → stun; periodic jump-slam with shock-waves; drops the golden key).
* Input: keyboard, standard-mapping gamepad (stick/d-pad, A/Y/LB jump, X/B/RB/RT run, Start pause, Back restart) and simple on-screen touch buttons on touch devices.
* Audio: all sound effects and eight chiptune tracks (frost, pines, crystal, ember, night, boss, title, victory) are synthesized with Web Audio (pulse/triangle/noise voices with look-ahead scheduling); jingles for start/win/lose; music speeds up when time is low. Volume sliders and mute are in the pause menu; `M` mutes.

**Editor**
* Tools: pencil, eraser, line, rectangle (filled/hollow), flood fill, select (marquee, move by dragging, copy / cut / paste / delete), eyedropper, pan, and *test-from-spot*. Right-click erases. Painting entities by dragging places rows of coins, etc.
* Three tile layers (background decor / main-collides / foreground decor) with visibility toggles and "dim inactive layers", plus an objects toggle. 11 solid blocks, 6 hazards/special tiles, 16 decor tiles, 25 object types.
* Inspector for the selected object (direction, speed, range, motion axis, colour, sign text…); moving platforms and saws show their path in yellow.
* Level settings dialog: name, author, theme (4 tile themes), background/parallax art (6) + parallax strength, music (+ preview), time limit, gravity, size up to 300×80 with anchor for grow/shrink. All undoable.
* Pan/zoom (wheel, `+`/`-`, `Home` fit, Space-drag, middle-drag, arrow keys) and a clickable/draggable **minimap** with the view rectangle.
* **Instant play-test**: `P` (from start), `Shift+P` (from the cell under the cursor), the *test-from-spot* tool (`T`), or the header buttons. `Esc` → pause → back to editor.
* Undo/redo (Ctrl+Z / Ctrl+Y) for strokes, shapes, fills, entity placement/edit/move/delete, paste/move/cut, level settings — and for pack edits in the pack manager.
* Autosave to browser storage every edit; "My levels" library; unsaved-changes prompt.

**Files** – levels are `*.penguin-level.json` (RLE-compressed layers), packs are `*.penguin-pack.json`. Save/Open use the **File System Access API** where it exists and is allowed; otherwise (plain-http LAN address, Firefox, Safari…) saving is a **download link** and opening is a **file chooser**. The UI says which mode is active (title-screen footer, About dialog, and the save toast explains that native dialogs need https:// or localhost). Invalid files give an explanatory toast; storage-quota failures are reported, never swallowed. Gamepads: the pause menu states whether a pad is connected, or that browsers only expose pads on https/localhost.

## Demos (also reachable from *Demos* menu in the editor)

| # | Level | Theme / music | Difficulty | What it teaches |
|---|---|---|---|---|
| 1 | First Waddle | Frostbite Fields (ice), *Frost Frolic* | ★ | move, jump, run, stomp, coin blocks, spring, glide platform, checkpoint |
| 2 | Pine Hollow Trail | Pine Hollow (forest), *Pine Hollow Hike* | ★★ | hoppers, urchins, spike pit with planks, ladder, canopy walkway, gold key + locked door |
| 3 | Slippery Slopes | Frostbite Fields, night sky, *Night Waddle*, 6:00 | ★★★ | ice, conveyors, cannon, crumble bridge over spikes, Wing Feather double-jump gap, vertical lift, Aurora-Star run |
| 4 | Crystal Caverns | Crystal Caverns (cave), *Crystal Drift*, 7:00 | ★★★★ | slammers, bats, lava + dropping platforms, drone, ladder, saw gauntlet, ruby key + door |
| 5 | Ember Forge | Ember Forge (volcano), *Ember March*, 5:30 | ★★★★★ | lava lake with pillars and gliders, conveyors, crumble bridge, plank tower with saws, hourglass, slammers, final lava jump |
| 6 | Walrus Throne | ice + night, *Walrus Rumble* | boss | defeat the Grand Walrus (stomps or snowballs), take the key, open the door |

*Play campaign* chains all six (carrying score/coins, stars per level, finale screen with totals). The campaign is an editable pack (reorder / remove / add the level you are editing, rename, save/load as a file, reset to built-in).

## What I tested (all headless Chrome via puppeteer, `--no-sandbox`, driven like a user)

Scripts are in `tests/`; screenshots are in `tests/shots/` and I looked at them (the art, level layouts, HUD, menus, small-window layout were inspected and fixed where wrong: e.g. missing floor tiles under a cannon/ladder, decor hidden by the back wall, clipped dropdown menus, emoji glyphs rendering as boxes, toast covering the boss bar).

* `mechanics.mjs` — 31 headless checks of the rules on tiny levels: variable jump heights, acceleration/turn curves, coyote time (and its expiry), jump buffering, coin/brick blocks, stomp, damage + i-frames, spikes, lava, pits, checkpoint respawn, wall-jump, ladder, spring, moving platform carry, keys/doors, snowballs, time limit, goal. **All pass.**
* `solver.mjs` — a best-first search that plays the *real engine* with macro inputs and proves completability: **levels 1, 3, 4, 5 solved** (≈12–18 s routes). Level 2: the search reached and opened the final door; door→goal verified separately (full single-search solve exceeded my time budget). Level 6 (boss) is non-deterministic; a naive run-and-jump bot beat the boss once, and its win flow is covered by the e2e teleport test.
* `e2e-play.mjs` — from the title screen: each of the 6 demos loads, music is actually scheduling notes, real keyboard input moves the penguin, teleport-to-goal shows the "Level Clear" overlay and returns to the title; then the whole campaign is played through to the finale dialog.
* `e2e-editor.mjs` (57 checks, run in 3 configurations: localhost without FS API, localhost with an injected fake File System Access picker, and over the **LAN IP `http://<lan-ip>:49550` = non-secure context**) — new-level dialog; pencil / line / rectangle / fill / eraser / right-click erase; undo/redo via keys and buttons; background and foreground layers; placing enemies, platforms, coins (drag), door, goal, unique start; inspector edit + its undo; select / copy / paste / move object / delete; wheel zoom, Space-pan, minimap navigation; settings dialog apply + undo; play-test (`P`, `Shift+P`, test-from-spot tool, pause menu, back to editor); **Ctrl+S** (verified the downloaded JSON, or the picker output) and **Ctrl+O** (file chooser) with the unsaved-changes prompt; all six demos opened through the Demos menu; pack manager: add, save pack file, remove, load pack file, play-all.
* `e2e-pad.mjs` — a mocked Gamepad (stick moves, A jumps, Start pauses, pad name shown).
* `e2e-sub.mjs` — the built `dist/` served from `/a/b/penguin/`: renders, plays, editor opens, no external requests, *Penguin Suite* resolves to `/a/`.
* Also run against the production build served by `vite preview` on 49550 (final pass: all suites green, 0 console errors).

## Known gaps / honest limits

* **No slopes** — collision is axis-aligned tile boxes (that is what keeps the physics tight and predictable).
* I could not *listen* to the audio. I verified the synthesis programmatically (every effect and every track produces non-silent, non-clipping output; the music scheduler runs in the real app), but taste/mix is unverified by ear.
* Gamepad is tested only with a mocked pad; native file dialogs (File System Access) only with a fake implementation (headless Chrome cannot open real OS dialogs). Touch controls are basic and untested on a real device. Only Chromium was tested (the code avoids Chromium-only APIs except the optional File System Access API, which has a fallback).
* Level 2 and 6 were not completed end-to-end by an automated solver in one go (see above); difficulty tuning of the later levels is by reasoning and spot checks, not by human playtesting.
* The editor has no tile rotation, no multi-select of mixed layers by lasso across non-rectangular areas, and the pack manager has no thumbnails. Flood fill is capped at 40 000 cells.
* Enemy AI wakes when first on screen and then stays active; a very large number of simultaneous entities (hundreds) has not been profiled.
* Lava is themed per tileset (orange in ice/volcano, green goo in forest, magenta in cave) — all deadly.

## Design choices (look and layout)

* **Retro-chunky, crisp pixels.** The game renders into a low-resolution canvas at an *integer* scale (`round(height/224)`), then the browser upscales with `image-rendering: pixelated`. That keeps every pixel square, avoids tile seams and gives roughly 14 tiles of height on any screen. The editor uses free zoom but snaps every tile's rectangle to whole device pixels to avoid seams.
* **Everything procedural.** Sprites and tiles are rasterised per-pixel into tiny canvases with an auto-outline pass and themed palettes (ice / forest / cave / volcano), so there are no image files at all and each theme re-skins the same tile ids. Backdrops are multi-layer parallax with animated aurora, clouds, spores, embers.
* **Dark "polar night" UI** (deep navy panels, cyan for structure, amber for the active/primary thing) so the colourful level art is the brightest thing on screen. Layout follows level-editor convention: menu bar on top, vertical tool strip left, canvas centre, layers/inspector/minimap right, palette dock along the bottom, status bar with cursor tile + zoom + hints. The header collapses to icons below ~1260 px so the menus never clip.
* **Game feel over realism**: asymmetric gravity (floaty apex, heavy fall), generous coyote/buffer windows, run-jump bonus, hit-stop on stomps/hits, squash-and-stretch on the penguin, small particle bursts on every interaction.
* **Never fail silently**: every file/storage/audio/gamepad limitation produces either a toast or a sentence in the UI, and the app explicitly adapts when it is not in a secure context.
* **Safe by default**: unsaved-change prompts, autosave, undo everywhere something is edited, and nothing is sent anywhere.
