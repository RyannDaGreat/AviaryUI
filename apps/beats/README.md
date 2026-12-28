# Penguin Beats

A pattern-based music studio in the browser: channel rack with step sequencer, piano roll, playlist, mixer with insert
effects and sends, built-in instruments and the WebSurge synthesizer, automation, offline WAV render, demo songs. Vite + Svelte 5, Web Audio.

## Architecture (module ownership)

| Path | What | Contract |
|---|---|---|
| `src/model/time.js` | PPQ 96, step = 24 ticks, swing, bar math, pitch names | pure |
| `src/model/specs.js` | Every instrument/effect/channel/mixer parameter: range, curve, default, unit | the engine, inspector, automation and demos all read these keys |
| `src/model/project.js` | Project JSON shape (doc comment at top), factories, `compileEvents`, `compileAutomation`, `wouldCycle` | pure |
| `src/state/app.svelte.js` | The store `app` (project, selection, transport), `edit(fn)` / `beginGesture()` / `endGesture()` undo, play/stop/seek, live notes | every view imports it |
| `src/audio/engine.js` | The audio engine singleton (interface documented at its top) | the only module that touches Web Audio |
| `src/audio/**` | instruments, synthesized kit, effects, mixer, scheduler, worklets, WAV render | |
| `src/demos/**` | demo songs: `index.js` exports `DEMOS = [{id, name, genre, bpm, description, build: () => project}]` | build only through `project.js` factories |
| `src/ui/*.svelte` | views: TopBar, Browser, Playlist (+ canvas, ruler, track headers, automation), Dock (ChannelRack, PianoRoll, Mixer), Inspector (channel, track, effect panels), StatusBar, Knob, NameDialog | |
| `src/model/notes.js`, `roll.js` | pure note helpers (step notes, quantize, scales) and piano-roll geometry | pure, doctested |
| `src/state/*` | `app` store, `channels.svelte.js` (add/clone/delete), `files.svelte.js` (save/open/import), `input.js` (shortcuts, keyboard piano, MIDI), `views.svelte.js`, `automation.js`, `mixerOps.js` | files that use runes are named `.svelte.js` |
| `src/aviary/` | copy of the aviary-ui-style kit (see Kit changes) | |
| `src/dev/` | dev-only pages (kit gallery at `?gallery=1`, audio test pages); not in the build | |

Rules every module follows:
- Edit the project only through `edit(project => …)` (one undo step) or `beginGesture()` … direct changes … `endGesture()` (drags).
- The engine is synced from the store automatically (`syncEngine()` in App); views never call `engine.sync`.
- Ticks everywhere (time.js). Velocities 0..1. Pitches MIDI (60 = C5). Automation values 0..1 (knob travel via specs).
- Colours: theme tokens for chrome; clip/channel colours are user data from `PALETTE` (project.js).

## Kit changes

- `src/aviary/` is a copy of the skill's `kit/` (2026-12-21), unchanged. It predates the kit's command palette, so `CommandPalette`, `ShortcutBar` and `KeyCombo` are not in it.
- App-level changes live in `src/beats.css` and `src/ui/views.css` (tokens for the roll, the keys, the LEDs). `Knob.svelte` takes `tip={false}` to drop its title tooltip when a label is already on screen.

## Icons

`scripts/icons.mjs` writes `src/icons.json` with only the `mdi:*` icons named in `src/` (runs before dev and build).

## URL parameters (for checks and links)

`?demo=<id|none>` opens a demo (by id; an unknown id is an error), `?mode=pattern|song`, `?pattern=<name>`, `?channel=<name>`, `?mixer=<track>`,
`?dock=rack|piano|mixer`, `?inspect=channel|mixer`, `?browser=0`, `?inspector=0`. A name that matches nothing throws.
In dev builds `globalThis.__app` and `globalThis.__engine` are exposed. `?gallery=1` shows the kit gallery (dev only).

## Demo sections: Demo songs and Penguin Voxel songs

The browser (left pane) has two boxed sections, both open at once, each with its own count and its own scroll, both filtered by the one search box
(results stay under their section; a section with no match says so). The Demos menu in the top bar lists the same songs: the built-in demos first, then a
"Penguin Voxel songs" heading and the Voxel songs.
- **Demo songs**: the built-in demos of `src/demos/index.js` (`DEMOS`). Their order and names do not change; `scripts/test_voxel_songs.mjs` fails when one is removed, renamed or moved.
- **Penguin Voxel songs**: all the music of the game Penguin Voxel (`apps/voxel`), each opening as a normal editable project (play, edit notes, change instruments, export).
  Data: `src/demos/voxel/index.json` (the list: name, where it plays in the game, mood, kind, tempo, length) and `src/demos/voxel/songs/<id>.json` (one project each, loaded when opened).
  `?demo=<id>` opens one (ids are in the index, for example `title-hearthlight`, `clair-de-lune`, `meadow-day-218`).

Kinds (`kind` in the index): `song` (57 at the time of writing, 73 sidecars in all: composed in Beats for the game, the project is the source itself, nothing lost), `composition` (16, from music295: the game songs of `apps/voxel/src/game/music/compositions/`, plain note data turned into one channel per track, sung tracks as Penguin Voice channels with lyrics; the game renders them from a soundfont, Beats plays its own instruments, so pitches and timing are exact and the sound is the nearest family, `COMPOSITION_MAP` in `build.mjs`), `arranged` (45: a public-domain piece
that the game's arranger re-voices per place; frozen from the generator, the arranger is seeded so it is the same notes every time; the intro bar and both passes of the game's performance
are written out, the tension stem is there muted), `scored` (Clair de Lune: the game's piano performance with its rubato baked into the note times), `muzak` (the Backrooms mall tune, four loops),
`stinger` (the five short phrases, in C major).

**Refresh**: `node apps/beats/scripts/import_voxel_songs.mjs` rewrites those files from the game's own modules (a song added in the usual way, a sidecar json in `apps/voxel/src/game/music/songs/` with its Beats
source in `apps/voxel/tools/music/`, is picked up with no edit here). It is deterministic; `--check` writes nothing and exits 1 when the files are out of date. A song it cannot convert is listed with the reason
and the exit code is 1. Run `node apps/beats/scripts/test_voxel_songs.mjs` after: every song loads, plays events, tempo and length match the game. A new theme in the game needs one line in `scripts/voxel_import/where.mjs`.
Code: `scripts/voxel_import/` (`sources.mjs` reads the game, `build.mjs` makes projects, `where.mjs` the places and moods).

Not editable-faithful: the game's voices are replaced by the closest Beats instruments (`VOICE_MAP` in `build.mjs`), so an arranged piece sounds like itself but not like the game; the game's echo send and the
per-note humanising of its own synthesis are not carried over (the arranger's seeded timing and velocity jitter are); Clair de Lune's tempo curve is baked into note times, so its bar lines do not follow the
notes; a stinger is in C major (the game transposes it to the key of the music playing); the mall tune is four loops of an endless one. Not converted: sound-effect jingles (synthesis code, not notes) and the old
generative mood engine in `apps/voxel/src/game/audio.js` (no caller left). One Voxel song is sung: Mayday Signal (storm) keeps its Penguin Voice channels with the lyrics and phonemes on the notes, as the song file has them.

## MIDI import

File > Import MIDI… (or drop a `.mid` / `.midi` file on the window) replaces the open project with the file's music. The parsing is
`@tonejs/midi`; the conversion is `src/model/midiImport.js` (pure, doctested; node test in `agents/.scratchpad/beats3/midi_unit.mjs`).
- Every MIDI track becomes a channel on its own mixer insert (with a small reverb send). The General MIDI program picks the closest
  built-in preset (`GM_RANGES`); MIDI volume (CC 7) and pan (CC 10) set the insert.
- MIDI channel 10 becomes sampler channels, one per drum sound, by the General MIDI drum map (notes 35 to 87), on one "Drums" insert.
- Notes go into 4-bar patterns on the song timeline, one playlist row per track; equal patterns are shared. Tempo and time signature
  come from the file (the first of each; later changes are reported in the summary, not imported).
- A summary dialog lists tracks, notes, tempo, the likely melody (the highest track that plays one line at a time) and anything left
  out. A file that cannot be read shows an error dialog.
- Cover path (also in the Help dialog, the ? button in the top bar): Import MIDI, then the summary's "Sing <track>" button (or "Sing"
  in the piano roll on any channel) switches the channel to Penguin Voice and opens the Lyrics panel. Paste the words and press
  Fit lyrics: one syllable per note over the whole track in song order, "_" on the surplus notes (slurred and short ones first),
  extra syllables flagged, a note-by-note preview, then Apply fit. Chords on a sung track are cut to their top note (`skyline`).
- Dropping a `.pbeats` project opens it. Other files show an error.

## WebSurge (Surge XT as an instrument)

Add channel > WebSurge gives a channel the Surge XT synthesizer (compiled to WebAssembly by WebSurge, github.com/RyannDaGreat/WebSurge;
Surge XT by the Surge Synth Team) with all 3559 of its presets: 639 factory presets and 2920 from 37 third-party banks.
- **Preset**: the preset button in the inspector opens a browser (search across every bank, banks on the left, categories as groups).
  Clicking a preset loads it into the channel and plays a note; Use keeps it (one undo step), Cancel or Escape puts the old one back.
- **WebSurge window**: the real Surge interface drawn to a canvas, in a floating panel. It follows the selected WebSurge channel.
  Knobs moved there are heard on that channel and saved in the project as the channel's edits (`params.tweaks`, Surge parameter
  index to 0..1) and macros (`macro1..8`); one drag is one undo step. Limits of the GUI module: its knobs always open at the
  preset's own positions (it has no way to set a parameter, so earlier edits are heard and saved but not drawn); modulation routing
  edits are not reported; the keyboard stays with Beats (Surge's own text fields do not receive keys).
- **Saved in `.pbeats`**: `patch` (preset id, `Bank/Category/Name`), `tweaks`, `octave`, `gain`, `macro1..8`, `cutoff`, `resonance`
  (the last ten only act once away from 0.5, so a preset keeps its own values; automation moves them freely).
- **Where the engine runs**: on a secure page (https, localhost) in an AudioWorklet, one engine per channel; on plain http, and for the
  WAV render, on the main thread, rendering audio ahead of the clock (`?websurge=ahead` forces this path on a secure page). Both paths
  play from the piano roll, the step sequencer and the live keyboard, and export. Plain http shows a status-bar notice; live keys
  answer a little later there.
- **Files**: `public/websurge/` is generated by `node scripts/websurge_pack.mjs <clone of WebSurge>` (needs `zstd`; run it again after
  any change to `src/audio/websurge/core.js` or `processor.js`, which are copied into `worklet.js`). It holds the engine and window
  modules (zstd), 55 solid zstd packs of patches and wavetables (about 68 MB), and `catalog.json`. Packs load when a preset needs them.
  The production build (`npm run build`) then runs `scripts/websurge_prune.mjs`: GitHub Pages sites may not pass 1 GB and `docs/` was at
  966 MB, so the 37 third-party banks (52 MB of packs) are left out of `docs/beats` and loaded one patch at a time from WebSurge's own
  Pages site when chosen (`catalog.json` gets a `remote` entry; the list and search still cover all 3559 presets; those banks need the
  internet). The factory presets, wavetables and engines (about 15 MB) ship with the app. The dev server keeps everything local.
- Code: `src/audio/websurge/` (core, processor, backend, assets, gui, status), `src/audio/instruments/websurge.js`,
  `src/ui/WebSurge{Panel,Browser,Window}.svelte`, `src/state/websurge*.js`.

## Plain http

On a plain http page (not localhost) there is no AudioWorklet (WebSurge renders on the main thread there), no Web MIDI and no file pickers. Sidechain ducking is
scheduled from note events, so audio still works; Save and Import use a download link and a file input; the status bar says
"Plain http: no MIDI".
