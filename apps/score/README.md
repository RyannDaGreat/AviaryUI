# Penguin Score

A notation editor in the browser: engrave, enter, hear and export music. Vite + Svelte 5 (pinned 5.61.0), static output
in `../../docs/score/`. Everything is bundled: no CDN, no server.

```
npm install
npm run dev      # http://<lan ip>:49420 (strict port)
npm run build    # icons subset, then vite build -> ../../docs/score
```

## How it works

- **Model** (`src/model/`): one JSON score (parts, staves, bars, four voices per staff, events with ids). Every edit is
  `store.commit(label, mutate)` on a clone, so undo and redo are the old and the new object. Ticks per quarter: 20160.
- **Engraver** (`src/render/engraver.js`): the model is written as MusicXML (`model/musicxml-write.js`), Verovio (WASM)
  turns it into SVG pages, and a click on a drawn note finds its model note through the note id.
- **Commands** (`src/commands.js`): the one registry. Menus, bar buttons, palette tiles, the command palette (Ctrl+K), the
  shortcut bar and the keyboard all read it.
- **Playback** (`src/player.js`, `src/audio/`): own Web Audio synth (20 instruments), per-staff mixer, loop, metronome,
  count-in, tempo scale, WAV export through an `OfflineAudioContext`.
- **Files** (`src/files.js`): project (`.pscore.json`), MusicXML (`.musicxml`, `.mxl`), MIDI, PDF, PNG, SVG, WAV. The File
  System Access API is used where the browser has it (secure context); otherwise save is a download and open is a file input.
  Dropping a file on the window opens it.

## Address options

`?demo=<id|none>` `?theme=light|dark` `?family=nocturne|whiteboard|graphite|tide|sandstone` `?panel=palette|mixer|parts|score`
`?side=0` `?focus=1` (page only) `?view=page|continuous` `?paper=a4|letter` `?font=Leipzig|Bravura|Leland|Gootville|Petaluma` `?paper-ink=night`
`?scale=<percent>` `?dialog=new|help|prompt` `?palette=1` `?mode=input` `?part=<index>` `?debug=1` (exposes
`window.penguinScore = {store, commands}` for browser checks).

## Changes to the Aviary kit copy (`src/aviary/`)

- `svelte/Dropdown.svelte`: new prop `menuSquares` (a menu wider than its trigger, in whole squares, left edges aligned).
  The menu's maximum height reads `--menu-max-height` (default 240px), so long menus show whole rows.
- `svelte/Modal.svelte`: Escape does not close the dialog while a menu inside it is open; the menu takes the key first.
- `src/lib/PanZoom.svelte` is the SvelteLib component with: a `constrain` prop (keeps the pages on screen), `horizontalWheel`
  (continuous view scrolls sideways), middle-button and touch pan, wheel/touch handlers attached non-passive (Svelte 5 makes
  `onwheel` passive, so `preventDefault` would fail), and an `api()` export.

## Deviations from the skill

Recorded in `agents/reports/score.md` (skill feedback section).
