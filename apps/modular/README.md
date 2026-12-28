# Penguin Modular

A patch-cable modular synthesizer in the browser. Part of the Penguin Suite (Aviary UI style, Svelte 5 + Vite).

```
npm install
npm run dev     # http://<lan_ip>:49230  (dev-only kit gallery: ?gallery)
npm run build   # ../../docs/modular
```

URL parameters: `?theme=light|dark`, `?family=nocturne|whiteboard|graphite|tide|sandstone`, `?demo=<id>`, `?dialog=help`,
`?browser=0` (hide the module list).

## How it works

- **One worklet runs the whole patch.** `src/engine/core.js` (`Rack`) runs every module's DSP block by block (128 samples)
  inside a single `AudioWorkletProcessor` (`src/engine/worklet.js`). A cable makes an input read its source's output
  buffer directly; modules run in dependency order and a feedback loop reads one block late. One worklet instead of one
  node per module: free routing with feedback, no Web Audio cycle rules, sample-accurate modules, and one cheap message
  per edit. The same engine runs in Node for offline renders and tests.
- **Module definitions** (`src/engine/registry.js`, files in `src/engine/modules/`) describe the panel (whole-square grid:
  knobs, sliders, switches, choices, jacks, lights, displays) and carry the DSP class. Signal levels: audio ±1, pitch
  1 V/oct (0 V = C4), gates 0/1.
- **Runner** (`src/engine/runner.js`): the message protocol around a Rack, shared by both engines.
- **Host** (`src/engine/host.js`): AudioContext, patch/param/note messages, display frames (~30/s), WAV recording. It
  uses the AudioWorklet engine where it exists; plain http on a LAN address is not a secure context, so browsers hide
  `audioWorklet`, and the host then runs the same runner on the main thread in a ScriptProcessorNode (2048-sample
  buffer) and the status bar says "Fallback" (https gives the low-latency engine). While audio is off, `preview()`
  renders the patch silently so displays show their curves, rings and text before the first Play.
- **Patch store** (`src/lib/patch.svelte.js`): modules, cables, undo/redo (snapshots), validation of patch files.
- **UI**: `App.svelte` (bars, menus, shortcuts, files, MIDI), `components/Rack.svelte` (SvelteLib PanZoom + MiniMap world,
  drag modules / cables / pan), `ModulePanel.svelte`, `Knob`, `Slider`, `Keys`, `Display`, `Cables`, `ModuleBrowser`.
- **Geometry** (`src/lib/geometry.js`): modules sit on whole squares in rack rows; neighbours overlap by one line so
  every border is a single stroke. Jack positions for cables come from the same square unit as the CSS (`unit.svelte.js`
  measures `--toolbar-height`).

## Changes to the copied kit (`src/aviary/`)

| File | Change | Why |
|---|---|---|
| `svelte/Dropdown.svelte` | `menuSquares` prop: an action menu N whole squares wide, sharing the trigger's left edge, or its right edge when it would leave the window | File/Demos menus need rows wider than a 2-3 square trigger; the kit menu is always exactly the trigger's width |
| `svelte/PanZoom.svelte` (from SvelteLib) | `export const actions` | the app's zoom buttons, fit and minimap drive the view through `bind:this` |
| `svelte/PanZoom.svelte` (from SvelteLib) | a running zoom/fit animation stops when the wheel, a drag or a pinch moves the view | pressing zoom or Actual size and then scrolling within 0.3 s: the animation's next frame overwrote the scroll, so it was lost |
| `svelte/MiniMap.svelte` (from SvelteLib) | `onnavigate(x, y)`: press or drag on the map centres the view there | the map is also a navigator |
| `svelte/Dropdown.svelte`, `svelte/SearchableDropdown.svelte` | lucide icons imported one by one (`lucide-svelte/icons/chevron-down`) | the barrel import made every build compile all ~1700 lucide icons (5 s instead of under 1 s) |
| `themes/tide.css`, `themes/sandstone.css` | `:focus-visible` outline rings removed | the skill: focus looks the same by mouse or keyboard; these rings turned on with any key press and drew a ring unlike the hover outline |
| `themes/tide.css` (dark) | `--hover` #2b4852 → #24404a | a pressed or hovered button's fill was within 9 RGB steps of `--line`, so the seam beside it vanished (and the seam check could not see it); now 28 steps |
| `checks/` copies (in the scratchpad, not here) | rest pointer moved off (2, 999); clip screenshots with `captureBeyondViewport: false` | (2, 999) is on this app's status bar, so "rest" captures hovered the zoom button; a clip screenshot otherwise resizes the viewport for a moment, which fires resize handlers and re-lays out the page mid-capture |

Icons: `scripts/icons.mjs` writes `src/icons-mdi.json` with only the mdi icons the source names (the full set is 3 MB of
JavaScript); `npm run dev` and `npm run build` run it first.

The kit gallery is mounted only in dev at `?gallery`.

## Deviations from the skill (with reasons)

- **Panel silkscreen** uses `--panel-label-size` (0.22 squares) and tighter letter spacing, smaller than
  `--font-size-small`: a one-square cell must fit labels such as "V/OCT"; it is its own role (panel print), used for every
  panel label and nothing else.
- **Panel internals** (knobs, jacks, displays) are drawn on the square grid but are not bar controls: they have no
  borders of their own, so a module is one frame, a header bar and one body.
- **Cable colours** are fixed vivid colours (`--cable-0…5`), not theme tokens: they are content the user picks to read
  the patch, and must stay distinguishable on every family and mode.
