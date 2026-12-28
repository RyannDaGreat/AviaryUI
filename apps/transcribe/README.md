# Penguin Transcribe

Offline speech to text in the browser. Whisper base (multilingual, word timestamps) runs in a Web Worker through
transformers.js and ONNX Runtime Web: WebGPU when the GPU has fp16 shaders, otherwise threaded WASM. The model ships
with the site (`public/models/whisper-base`, from `onnx-community/whisper-base_timestamped`); nothing is fetched from a
model hub and no audio leaves the computer.

- `npm run dev` (port 49240) · `npm run build` (to `../../docs/transcribe`) · `npm test` (node:test, pure modules)
- `npm run model-sizes` writes `src/lib/model-sizes.json` (byte size of each bundled model file; dev and build run it). The load bar needs it: a server that streams without a Content-Length (the hub's static server) gives the browser no total, and transformers.js then reports every file as 100% loaded from its first byte.
- `npm run icons` regenerates `src/icons.json`, the mdi icons the source uses (dev and build run it first).

## Files

| Path | What |
|---|---|
| `src/App.svelte` | The window: app bar, recognition bar, media pane (video, waveform, transport), transcript pane (find bar, transcript, insights), status bar, shortcuts dialog, keyboard shortcuts, drag and drop, URL parameters |
| `src/lib/app.svelte.js` | Shared state and commands: open media/demo/session, transcribe (chunked, streamed), live recording loop, undo history, find/replace, playback |
| `src/lib/transcriber.svelte.js` | Page side of the worker: load progress, one job at a time |
| `src/worker/whisper.worker.js` | Loads the model, detects the language (one decoder step over all language tokens), transcribes chunks with word timestamps and streamed partial text |
| `src/lib/transcript.js` | Pure transcript model: paragraphs, retiming edited text (LCS), find/replace, subtitle cues, SRT/VTT/TXT/JSON |
| `src/lib/audio.js` | Decode to 16 kHz mono, peak pyramid for the waveform, silence-aware chunking, WAV encoding |
| `src/lib/recorder.svelte.js` | Microphone capture (AudioWorklet) as growing 16 kHz samples |
| `src/lib/session.js` / `files.js` | `.ptsession` zip (media + transcript); save/open with the File System Access API or download/input fallback |
| `src/components/` | `Waveform` (HorizontalViewport, canvas peaks, ruler, word lane), `TranscriptView` (reading view + editing), `FindBar`, `StartScreen`, `InsightsPanel` |
| `public/demos/` | Five public-domain recordings with ready transcripts (`<id>.transcript.json`) and `demos.json` (credits, licences, sources) |
| `public/coi-serviceworker.js` | Adds cross-origin isolation headers on GitHub Pages, so WASM can use threads |

URL parameters: `?theme=light|dark`, `family=nocturne|whiteboard|graphite|tide|sandstone`, `demo=<id>`, `find=1|replace`,
`dialog=shortcuts`.

## Demo transcripts

Prepared offline with whisper-large-v3-turbo (q8) through the app's own chunking and paragraph rules, then proofread
against the source texts with the app's `retimeWords` (word timings kept). Transcribe re-runs Whisper base in the
browser. Scripts: `agents/.scratchpad/transcribe/node/demo_transcripts.mjs` and `proofread.mjs`.

## Changes to the kit copy (`src/aviary/`)

- `svelte/Dropdown.svelte`, `svelte/SearchableDropdown.svelte`: lucide icons imported one by one
  (`lucide-svelte/icons/chevron-down`), because the whole-library import slows the build several times over.
- `sveltelib/HorizontalViewport.svelte`: copied from SvelteLib and restyled; see its header for the changes
  (exported `zoomAt`/`fit`/`scrollTo`, `refit="fitted"`, `wheelZoom`, a navigator snippet, an extent bound).
- Svelte is pinned to 5.61.0: the kit's `class:` and `use:` directives warn as deprecated from 5.62.
- `themes/sandstone.css`: the toolbar draws its top line as well as its bottom line. Stacked bars overlap by one line,
  so with a bottom-only line the next bar covered it, and two bars with borderless content (find and replace) showed no
  line between them.
- `themes/tide.css`: anchored menus (`.theme-dialog.theme-menu`) have square corners. Tide rounds every dialog, and a
  rounded menu notched the straight line it shares with its trigger at both ends.
- `svelte/SplitPane.svelte` + `base.css`: the split handle's z-index is a token (`--sp-handle-layer`, 10). The transport
  bar's bottom line is the split's line, and the handle covered the Follow toggle's active underline there.
- `svelte/Dropdown.svelte`: a closed dropdown ignores Ctrl, Cmd and Alt keys. Ctrl+Enter (transcribe) with a dropdown trigger focused also opened that menu, and the menu's search field took the focus.
- `sveltelib/HorizontalViewport.svelte`: a press on the overview outside its window centres the window there and keeps dragging (`jumpNavigator`).
