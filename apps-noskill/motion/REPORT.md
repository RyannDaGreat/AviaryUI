# Penguin Motion — build report

A multitrack timeline video editor and GPU compositor that runs entirely in the browser
(Svelte 5 + Vite, plain JS, WebGL2, Web Audio, WebCodecs). Static site: `npx vite build` → `dist/`,
`base: './'`, nothing is fetched from a CDN, no external fonts, works from any sub-folder.

## What the app does

**Editing**
- Multitrack timeline (video + audio tracks, add / rename / delete / mute / solo / lock / hide tracks).
- Clips: video, audio, images, procedural scenes, animated titles, solid colours, **adjustment layers**
  (effects apply to everything underneath).
- Tools: select, razor (C/B); trim both edges, move (multi-selection, across tracks), split (S), delete,
  **ripple delete** (Shift+Del), duplicate, copy/paste, detach audio, speed change, markers, in/out range.
- Magnetic snapping (clip edges, playhead, markers, range) with a visible snap line; timeline zoom
  (buttons, slider, `+`/`-`, Ctrl+wheel around the cursor, Fit).
- Undo / redo for every edit (including drags, slider moves, keyframe edits); slider drags coalesce into one step.
- Drag & drop from the bin to the timeline, effects/looks/transitions dropped on a clip, and OS files dropped anywhere.
- Context menus on clips and tracks.

**Animation**
- Every transform parameter (position, scale, rotation, opacity, anchor, crop), audio volume **and every
  effect parameter** can be keyframed: ◇ button per parameter, prev/next-key buttons, auto-keying once a parameter is animated.
- Keyframes tab: graph editor (drag keys in time/value, add, delete, numeric time/value) and per-segment
  **easing curves** — 14 presets (linear, ease, sine, cubic, expo, back, bounce, elastic, hold) plus a
  **draggable cubic-bézier editor**.
- Keyframe diamonds are drawn on the clips in the timeline; keys follow the content when a clip is trimmed or split.
- Direct manipulation in the viewer: drag the selected layer to move it, drag a corner to scale (keyframe-aware).

**GPU effects (WebGL2, half-float pipeline when available)**
Colour Basic (exposure/contrast/highlights/shadows/saturation/vibrance/temperature/tint/hue),
**Lift / Gamma / Gain wheels**, **RGB curves** (master + R/G/B, monotone cubic, 256-entry LUT),
Duotone, Gaussian blur (separable, down-sampled for large radii), motion blur, sharpen, **Glow**,
**Chroma key** (chroma-space key, similarity/smoothness, spill suppression, choke, feather), Vignette,
film grain, chromatic aberration, pixelate, wave warp, invert. One-click colour *Looks* (Teal & Orange, Warm Film, Noir …).
Ten blend modes. A video-scope overlay (RGB parade + histogram) helps when grading.

**Titles** — canvas-rendered, resolution-independent, with fonts/size/weight/colour/outline/shadow/glow/box
background, alignment, spacing, and in/out animations (fade, per-letter rise/drop/pop, typewriter, tracking,
blur, slide, zoom). 8 presets (lower third, cinematic, neon, subtitle …).

**Transitions** — 18 (cross fade, fade through black, 4 wipes, iris, clock wipe, blinds, pixel dissolve,
4 slides, zoom in/out, spin, blur dissolve) as in/out transitions on any visual clip; overlap two clips on one track for a real cross-dissolve.

**Audio** — decoded waveforms on clips, per-clip volume with **editable volume envelope** (double-click to add
a point, drag to shape), fade-in/out handles, track mute/solo, live level meter, limiter, sample-accurate
scheduling through Web Audio; the same graph is rendered offline for export.

**Preview** — play/pause, frame step (←/→), jump by second, previous/next edit point, J/K/L, loop, timecode field
(type a time), scrub bar with clip mini-map, markers and in/out range, half/quarter-resolution preview,
safe-area guides, automatic fall-back to a lower preview resolution on slow GPUs.

**Import / record** — video, audio and images (file picker, drag & drop); record **webcam + mic** or mic only
(MediaRecorder) straight onto the timeline.

**Export** — MP4 (H.264 + AAC, falls back to Opus/WebM when the encoder is missing) and WebM (VP9 + Opus) through **WebCodecs**
with `mp4-muxer` / `webm-muxer`; offline, frame-accurate rendering faster than real time, resolution presets, fps, quality, in/out range,
progress with live preview, cancel, in-dialog playback of the result. **Fallback: MediaRecorder** real-time capture when
WebCodecs isn't available.

**Projects** — `.pmotion` file = JSON + embedded media blobs (generated media is regenerated, not stored).
Save / Save as / Open use the File System Access API where it exists, otherwise a download link and a file input.

**Built-in generated media** (nothing external): 22 procedural scenes (landscapes, abstract, green-screen penguin,
overlays, logo reveal) drawn with deterministic canvas code, and 4 synthesized songs + 6 sound effects rendered with
`OfflineAudioContext` (no samples).

## Demos (Demos menu, or the start screen)
1. **Channel Intro** (12 s) – gradient + particles, synthwave world revealed by an iris wipe on the music drop, drawn-on penguin emblem with glow, sparks, tracking-in titles, a typewriter teaser, an adjustment-layer master grade (vignette, grain), riser / impact / whoosh / stinger SFX under a synthesized anthem. 9 tracks.
2. **Travel Montage** (30 s) – six landscapes with Ken-Burns keyframes, a different grade on each (wheels, glow, grain), five transition styles, lower-third titles, light leaks, a curves + vignette master adjustment layer, volume-envelope on the soundtrack.
3. **Green-Screen Party** (15 s) – raw green-screen footage → Chroma Key (spill, choke, feather) → two keyed penguins and orbs composited over a neon city, with step captions, confetti and a funk groove.
4. **Colour Grade Lab** (16 s) – one shot, three crops side by side: original / animated lift-gamma-gain / B&W→colour with curves.
5. **Keyframes & Easing Lab** (14 s) – six racers on the same path with six different easing curves; open the Keyframes tab to edit.

## What was tested
All tests drive the built UI headless with Puppeteer (`--no-sandbox`, SwiftShader WebGL) and are in `_tests/`:
- `t_demos` – every demo loaded through the *Demos* menu, rendered at 4–6 times each (non-blank check + screenshots reviewed by eye).
- `t_edit` (40 checks) – add scenes/titles from the bin, select, numeric edit, keyframe create/interpolate, graph editor, easing + bézier, undo/redo keys,
  effects (wheel drag, curve point), play/pause/frame step, razor, split-at-playhead, ripple delete, drag-move with snapping, trim both edges, track toggles, markers/in-out, zoom (key and Ctrl+wheel), transitions, adjustment layer, menus, shortcuts dialog.
- `t_io` (32 checks) – import mp4/webm/png/wav, video/image frames render, **save → download → new project → open via file input**, corrupt-file error, export MP4 and WebM via WebCodecs and via the **MediaRecorder fallback** (outputs inspected with `ffprobe`/`ffmpeg`: stream types, size, duration, audio present, decoded frame), export of a project containing real video, **webcam recording** with a fake device.
- `t_misc` (20) – File System Access path with a mock picker (save, re-save without picker, save-as, open), HTML5 drag & drop (bin→lane, effect→clip, OS file→timeline), context menus, project-settings/preview-scale changes, speed change.
- `t_video`, `t_orient` – seeking accuracy, playback, detach audio, image/video orientation (this found and fixed an upside-down ImageBitmap upload).
- `t_trans` – all 18 transitions rendered mid-transition and inspected.
- `t_lan` (14) – the app opened over **plain http from the machine's LAN IP** (insecure context): everything still works, with fallbacks and explicit explanations (download instead of save picker, real-time export, webcam dialog explains it needs https/localhost).
- `t_subfolder` – production build served from `/hub/apps/penguin-motion/` of a fake origin: no 404s, no external requests, "Penguin Suite" link resolves to `../../`.
- `t_audio` – AudioContext running, level meter moves during playback; exported files contain audio (`volumedetect`).
- `t_regress` (15) – regression tests for everything an independent QA sub-agent found (see *Fixed after QA* below).

In total ~135 automated checks pass (`t_edit` 40, `t_io` 32, `t_misc` 20, `t_regress` 15, `t_lan` 14, `t_subfolder` 7, `t_video` 6, plus the demo/transition renders reviewed by eye). Run them with the dev server up: `node _tests/t_edit.mjs` etc. (`APP_URL=http://host:49520/` to point elsewhere).

`npx vite build` finishes with no warnings.

## Fixed after QA
An independent QA pass (a sub-agent driving the app with awkward real mouse/keyboard input) found, and I fixed + covered with `t_regress`:
ruler scrubbing never releasing (listener leak + page error) · Delete in the keyframe graph deleting the whole clip (focus bug) ·
a project file with `fps: 0` hanging the tab (project values are now validated/clamped; truncated files give a clear message) ·
Split flattening keyframe easing (segments are now split by Bézier subdivision; bounce/elastic are baked) ·
the audio fade handle stealing left-edge trims · inspector accepting durations longer than the media or empty values ·
graph editor ignoring parameter limits · Delete on locked tracks failing silently · pasting twice stacking clips ·
slider arrow keys moving the playhead · Fit zooming absurdly on empty projects · title-textarea undo.
Earlier in development my own tests found an upside-down image upload (ImageBitmap ignores `UNPACK_FLIP_Y`) and a resolution bug
where half-res preview/exports scaled layers incorrectly (everything is now in project units).

## Known gaps
- Preview speed depends on the GPU. In this sandbox (software SwiftShader) a busy 9-layer demo plays at ~3–5 fps; the clock stays correct (frames drop) and the app lowers the preview resolution automatically. On a real GPU the same frames cost a few ms.
- No audio *effects* (EQ, compression) — only volume, fades, envelopes, mute/solo and a master limiter. No audio-only scrubbing while paused.
- Video decoding uses `<video>` seeking (frame accurate at export, but heavy 4K H.264 files will preview slowly); no proxy/cached-frame system.
- No slip/slide/roll trim, no nested compositions, no masks/shape layers, no motion paths (position keyframes interpolate per axis), no text-on-path.
- Each video clip owns its own decoder, so tens of simultaneous video clips will exhaust memory.
- MP4/H.264+AAC export needs a browser that ships those encoders (Chrome/Edge/Safari do; this sandbox's Chromium has H.264 but no AAC, so it muxes Opus into the MP4). Firefox has partial WebCodecs → MediaRecorder fallback.
- MediaRecorder fallback files have no duration/seek index in the header (browser limitation) and take real time.
- Webcam recording and the File System Access save dialog need a secure context (https or localhost). Over plain http the app says so and falls back.
- Fonts are system fonts (nothing is bundled), so title typography varies by OS.
- Project files embed full media, so they can be large; there is no autosave/recovery yet.

## Design choices
- **Look: "arctic night".** Deep navy/slate surfaces with ice-cyan as the single interactive accent and a warm beak-orange for the one
  primary call-to-action (Export) — mirrors DaVinci-style dark neutral UIs so footage stays the brightest thing on screen, while the colour pairing nods to the penguin brand.
  Clip colours encode type (blue video, green audio, orange generated, purple titles, magenta adjustment layers) so a dense timeline reads at a glance.
- **Layout: the classic edit page.** Media/effects bin left, viewer centre, inspector right, timeline across the bottom — with draggable splitters.
  Left bin tabs are organised by *what you add* (Media, Scenes, Titles, Audio, Effects, Transitions) rather than by file type, because the app ships generated content.
  The inspector tabs are *Clip / Effects / Title / Keyframes* so animation work (keyframes + curve editor) never hides the timeline.
- **Everything is a layer on one GPU pipeline.** Scenes, titles, video and adjustment layers share transforms, keyframes, effects, blend modes and transitions — one mental model, and the same renderer drives preview and export, so what you see is what you export.
- **Project units, not pixels of the output.** Positions, blur radii and so on are expressed in project pixels and scaled by the renderer, so half-resolution preview and 360p/1080p export all look the same as the full-size project.
- **Never fail silently.** Every fallback is announced: toast on import/open/save errors, the Export dialog explains *why* it chose MediaRecorder, the webcam dialog explains the https requirement, a header chip appears in insecure contexts, and *Help → About* lists capability detection.
- **Keyboard first.** Space/J/K/L, ←/→, S, C/V, N, M, I/O, Ctrl+Z/Y/S/O/E/D/C/V; `?` lists them all.
- **Demos double as documentation.** Each demo is a normal project (nothing special-cased), so users can open one and inspect exactly how a title, key or grade was built.

## Layout of the code
`src/lib/gl.js` (renderer, shaders, effects) · `compositor.js` (time → layer list, transitions, video seeking) · `audio.js` (scheduling, limiter, offline mixdown) ·
`export.js` (WebCodecs + MediaRecorder) · `store.svelte.js` (state, commands, undo) · `fileio.js` (save/load/import) · `gen/scenes.js`, `gen/music.js` (procedural media) · `demos.js` · `src/components/*` (UI).
