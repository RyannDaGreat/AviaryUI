# Penguin Audio

A multitrack audio recorder and editor that runs entirely in the browser. Vite + Svelte 5, built from the Aviary UI kit.
Dev server: `npx vite --host 0.0.0.0 --port 49140 --strictPort`. Build: `npx vite build` (writes `../../docs/audio`).

## What it does

- **Record** from a microphone (device choice, input and output level meters with peak hold and clip light), as a new track
  at the playhead while the other tracks play (overdub). The take is captured sample-exact by an AudioWorklet and shown live.
- **Import** WAV, MP3, Ogg, FLAC (and whatever the browser decodes) by menu, file picker or drag and drop.
- **Multitrack view** with sample-accurate zoom (down to two samples across the lane, with dots on the samples), a
  spectrogram view per track (waveform, spectrogram or both), ruler, label row, navigator strip.
- **Editing**: select by drag, shift-drag, typed start/end/length; cut, copy, paste, delete (ripple), silence, trim, split,
  duplicate to a new track; move clips in time and between tracks; clip fades by their handles; a volume envelope per track
  (envelope tool); track volume, pan, mute, solo; labels (flags and regions) with Audacity-style text import and export.
- **Effects** with preview and a frequency-response graph for the filters, each with presets: Amplify, Normalize, Reverse,
  Invert, Auto duck, Fade in and out, Equalizer (10 bands), High-pass, Low-pass, Notch (hum), Bass and treble, Compressor,
  Limiter, Noise gate, Noise reduction (learns a noise profile), Click removal, DC offset removal, Reverb, Echo, Pitch shift,
  Change tempo, Change speed. Generators: tone, chirp, noise, DTMF, silence.
- **Analyze** tab: spectrum of the selection with level statistics.
- **Output**: mixdown exactly as it plays (the export and the playback use the same Web Audio graph) to WAV 16/24/32-float,
  FLAC 16/24, MP3 (lamejs), Ogg Vorbis, WebM Opus; the project saves as a `.penguinaudio` zip (JSON + raw channels).
  Files always save: File System Access API when present, otherwise a download; always load: file picker or drop.
- **Demos** (synthesized when opened): Podcast intro (music bed ducked under a host voice, stingers), Sound design (seven
  tracks: riser, impact, whoosh, glitch, foley), Noisy recording (a voice buried in hiss, hum and clicks, to clean up).
- Light and dark mode, five colour families, shortcuts for everything (press `?`), undo/redo with a History tab.

## URL parameters

`?demo=podcast|sounddesign|noisy` `?theme=light|dark` `?family=nocturne|whiteboard|graphite|tide|sandstone`
`?panel=effects|analyze|labels|history` `?effect=<effect id>` `?view=wave|spectrum|both` `?dialog=export|help|about`

## Layout of the code

| Path | What |
|---|---|
| `src/audio/model.js` | Pure project model: clips, tracks, ripple edit, envelope, mixing. Immutable: undo = keep the old object |
| `src/audio/graph.js`, `engine.js`, `recorder.js` | The one Web Audio graph for playback and export; the engine; microphone capture |
| `src/audio/dsp/` | Effects, filters, dynamics, noise reduction, time/pitch, spectrogram (worker), presets |
| `src/audio/io/` | WAV, FLAC, MP3, Ogg, WebM encoders, project file (zip), labels, files (picker with fallbacks) |
| `src/demos/` | The three demo sessions and their synthesis helpers |
| `src/state.svelte.js`, `actions.js`, `commands.js` | Session state (runes), every command, the command table (menus, keys, help) |
| `src/ui/` | Components: lanes (canvas), timeline, track header, side panels, bars, dialogs |
| `src/aviary/` | The skill's kit, copied and customized (below) |
| `icon-subset.js` | Vite plugin: only the mdi icons the source names go into the bundle (3 MB -> ~30 kB) |

## Changes to the kit copy (`src/aviary/`)

- `svelte/Dropdown.svelte`: new props `menu` (an action menu: rows run commands, nothing stays selected, ARIA menu roles),
  `squares` (the menu's width in squares) and `title`.
- `themes/themes-base.css`: `--menu-row-height` is half a square (was 18 px), as the skill's rule 4 says.
- `base.css`: `--menu-max-height` is 28 rows so the Effect menu shows whole.
- `main.js` imports the icons from the `virtual:mdi-subset` plugin instead of the whole mdi collection.

## Deviations from the skill

- **HorizontalViewport** (SvelteLib) lays content out in real pixels with native scrolling. A three-minute track at sample
  level is billions of pixels, beyond the browser's element limit, so the lanes draw from a virtual view (start sample +
  pixels per sample, kept in `session.view`). The navigator copies HorizontalViewport's navigator model (drag the window to
  pan, its edges to zoom) and the wheel/pinch rules (Ctrl + wheel zooms about the pointer, Shift + wheel pans).
- The playhead line is 2 px wide (`--playhead-width`): it must read over waveforms.
- Waveform, ruler, spectrum and meter are canvases (they draw per pixel), so they are not bar controls.
- `vite.config.js`: `chunkSizeWarningLimit: 700` because the lazy Ogg Vorbis encoder chunk (wasm) is 606 kB.
- Svelte is pinned to 5.61.0 (later versions warn about the kit's `class:` / `use:`).
- Below `--app-min-width` (31 steps, about 1210 px) the page scrolls sideways: the app bar's controls are fixed whole squares and cannot shrink.
- In `vite dev` only, `main.js` sets `window.__session` so audit scripts can read the project. It is not in the build.

## Known gaps

See `agents/reports/audio.md`.
