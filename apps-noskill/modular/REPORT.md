# Penguin Modular — report

A patch-cable modular synthesizer that runs entirely in the browser: Svelte 5 + Vite, static output in `dist/`,
`base: './'`, no CDN, no web fonts, no network at runtime. It works from any sub-folder
(tested under `/apps/penguin/`).

## What it does

**Rack.** Modules are added from the *Add module* menu (grouped by category), from a search palette (`/`, `Ctrl+K`
or double-click the rack), by copy/paste/duplicate, or by loading a patch. They are dragged by their header
(snapped to a 10 px grid), removed with `×` or `Del`, multi-selected with shift-drag, and the whole rack
pans and zooms (wheel, Shift+wheel, drag, +/-/0/Home, minimap, Fit button). *Tidy layout* packs a patch into
signal-flow columns.

**Cables.** Drag from a jack to a jack. Cables hang with a gentle sag that springs when you move a module, come in
eight colours (click a cable to recolour or delete it), and glow with the signal passing through them.
Dragging off an occupied input picks the cable up so you can re-patch it. Several cables into one input are summed.
Outputs are drawn as coloured jacks that light up with their level.

**Controls.** Knobs and faders: drag, **Shift-drag for 10× finer control**, **double-click resets** to the default,
mouse-wheel nudge, arrow keys, and an always-visible **value readout** (click it and type `2k`, `120ms`, `-6`…).
Waveform and mode pickers are icon/segment/stepper controls.

**Modules (27).** VCO (sine/tri/saw/square, PWM, FM, hard sync, sub), Wavetable oscillator (8 banks × 16 morphing frames,
live waveform display), Noise (white/pink/brown), LFO (7 shapes, quadrature out), ADSR (exponential, live curve display),
VCF (LP12/LP24/BP/HP/Notch, resonance, drive, CV + key tracking), VCA, Mixer (4 faders), Attenuverter (2 ch + offset),
Sample & Hold / Track & Hold, Quantizer (13 scales + clickable custom scale), Clock (swing, 5 outputs),
Clock Divider, 16-step Sequencer (pitch/gate/accent/slide, direction modes, draw-by-dragging, rand/clear/rotate),
Euclidean rhythm (circular display), Random/generative source (stepped, smooth, probability gate, Turing-style looping
register), Delay (ping-pong, tape wobble), Reverb (FDN, freeze at 100 %), Chorus (chorus/ensemble/flanger),
Distortion (soft/hard/fold/crush, oversampled), Oscilloscope (2 ch, triggered), Spectrum analyser, Keyboard/MIDI input
(computer keys, on-screen piano, bend + mod wheels, Web MIDI), Audio Output (meters). Extras beyond the brief:
Drum Voice (kick, snare, hats, clap, tom, rim), Pluck (Karplus-Strong) and sticky Notes.

**Audio engine.** All DSP is plain JS in `src/dsp/` and runs in **one AudioWorklet** (`penguin-engine`): modules are
evaluated per 128-sample block in topological order at audio rate; cycles in a patch read the previous block.
The engine also does NaN/overflow protection per module output and a soft limiter on the master.
Keyboard notes, parameter changes and patch edits are posted to the worklet; levels, scope/spectrum data and
recordings come back by message.

**Recording.** `REC` (or `Alt+R`) captures the master output inside the engine, then offers preview + *Save WAV*
(16-bit stereo, dithered).

**Save / load.** `Ctrl+S` / `Ctrl+Shift+S` / `Ctrl+O`, drag-and-drop of a patch file, and an automatic local-storage
session ("Resume last session" on the start screen). Uses the **File System Access API where it exists**
(re-saves to the same handle); otherwise a **download link** for saving and a hidden **file input** for opening.
Invalid files give an error toast. Loading a patch/demo is itself undoable.

**Undo / redo** for every edit (add/remove/move modules, cables, colours, every parameter incl. sequencer bars,
loading demos/files), 300 levels, `Ctrl+Z` / `Ctrl+Shift+Z` (`Ctrl+Y`).

**Shortcuts** (F1 shows them all): Space start/pause audio, Alt+R record, Alt+N new, Alt+T tidy, Alt+P panic,
`/` add module, Ctrl+C/V/D/A, Del, Home/+/−/0, A-K row plays notes, Z/X octave.

**Insecure origins (plain http on a LAN IP).** `AudioWorklet`, Web MIDI and the file pickers are hidden by browsers
on non-secure origins. Penguin Modular detects this and:
* runs the *same* engine on the main thread in a `ScriptProcessorNode` ("compatibility mode"), with a visible
  banner explaining why and what to do (use https or localhost), and a *Audio on (compat)* badge;
* saves with a download link;
* shows a clear message when you press MIDI ("needs https or http://localhost");
* shows the same notice on the start screen.
If the worklet fails on a secure origin the fallback is used with the real error text; if there is no Web Audio at all
an error banner + toast appear (patches still load and can be edited).

**Penguin Suite** link (`../../`) is in the top bar and on the start screen.

## Demos (start screen or *Demos* menu; each starts audio on click)

1. **Glacial Drift** – ambient drone: four detuned oscillators through a slowly swept 24 dB filter, three LFOs, chorus
   ensemble, huge reverb; a random source plays "stars" (quantised D minor pentatonic) into a ping-pong delay.
2. **Warehouse 130** – techno: kick + Euclidean claps/hats, a 16-step rolling bassline with accent and slide, a chord stab
   with dotted-eighth delay, and a **side-chain duck** (kick trigger → ADSR → VCA) pumping bass and stab; scope + spectrum.
3. **Berlin Night Drive** – sequencer-school arpeggio: 16-step arp + 4-step chord-root sequence summed into a
   quantizer (A minor), PWM/filter drift, dotted-eighth echo, string-wavetable pad, chorus, reverb.
4. **Glass Garden** – generative bells in C Lydian: FM bell (carrier + decaying modulator), Karplus pluck and a
   looping shift-register melody on the Glass wavetable, plus a quiet sine drone.
5. **Rhythm Lab** – percussion: eight Euclidean generators (12-step tom and 14-step kalimba drift against the
   16-step bar), seven drum voices, a noise shaker, swing, delay + short reverb.
6. **Play Me** – a playable voice (keyboard/MIDI, mod wheel = vibrato + filter) over a self-playing kalimba pattern.

Each demo contains a sticky note explaining what to try. Levels were tuned from offline renders
(RMS ≈ −14…−16 dBFS, peaks below −0.2 dBFS, no clipping).

## What was tested

Everything below was run for real (headless Chrome via Puppeteer, `--no-sandbox`, one browser at a time, always closed).

* **`test/e2e.mjs` – 97 checks, all passing**, against the *built* app served from `/apps/penguin/`:
  start screen, Penguin Suite link, every demo (loads, AudioWorklet running, produces audible level, every cable drawn, no
  overlapping panels, no console errors); knob drag, Shift-drag (≈10× finer), readout, double-click reset, typed values
  (`2k`), wheel nudging; fader drag/reset; waveform buttons; palette, Add menu and Demos menu with the real mouse;
  module drag, ×, duplicate, delete, marquee select, tidy; cable create / select / recolour / delete / pick-up / re-patch;
  undo & redo (parameters, moves, cables, module removal, sequencer drawing, demo load); pan, zoom; F1/Esc; Space
  pause/resume; computer-keyboard and on-screen-key note input (gate/pitch reach the engine); MIDI status messages;
  **recording → valid stereo 16-bit WAV with audio** (download); **save and open** via download link + file chooser
  (round-trip is exact: ids, types, params, cables, name), file-input error toast for a non-patch file, File System
  Access API path with a stubbed picker (save, re-save to same handle, save-as, open), autosave + resume;
  **plain-http LAN address** (`http://<lan-ip>:49540/apps/penguin/`): insecure context confirmed, fallback engine
  active, banner shown, sound produced, save/record/MIDI messages work; failure modes (worklet blocked → fallback with
  reason; no Web Audio → banner + toast).
* **DSP unit tests** (`test/core-test.mjs`, `test/fx-test.mjs`, `test/extra-test.mjs`): pitch accuracy, delay/echo
  timing, reverb RT60 and freeze stability, drum spectra/decay, wavetable aliasing, Karplus pitch, scope/spectrum data,
  CPU cost (each module < ~1.5 % of real time).
* **Fuzz** (`test/fuzz.mjs`): 60 random patches with random cables (including feedback loops) and live parameter changes —
  no exceptions, no NaN, output bounded.
* **Offline demo renders** (`test/demos-offline.mjs`, `test/mixcheck.mjs`): loudness, spectrum balance, 15–25× real time per core.
* **Screenshots** (in `/tmp/shots` while testing) of the start screen, every demo, a gallery of all 27 module panels,
  close-ups, menus, dialogs, drag states and the insecure-context banner were looked at; fixes made as a result
  (cables swallowing jack clicks, `overflow: hidden` letting the browser scroll the rack, menus closing on pointer-down,
  overlapping panels, tofu glyph on the Add button, jack/cable glow cost, rhythm-lab layout, demo loudness).
* `npx vite build` finishes with **no warnings** (the `class:` directive deprecations, a11y notes and
  `@const` deprecations were all fixed rather than silenced).

## Known gaps

* **Nobody has listened to it.** Sound quality was verified by numbers (levels, spectra, pitch accuracy, decay times,
  aliasing, stability) rather than by ear; drum voicing and demo musicality in particular are unverified subjectively.
* Tested only in headless Chromium. Firefox/Safari are untested (Safari lacks File System Access and Web MIDI — the fallbacks
  should cover that, but they were not exercised there). Touch input is untested.
* Web MIDI was tested only for its "denied/unavailable" messages, not with a real device. The File System Access API was
  tested with a stub picker (a headless browser cannot open the native dialog).
* No polyphony (the keyboard is mono, last-note priority); modules are mono except the FX L/R outputs.
* Feedback loops built from cables get one block (2.7 ms) of latency; there is no stereo cable concept.
* The compatibility engine uses the deprecated `ScriptProcessorNode` (≈46 ms latency, can glitch when the page is busy).
* Headless software rendering shows the techno demo using a lot of main-thread paint time; on a GPU browser this should be far
  lighter, but it was not measured on real hardware. Jack/cable glow is quantised to reduce repaints.
* *Tidy layout* is a simple column packer — it will not untangle cables, and very large patches show as small thumbnails until zoomed.
* The wavetable oscillator switches mip level with a hard switch (no crossfade) and the drum/pluck voices are fixed designs without CV inputs for tune/decay.
* Undo history lives in memory only (not saved in patch files).

## Design choices

* **Look: "arctic night".** A deep navy rack with faint dot grid and aurora glows (a nod to the penguin), panels in slightly
  lighter slate with a category-coloured header and accent (orange sources, green modulation, violet filters, blue utilities,
  yellow sequencing, pink effects, cyan scopes). One accent per module colours its knob arcs, faders, toggles and *output
  jacks*, so signal flow reads at a glance: inputs are neutral steel, outputs are coloured and glow with level.
  Cables are saturated and thick with a highlight and a soft shadow so they stay legible over dark panels.
* **Layout.** Controls sit in compact rows (label above, readout below the knob, CV jack directly under the knob it
  modulates), jacks at the bottom of each panel like hardware. Wide modules (sequencer, scopes) show their data
  big. Everything lives on one big pan/zoom canvas rather than fixed rack rows, because free placement makes cable
  routing and demo layout much easier to read; the minimap and Fit button keep large racks navigable.
* **One engine, two hosts.** All DSP lives in a framework-free `Engine` class so the same code runs in an AudioWorklet,
  on the main thread (fallback) and in Node (tests/fuzz) — which is also what made the offline level-tuning possible.
* **Sample-accurate sequencing.** Clock, sequencers and gates run inside the engine at audio rate (not timers on the UI thread),
  so tempo is steady even when the UI is busy.
* **Honest failure.** Every capability that depends on a secure context or an API that may be missing has a visible message and
  a working fallback; user cancellation of file dialogs is the only silent path.
* **Demos as real patches.** Demos are built from the same module/cable data a saved file contains, packed by measuring the
  rendered panels, so users can pull them apart; each has a note and a tip toast.
* Sub-agents were used for two self-contained DSP chunks (effects; wavetables/drums/pluck/scope/spectrum); everything else
  (engine, core modules, UI, demos, tests) was written and reviewed in the main session.

## Running it

```
npm install
npx vite build                      # -> dist/
node test/serve.mjs                 # serves dist/ at http://localhost:49540/apps/penguin/
node test/e2e.mjs                   # full browser test (SECTIONS=2,5 to run some)
npx vite --host 0.0.0.0 --port 49540 --strictPort   # dev server
```
