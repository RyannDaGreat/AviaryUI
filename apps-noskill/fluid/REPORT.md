# Penguin Fluid — report

A real-time GPU fluid painter: Vite + Svelte 5, one static bundle (`dist/`, `base: './'`), no CDN, no web fonts, no network calls at runtime.

## What the app does

**Simulation (WebGL2, all on the GPU, half-float textures)**

- Incompressible Navier–Stokes on a staggered-free (collocated) grid: semi-Lagrangian advection with RK2 back-trace, **Jacobi pressure projection** (warm-started, 4–60 iterations), **vorticity confinement**, optional **viscosity** (Jacobi diffusion), **buoyancy / gravity** in any direction, **temperature** with cooling, a bottom heater / top cooler, and a phase-field "wax" mode.
- Dye layers are advected at a higher resolution than the velocity (default 256² sim / 1536² dye, up to 512 / 2048), with **MacCormack (BFECC-style) advection** clamped to local min/max for crisp, non-diffusive dye.
- **Solid obstacles**: walls are drawn into two masks (physics grid and dye grid). Velocity is reflected at walls, pressure uses Neumann conditions there, and dye cannot enter them. Edges can be **closed** or **open** (outflow with p = 0).
- **Physically-motivated colour mixing**: ink is stored as *absorbance* (−ln of transmittance) per RGB channel, so pigments combine subtractively, e.g. cyan + yellow → green, and everything is Beer–Lambert-lit at render time. "Mix dye" blends towards its colour in absorbance space. "Glow" is emissive and adds like light. Heat renders through a black-body style ramp.
- **Render**: relief-lit glossy ink with specular, marched self-shadowed smoke that picks up warm light from nearby flames, wax shading for the lava lamp, bevelled walls, HDR **bloom** (6-level pyramid with soft knee), ACES tone-mapping, vignette and dithering.

**Tools** (keys I D S F G T W E or 1–8): Ink, Mix dye, Smoke, Fire, Glow, Stir (force), Walls (obstacles), Eraser (dye / walls / both). Size, strength, hardness, colour + swatches + rainbow cycle, **pen-pressure** (size and/or strength), **multi-touch** (every pointer is an independent brush), mouse wheel for size. **Emitter mode (X)**: drop a permanent source of the current brush, right-click to remove it.

**Panels**: Brush · Fluid (viscosity, dissipation, vorticity, gravity + direction, buoyancy, thermal sources, open edges, sharp advection, pressure iterations, speed) · Look (background, exposure, bloom, light direction, gloss, relief, shadows, ink/smoke/fire/glow materials, wax style) · Quality (Low / Medium / High / Ultra presets, independent sim and dye resolution sliders, render scale, stats) · Presets (built-in "materials", browser-stored user presets, export/import preset files).

**Files**
- Scenes (`.pfluid`): parameters, emitters and the actual fluid fields (ink, glow/heat, walls, velocity) in a small binary container, gzip-compressed through `CompressionStream` when the browser has it. Loading validates magic, version, dimensions and sizes and shows an error toast for bad files.
- Presets (`.pfpreset.json`) and browser presets (localStorage).
- Snapshot **PNG** and **WebM** recording (`canvas.captureStream` + `MediaRecorder`, VP9 → VP8 → default).
- **Image import**: file menu, start screen, or drag & drop → dialog (Pigment / Light / Smoke, fit, intensity, replace).
- Saving uses the **File System Access API** where it exists (secure contexts); otherwise a download link; opening falls back to a hidden file input.

**Undo / redo** (Ctrl+Z, Ctrl+Shift+Z / Ctrl+Y, toolbar buttons): strokes, clears, image imports, emitter placement/removal (GPU snapshots of the fields, memory-capped) and every settings change (slider release, toggles, presets, quality).

**Other shortcuts**: Space pause, `.` step, C / Shift+C clear, P PNG, Shift+R record, H hide UI, Tab toggle panel, Shift+F fullscreen, M demo gallery, ? help, Ctrl+S / Ctrl+O scene save/open.

**"Penguin Suite"** link (top bar, start screen, error screen) → `../../`.

## Demos (8, opened from the start screen or Demos menu)

1. **Lava Lamp** – phase-field wax (smoke channel) + temperature; a heater at the bottom, a cooler at the top, Boussinesq buoyancy on hot wax. Round glossy blobs rise, cool, sink. The lamp is a procedural wall mask; a hot bump is injected every few seconds so the pool keeps releasing blobs.
2. **Ink in Water** – subtractive pigment on a light tank; random drops with a downward impulse sink and bloom into feathered plumes (gravity-weighted ink).
3. **Galaxy Swirl** – log-spiral glowing dust, a flat rotation curve that the velocity relaxes toward, a rotating density wave that keeps re-seeding the arms, plus an orbiting rainbow comet. Painting disturbs it and it settles back.
4. **Campfire** – log walls, three flickering noisy fire emitters, cooling flames turning into lit smoke, rising sparks, gusts of wind, open top.
5. **Logo → Smoke** – an original penguin crest + wordmark is rasterised and imported as smoke density; a gust sweeps across, shedding turbulent curls; loops.
6. **Primary Mix** – cyan / magenta / yellow drops stirred by two scripted paddles: subtractive mixing on paper.
7. **Vortex Dance** – pulsed jets + neon glow dye form colliding vortex dipoles; additive colour mixing.
8. **Wind Tunnel** – open boundaries, inflow strip, rainbow streamlines, four obstacles shedding vortices.
(+ **Blank Canvas** for free painting.)

## What I tested (headless Chrome / puppeteer, SwiftShader WebGL2, `--no-sandbox`)

All scripts live in `tests/`; screenshots in `shots/`.

- `tests/ui.mjs` — **76 checks, all pass**, run both against the dev server and against the **built** app served from a sub-folder (`/suite/penguin-fluid/`): start screen and cards; the Suite link `href="../../"`; every one of the 8 demos opened from the Demos menu (fields non-empty, walls present where expected); each of the 8 tools paints (checked by reading the fluid fields back); eraser removes; Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y / undo button for strokes, settings and emitters and image import; sliders exist for viscosity, vorticity, gravity, dissipation, resolution; quality presets rebuild the grid; tool shortcuts, Space, `]`, `?`, Esc, H, X; emitter placement; **multi-touch** (two simultaneous touches) and **pen** pointer events; **save scene → file on disk → wipe → open scene** restores the fluid; a corrupt file is rejected with a message; user presets (save / persist / load), preset file export and import; image import (file chooser) plus undo; snapshot PNG (valid PNG header) and **WebM recording** (valid EBML header, downloaded); pause / step buttons; zero console errors.
- `tests/extra.mjs` — **19 checks, all pass**: page opened from the machine's **LAN IP over plain http** (`isSecureContext === false`: no save picker, notice toast + "http" badge, File menu explains the fallback, scene save still produces a download); a stubbed **File System Access** picker is used when present, and a cancelled picker is reported; right-click removes an emitter; **drag-and-drop** an image; window **resize** keeps the content; phone viewport; with WebGL disabled the app shows an explanatory error screen rather than a blank page.
- `tests/stability.mjs` — every demo runs 1 500 steps (25 simulated seconds) with bounded velocity and finite fields. (This found a real blow-up in open-edge scenes with vorticity confinement; fixed by fading confinement near open edges and capping speed.)
- `tests/scenes.mjs`, `seq.mjs`, `look.mjs`, `dbg.mjs` — screenshot drivers I used to look at every scene (including at 160–192 grid resolution) and tune them. Looking at them caught and fixed: an uninitialised temperature channel flooding the galaxy with fire colour, inverted lamp mask, saturating fire accumulation, banded smoke shadows, unstable logo wind, over-bright galaxy, mobile overflow and a start screen that didn't fit.
- `npx vite build` finishes with **no warnings**.

## Known gaps / honest limits

- I could only run **software WebGL (SwiftShader)** here, so real-GPU frame rate is **not measured**. SwiftShader runs the default quality at a few fps; the app detects software rendering and starts at "Low", and on any device that runs below ~28 fps for several seconds it offers a "Lower quality" button. The passes and resolutions are chosen for 60 fps on a mid-range GPU at 256² / 1536², but treat that as a design target until measured.
- Screenshots in `shots/` were mostly taken at low/medium resolution (software rendering), so they look softer than the real thing; the lava lamp and smoke in particular get smoother with a finer grid.
- Recording is WebM only (no MP4); a recording is made from the canvas without the UI. Recording was tested for a few seconds only.
- Undo is snapshot based (capped around 260 MB / 40 steps), and it restores field state at the time of the edit rather than replaying simulation. Stroke undo does not rewind the fluid's time evolution.
- Pen tilt isn't used; only pressure. Brush colour picker is the browser's native colour input.
- Scene files store dye at ≤768 px and velocity at ≤256 px (8-bit sqrt-encoded), so a reloaded scene is a close, not bit-exact, copy.
- Menus are mouse/Tab friendly but don't have arrow-key navigation; ARIA roles are present but it hasn't been checked with a screen reader.
- Scripted demos use `Math.random`, so they are never identical twice (deliberate).

## Design choices (look and layout)

- **The fluid is the interface.** The canvas is full-bleed; every control floats on frosted-glass panels that you can hide (`H`). Dark navy glass with a cyan accent and a warm amber accent (the penguin's beak) keeps UI colours out of the way of the dye colours.
- **Layout**: tools in a slim left rail (icons + labels + key hints), settings in a tabbed right panel that collapses (`Tab`), playback / record in a bottom dock, menus (Demos, File, Edit, View) and the "Penguin Suite" link in the top bar. On phones the panel becomes a bottom sheet, the tool rail a horizontal strip, and the panel starts closed.
- **Start screen = demo gallery** over the live galaxy sim, so the first thing you see already moves; cards have gradient thumbnails drawn with CSS so they cost nothing.
- **Subtractive pigment + emissive light** as two separate layers, because they behave differently: ink looks right on paper/water, glow looks right in the dark. A single "ink look" slider blends the transparent-pigment look into an opaque, lit paint look so any brush is visible on any background.
- **Smoke shading uses a jittered 6-tap shadow march and nearby-flame lighting**; bloom is thresholded with a soft knee so only genuinely bright light blooms.
- **Wax mode** keeps the blob mask (phase field) separate from heat, which colours it; a little curvature smoothing makes blobs round.
- **Safety nets over silence**: WebGL / float-texture failure → full error screen with tips; context loss → toast + reload on restore; every save/open/record/import path reports success, cancel or failure in a toast; insecure origin → one-time notice, badge, and text in the File menu and Help.
- System fonts only (`ui-rounded`, Segoe UI, system-ui…); icons and the penguin logo are original inline SVG; no trademarked names or marks anywhere.
