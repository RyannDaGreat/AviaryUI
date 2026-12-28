# Penguin Motion

Timeline video editor and compositor (After Effects / Resolve spirit) for the Penguin Suite. Vite + Svelte 5, static,
built into `../../docs/motion`. Dev server: `npx vite --host 0.0.0.0 --port 49030 --strictPort` (only port 49030).

## Architecture

```
src/
  App.svelte                 shell: app bar, menus, pages (Cut, Grade), split layout, shortcut bar, command palette; sends every key to the command list
  app.css                    app tokens (clip colours, keyframe, playhead) and pane surfaces
  aviary/                    the copied Aviary kit (see "Kit changes") + HorizontalViewport from SvelteLib
  lib/
    store.svelte.js          app state ($state `app`), commit/preview/undo/redo, selection
    player.svelte.js         transport: play, pause, seek, step; the audio engine is the clock
    actions.js               editing commands (split, delete, ripple, copy/paste, add from drop, add track, add marker…)
    commands.svelte.js       the command list: every shortcut, palette row and bar hint, declared once (see "Commands")
    theme.svelte.js          colour family and mode ($state `theme`), saved per viewer
    model/anim.js            animated values, keyframes, easing (pure)
    model/project.js         project document schema, factories, queries (pure)
    model/edit.js            pure timeline edit operations (split, trim, move, ripple, snap)
    model/geometry.js        layer transform geometry (fit, anchor, scale, rotation), shared by compositor and gizmo
    engine/renderer.js       WebGL2 compositor (Compositor class)
    engine/effects.js        effect registry: params metadata + GLSL
    engine/transitions.js    transition registry: metadata + GLSL
    engine/generators.js     procedural GLSL scenes (generated video)
    engine/titles.js         animated title presets (Canvas 2D)
    engine/music.js          synthesized music (OfflineAudioContext)
    engine/media.js          runtime media pool: blobs, video elements, decoded audio, peaks, thumbnails
    engine/audio.js          playback audio engine + offline mixdown
    engine/export.js         WebCodecs export via mediabunny (MP4/WebM), MediaRecorder fallback
    io/files.js              File System Access API with download/input fallback
    io/projectFile.js        .pmotion save/load (zip: project.json + media/)
    io/commands.js           file commands for menus and shortcuts
    demos/                   demo projects built only from generated media
    components/              MediaBin (+ binThumbs.js), Viewer (+ viewerState), Inspector (+ inspector/), ColorPage,
                             Scopes (+ scopes/), GraphEditor, dialogs, timeline/
    dev/                     dev-only test benches (?lab=Gpu|Visuals|Music|Inspector|Scopes|Timeline), not in the build
```

## Document model

See the header comment of `model/project.js` (the single source of truth). Key points:
- Everything is plain JSON. Runtime objects live in `engine/media.js` keyed by media id.
- Times are seconds. Clip: `start` (timeline), `duration` (timeline), `in` (source seconds at the clip start), `speed`.
- Tracks are in display order: video tracks top-first, then audio. The top video track composites last (on top).
- A video file with sound becomes a video clip plus a linked audio clip (`linkId` equal) on an audio track.
- Animated value = number | number[] | `{keys: [{t, v, ease}]}` with `t` relative to the clip start (`model/anim.js`).
- Effects: `clip.effects = [{id, type, enabled, params}]`, types from `engine/effects.js` (`EFFECTS`).
- Transition: `clip.transition = {type, duration, ease}` at the clip head, from the clip ending exactly at its start on the same track.
- Clip kinds: `media` (video/audio/image/generator/music media), `title` (`clip.title`), `solid` (`clip.solid = {color}`),
  `adjustment` (its effects apply to the composite of all tracks below it).

## Engine interfaces

`engine/renderer.js`:
```js
const compositor = new Compositor(canvas);           // WebGL2
compositor.setSize(width, height);                  // output pixels (preview may be smaller than the project)
compositor.render(project, t, {frameFor});          // draws timeline second t; frameFor(clip, media, sourceTime) -> TexImageSource|null
compositor.readScope(width, height) -> Uint8Array   // small RGBA readback of the last frame, for scopes
compositor.dispose();
```
`engine/generators.js`: `GENERATORS = [{id, name, category, icon, params: [paramSpec], glsl}]`. `glsl` defines
`vec4 generate(vec2 uv, vec2 px)` (uv 0..1 with y up, px in output pixels) and may read `uniform float uTime;` (source
seconds), `uniform vec2 uResolution;`, `uniform float uSeed;` and one uniform per param named `u_<key>` (float for
number/bool, vec3 for color). Output is premultiplied RGBA. A generator media's params: `media.source.params`.

`engine/titles.js`: `TITLE_PRESETS = [{id, name, icon}]`, `TITLE_FONTS = [{value, label}]`, `defaultTitle(preset)`,
`drawTitle(ctx2d, title, t, duration, width, height)` draws on a cleared transparent canvas of the output size.

`engine/music.js`: `RECIPES = [{id, name}]`, `renderMusic({recipe, seed, bpm, duration}, sampleRate) -> Promise<AudioBuffer>`.

`engine/media.js` (`pool`): `addFile(file) -> media`, `setBlob(key, blob)`, `blob(key)`, `ensure(project)` (loads what each
media needs; music renders), `frameFor(clip, media, sourceTime)`, `syncPlayback(project, t, playing)` (keeps video
elements playing in step), `prepareFrame(project, t)` (resolves when every video frame at t is exact: export),
`audioBuffer(mediaId)`, `peaks(mediaId)`, `thumbnail(mediaId, sourceTime)`, `version` ($state counter, bumps when async
loads finish, so UI re-reads).

`engine/audio.js` (`audio`): `play(project, t)`, `stop()`, `now()` (timeline seconds; the master clock), `level()`
(stereo peak 0..1 for meters), `refresh(project)`. `renderMix(project, t0, t1, sampleRate) -> Promise<AudioBuffer>`.

## Commands

`actions.js`: `splitAtPlayhead, deleteSelection, rippleDeleteSelection, copySelection, cutSelection, paste,
duplicateSelection, selectAll, nudgeSelection(frames), jumpToEdit(direction), addFromPayload(payload, trackId, t),
zoomTimeline(factor; 0 = fit)`.
`io/commands.js`: `newProjectCommand, openProjectCommand, saveProjectCommand(saveAs), importMediaCommand, importFiles(files)`.

Drag and drop: the media bin sets `dataTransfer` type `application/x-pmotion` to JSON, one of
`{kind: "media", mediaId}`, `{kind: "generator", generator}`, `{kind: "title", preset}`, `{kind: "solid"}`,
`{kind: "adjustment"}`, `{kind: "music", recipe}`, `{kind: "effect", type}`, `{kind: "transition", type}`. The timeline turns the first six into clips
(`addFromPayload`) and applies effects and transitions to the clip under the pointer. OS files dropped anywhere import.

### Command list, palette and shortcut bar

`lib/commands.svelte.js` holds the one list that feeds the keyboard, the Ctrl/Cmd+K command palette (`CommandPalette.svelte`), the
bottom shortcut bar (`ShortcutBar.svelte`), the shortcut text in the menus, and the shortcuts dialog. There is no other key
table: `App.svelte` sends each keydown to `commands.keydown(event, context)` (keys inside an open dialog stay in it).
A command is `{id, label, group, keys, aliases, icon, enabled, when, state, hint, run}` (kit `commands.js`); `context` reads the
live app (page, timeline view, tool, selection, playing, undo/redo, dirty, theme). `hint` decides what the bar shows in
each context (a text, `false`, or a function of the context); `native: true` names a mouse gesture in the bar (never run).
Components that own state a command needs register their own with `registerGroup(group, specs)` from `onMount`
(Viewer, MediaBin, Inspector, ColorPage, Scopes, GraphEditor); they leave the palette when the component unmounts.
Palette: 140 rows with nothing open; every File/Edit/Playback/Timeline/View/Help/Demo/Theme command, the library
(add every scene, music, title; apply every effect and transition), viewer zoom/quality/guides, the grade page and scopes, the
inspector (reset transform, remove transition, selected effect) and the graph (ease presets, delete keys, fit).
**Ctrl/Cmd+K is the palette** (and Ctrl/Cmd+Shift+P). Ctrl+K used to be a second "Split" key; S is Split.

## URL options

`?demo=<id>` · `?empty` · `?page=color` · `?view=graph` · `?bin=<tab>` · `?t=<seconds>` · `?select=<clip index>` ·
`?dialog=export|record|shortcuts|demos` · `?theme=light|dark` · `?family=<family>`. In dev the store is `window.__motion`.

## UI conventions

- Toggle buttons that are on (Loop, Snapping, Safe areas) use class `.on` (accent icon, no fill; app.css),
  never `.active`, which the theme reserves for the open tab's accent underline.

## Kit changes

- `themes/themes-base.css`: `--menu-row-height` is half a square (`calc(var(--toolbar-height) / 2)`); the kit had 18px.
- `svelte/ActionMenu.svelte` (new): app menus (File, Edit, Demos) with commands, menu wider than the trigger, flips to the
  right edge instead of shifting. Separators are one whole row with a line through it.
- `svelte/HorizontalViewport.svelte`: copied from SvelteLib for the timeline.
- `bar/squares.js`: an element not rendered yet (inside a closed dialog) is snapped when it first shows, not measured as 0 px.
- `svelte/Modal.svelte`: Escape with a menu open inside the dialog closes only the menu (before, the dialog closed too).
- `javascript/commands.js`, `palette-search.js`, `svelte/CommandPalette.svelte`, `ShortcutBar.svelte`, `KeyCombo.svelte`, and the
  palette/key tokens in `base.css`: copied from the kit. Changes: (1) `createRegistry({activates})` takes, per key, the
  selector of elements that keep a plain Space or Enter for themselves; Motion passes only inputs for Space, because Space is
  the transport even while a toolbar button has the focus (the kit leaves Space alone on every button). (2) `paletteSearch`
  puts rows that contain every typed word before scattered fuzzy hits, so a disabled "Delete" is not buried under "Add title:
  Letter rise". (3) `ShortcutBar` takes `first`, ids of hints that go before the rest (Commands). (4) `CommandPalette` starts its highlight on the top row even when that row is disabled (Enter then does nothing), so Enter never runs a different command than the one typed. (5) A blank palette lists recent commands, then the rest in registration order (importance), not alphabetically.
- Svelte pinned to 5.61.0: 5.62.0+ deprecates `class:` and `use:` (the kit uses both), which floods the build with warnings.
