# Penguin Audio — report

A multitrack audio recorder and editor that runs entirely in the browser (static site, Vite + Svelte 5, no CDN, no web fonts, no network at runtime).
Build: `npx vite build` → `dist/` (relative `base: './'`, so it works from any sub-folder). Dev: `npx vite --host 0.0.0.0 --port 49600 --strictPort`.

## What the app does

**Record** – input-device picker, mono/stereo, live input meters, *Monitor* mode (meters without recording), pause/resume, record onto a new track or append to the selected one (`R` / `Shift+R`). Capture uses an AudioWorklet (ScriptProcessor fallback) on a dedicated AudioContext at the device's native rate and is resampled to the project rate when it stops. Live waveform while recording; after stopping a toast offers **Save WAV…** straight away.

**Import / decode** – WAV, MP3, OGG, FLAC (and whatever else the browser decodes) via file picker, drag-and-drop, or File ▸ Import. Mono stays mono, stereo stays stereo; everything is resampled to the project rate.

**Multitrack view** – per-track gain, pan, mute, solo, rename, colour, resize, reorder. Each track can show *waveform*, *spectrogram* or *waveform + spectrogram* (STFT with cached frames; mel/log/linear frequency scale, range and max-frequency settings, frequency tick labels). Waveform shows peak + RMS, optional dB scale. Zoom goes from 10-minute overviews down to **0.02 samples per pixel**: at ≥6 px/sample individual samples are drawn as stems and dots, and the ruler switches to sample numbers. A min/max/RMS pyramid keeps a 10-minute stereo track scrolling at ~30 fps.

**Editing** (all non-destructive on clips, all undoable) – click/drag/shift selection with edge handles, snapping to clip edges/labels/selection, double-click selects a clip; cut / copy / paste (insert) / paste-over / delete (ripple) / split-delete / **silence** / **trim** / **split** / join / duplicate-to-new-track; **time-shift** tool (drag clips in time and between tracks); **fade handles** on every clip; **envelope tool** (click to add breakpoints, drag, Alt-click to delete); **draw tool** for editing individual samples; zoom tool; select-all/none/to-start/to-end, cursor navigation, loop playback, pause.

**Effects (with Preview and optional live-preview)** – Amplify, Normalize, Fade in/out, Graphic EQ (interactive 10-band curve + presets), Filter (high-pass / low-pass / notch / mains-hum remover), Compressor, Limiter, Noise Gate, **Noise Reduction** (capture a noise profile from a selection, then spectral gating with sensitivity/smoothing), Reverb, Echo (incl. ping-pong), Pitch Shift, Change Tempo, Change Speed, Reverse, Invert, Remove DC offset. Effects run in a Web Worker and apply to the selection or to entire tracks; reverb/echo tails are kept; tempo/speed ripple the following audio and labels. *Repeat last effect* = `Ctrl+R`. Plus **Analyze ▸ Plot spectrum** (average spectrum with hover read-out, note name, peak/RMS).

**Generate** – tone (sine/square/saw/triangle), white/pink/brown noise, silence.

**Labels** – point and region labels in their own lane (two rows to avoid overlap): add with `Ctrl+B`, double-click the lane, inline text editing, drag to move/resize, label list dialog, split clips at labels, import/export as tab-separated text.

**Mixing & export** – Mix & render to a new track; export dialog for **WAV** (16/24/32-bit float, dither), **MP3** (lamejs, 96–320 kbps, in a worker) and **OGG/WebM Opus** (true `.ogg` through WebCodecs when available, otherwise real-time MediaRecorder `.ogg`/`.webm`); sample-rate, mono/stereo, whole project or selection, auto-scale to avoid clipping.

**Projects** – single-file `.pgaudio` (header JSON + float32 PCM; only the used part of each source is stored). Save / Save As / Open use the File System Access API where available; otherwise a download link and a file input. Silent re-save to the same handle, dirty-flag + unsaved-changes prompts, `beforeunload` guard, and an IndexedDB **crash-recovery copy** offered on the start screen.

**Plain-http / LAN use** – on `http://<LAN-IP>` the page is not a secure context: no `getUserMedia`, no native file pickers, no WebCodecs. The app detects this, shows a banner on the start screen and a status-bar chip, explains exactly what is blocked and how to fix it (https/localhost, Chromium flag, or import a recording) when you press Record, and falls back automatically for everything else: saving/exporting by download, opening by file input, OGG via MediaRecorder, effects/demos/MP3/WAV unchanged. Help ▸ *Browser & security status* lists each capability. Saving never depends on the picker: if the picker or the write fails the data is handed to the browser as a download.

**Other** – undo/redo (80 steps, history dialog, track sliders coalesce), full keyboard map (`?` shows it), context menus, "Penguin Suite" link to `../../`, Demos menu and start screen.

## Demos (all synthesized in code at click time)

1. **Podcast Intro** (≈29 s, 4 tracks) – formant-synthesized "announcer" in three phrases, an A-minor 100-BPM music bed (pad, bass, arpeggio, drums) with a **volume envelope that ducks it under the voice** and a fade-out, a jingle stinger (start and outro) and a whoosh riser; 8 labels.
2. **Sound Design Lab** (20 s, 5 tracks) – laser chirps, impact boom with long tail, engine drone with sweeping filter, glitch bells, riser; spectrogram and multi-view lanes; clips deliberately off-grid for time-shifting.
3. **Noisy Recording Rescue** (16 s) – speech-like take with hiss, 60 Hz hum + harmonics, rumble, pops, clicks and a clipped shout, room-tone region pre-selected for the noise profile, plus a muted clean reference track for A/B.
4. **Beat Sketch** (16 s, 5 tracks) – drums, bass, chords, lead and FX made of many short clips for practicing split/duplicate/move/join.

Each demo opens with a docked *Session notes* panel describing what to try.

## What was tested

Everything was driven headless with Puppeteer (`--no-sandbox`, fake microphone flags) against both the dev server and the production build; screenshots were inspected and issues fixed. Scripts live in `test/` (`test/runall.sh` runs all of them; set `APP_URL` for another origin).

| script | coverage |
|---|---|
| `e2e1` | all 4 demos open, have tracks/labels, play and stop; mouse selection; copy/paste/cut/silence/trim/split/join/duplicate; undo/redo; time-shift, envelope, fade handle, ctrl-wheel zoom, sample-level zoom, draw tool |
| `e2e2` | noise-profile → Noise Reduction (noise floor −8 dB or better, undo restores exactly); **every effect** through its dialog: preview plays, apply = one undo step, length rules, undo restores audio; track mute/solo/rename/view/gain/add/remove/tone/noise/mix-render; labels (add, inline edit, list); shortcuts/about/history dialogs; Penguin Suite link target |
| `e2e3` | Save project by download → New → Open via file input → byte-identical structure and audio checksums; export WAV/MP3/OGG/selection-24-bit-mono (files validated with ffprobe/ffmpeg too); import WAV/MP3/OGG/FLAC (FLAC produced by a tiny test encoder, verified with ffmpeg); drag-and-drop import; label export/import |
| `e2e4` | recording with a fake mic (levels, pause, resample, undo step, Save-WAV toast, append recording, monitor); **plain-http LAN address**: not secure, mic dialog explains, save/export/OGG all work by download |
| `e2e5` | mocked File System Access picker (silent re-save, Save As); loop playback, pause/resume, edit and mute while playing; keyboard navigation; spectrogram menu; toolbar tools; zoom-tool drag; context menus; 10-minute stereo track draw/scroll timing |
| `e2e6` | clip drag between tracks, fade-out, envelope delete, label drag, paste-over, stereo→mono, crash-recovery autosave → restore |
| `e2e7` | spectrum analyser finds the hum, hum filter removes it, split at labels |
| `subfolder.mjs` | `dist/` served at `/apps/penguin-audio/` (worker + assets load, no 4xx), Penguin Suite link navigates to the hub |
| `dsp.test.mjs`, `demos.test.mjs` | Node unit tests for every effect (levels, lengths, pitch accuracy, limiter ceiling, noise-reduction attenuation…) and 653 checks on demo audio (levels, hum at 60 Hz, noise floor, labels, ducking ramps) |

`npx vite build` finishes with no warnings.

## Known gaps

- I could not listen to anything. Demo audio and effect quality were verified by analysis (spectra, levels, pitch tracking, SNR), not by ear.
- Only Chromium (headless Chrome for Testing) was exercised. Firefox/Safari paths (Safari AudioContext quirks, Firefox's MediaRecorder `.ogg`, no WebCodecs) are coded but untested.
- OGG/WebM export on a non-secure page runs in real time (MediaRecorder) and yields `.webm` in Chromium, without a duration header; on secure pages it writes a real Ogg Opus file.
- Playback is rebuilt from clip buffers: an edit during playback restarts playback from the current position (a short blip); track gain/pan/mute/solo change live.
- No per-track meters, no stereo-track splitting into two mono tracks, no clip crossfades, no beat grid, no spectral-edit tools, and no click-removal/de-clip effects (use Silence, the Draw tool, Limiter/Compressor instead).
- Noise reduction is stationary-noise spectral gating, so it will leave some "musical noise" at extreme settings. WSOLA pitch/tempo is clean for speech and simple music but not transparent on dense mixes.
- Very long recordings (hours) are held in memory as Float32; the project file stores raw float32 and is large (≈ 10 MB per minute of stereo).
- Menus are mouse-driven (shortcuts cover the main actions, but no arrow-key menu navigation).

## Design choices (look & layout)

- **Dark "polar night" palette** (deep navy panels, ice-blue accent, mint for labels/levels, a warm amber playhead). Audio editors are used for long sessions, often in dim rooms; dark surfaces make the coloured waveforms the brightest thing on screen, and the amber playhead is the only warm element so it is never lost. The penguin mascot/logo is original inline SVG; icons are inline paths (no icon font).
- **Audacity-like structure** because users expect it: menu bar → transport/tools/edit/zoom toolbar → time/selection/device row → track headers on the left with the canvas timeline on the right → status bar. Track headers carry everything per-track (M/S, view mode, gain, pan) so no hidden panels are needed.
- **Two canvas layers**: a static layer (waveforms/spectrograms/ruler/labels, redrawn on edits and zoom) and a cheap overlay (selection, cursor, playhead, snap guides) so playback animation never re-renders audio.
- **Clips, not raw buffers**: edits are metadata changes on immutable sources, which makes undo cheap (snapshot of clip JSON) and cut/split/shift instant on long recordings.
- **Clip header bar = drag handle** (time-shift without switching tools) with fade handles at both ends; the envelope line is drawn as an overlay so ducking is visible at a glance.
- **Docked session notes** instead of a floating card so they never cover the waveform; they collapse to a tab.
- **Truthful environment handling**: capability checks, one dialog that explains *why* a feature is unavailable and what still works, rather than disabled buttons with no explanation. All errors surface as toasts or dialogs — nothing fails silently.
- **Single command registry** drives menus, toolbar enable-states, context menus and shortcuts, so shortcut hints in menus can never drift from behaviour.
