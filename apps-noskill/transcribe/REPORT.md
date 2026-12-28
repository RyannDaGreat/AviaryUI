# Penguin Transcribe — report

Offline speech-to-text that runs entirely in the browser. Whisper (tiny or base, quantized ONNX) runs through transformers.js and ONNX Runtime Web in a Web Worker, with WebGPU when the browser offers a usable GPU and WASM otherwise. The model files, the ONNX Runtime WASM binaries and the demos ship inside the site. At runtime nothing is requested from a CDN, a font host or a model hub (the tests assert zero cross-origin requests).

Stack: Vite 8 + Svelte 5 (runes). `base: './'`, output in `./dist`. It was tested from a sub-folder (`/suite/apps/penguin/`) and from the site root.

## What the app does

- **Input**
  - Open or drop an audio or video file (mp3, wav, m4a, ogg, flac, webm, mp4 and anything else the browser can decode).
  - Record from the microphone.
  - Opening a file transcribes it automatically (can be turned off).
- **Engine**
  - Models: Whisper **tiny** (39M) or **base** (74M). Files are int8 for WASM; fp16 encoder plus q4f16 decoder for WebGPU. The largest file is 68.5 MB, under GitHub Pages' 100 MB limit; the whole site is about 324 MB.
  - Engine choice: Auto (WebGPU, then WASM) or WASM only. If WebGPU is missing, lacks `shader-f16`, fails to load, or fails mid-run, the app drops to WASM and says why.
- **Progress and live results**
  - A banner shows model-load progress (MB), the stage (detecting language, transcribing part n of N), a progress bar driven by the decoder's own timestamp tokens, speed in × real time, and an estimated time left.
  - Words appear paragraph by paragraph as each ≤30 s window finishes. A "hearing: …" line streams the tokens being decoded.
  - Windows are cut at the quietest moment near 30 s. Cancel keeps the previous transcript.
- **Word-level timestamps**
  - Every word has a start and end time (hover shows them).
  - The waveform draws a labelled band per word.
  - SRT and VTT cues are built from the word timings.
- **Transcript tied to playback**
  - Click a word to seek; the current word is highlighted and followed. Playback uses `<video>`, so video files show their picture.
  - Editing: double-click, Enter or F2 to edit. Space splits a word at the caret, Backspace at the start merges with the previous word, and Tab moves on. You can also insert or delete a word, toggle paragraph breaks, and set or rename speakers.
  - Undo/redo covers all of this, plus find & replace and re-running recognition.
- **Waveform**
  - Min/max peaks, click or drag to scrub, Ctrl+wheel to zoom, a scroll bar when zoomed, and a playhead that follows playback.
- **Language**
  - Whisper's language-token logits are read before decoding. The sidebar shows the detected language with probabilities.
  - You can force any of the 99 languages and choose "Translate to English".
- **Find/replace**
  - Case, whole-word and regex options.
  - Matches can span words, with a match counter, next/previous, replace and replace-all (one undo step).
- **Export** (dialog with live preview, copy and save, plus one-click buttons)
  - SRT and VTT: a line-length option, speaker names, and `<v Name>` voice tags in VTT.
  - TXT: optional paragraph timestamps.
  - JSON: segments with word timings.
- **Sessions**
  - Saved as `.penguin` (JSON): transcript, edits, speakers, language, model, playback position, and optionally the audio embedded (up to 60 MB).
  - A session without audio still opens for editing and export; "Attach audio…" restores playback.
  - A transcript-export JSON can also be loaded.
- **Save and open**
  - The File System Access API is used where it exists. Otherwise saving is a download link and opening is a file input.
- **Shortcuts**
  - Space, ←/→ (Shift: 1 s), Alt+←/→, `[` and `]`, Home.
  - Enter/F2, Delete, Insert, Ctrl+Enter.
  - Ctrl+Z, Ctrl+Shift+Z, Ctrl+Y.
  - Ctrl+F, Ctrl+H, F3.
  - Ctrl+O, Ctrl+Shift+O, Ctrl+S, Ctrl+E.
  - R (record), D (demos), Ctrl+Shift+Enter (re-run), ? (help).
- **Recording**
  - The panel shows a level meter and live captions. A rolling Whisper pass runs on the last ≤24 s, and the model loads in the background.
  - On stop, the full recording gets a proper windowed transcription with word timestamps.
  - Recordings are stored as 16 kHz WAV so seeking works; MediaRecorder files can't seek.
- **Plain http from a LAN IP (not a secure context)**
  - A banner explains the limits.
  - WebGPU is skipped, with the reason shown in the sidebar.
  - Microphone: Record opens a dialog that says it needs https or localhost and offers to open a file instead.
  - Native pickers are skipped, so downloads and file inputs are used. Clipboard copy falls back to `execCommand`.
  - The Help dialog has a "This browser" report.
- **Header**
  - "Penguin Suite" links to `../../`.
  - Light/dark theme toggle.

## Demos (Demos menu and start screen)

All audio is speech synthesised with Kokoro-82M (Apache-2.0) from original scripts written for this project (see `demo-src/`). Each demo ships with a ready transcript and word timings, so it opens instantly with no model download. "Re-run recognition" works on all of them.

| Demo | Language | Shows |
|---|---|---|
| The emperor penguin lecture (60 s) | English | One narrator, numbers. Raw base-model output keeps a couple of mistakes ("the mother's finally return") to fix with Find & Replace. |
| Two voices: listening to the ocean (57 s) | English | Two speakers, 8 turns with labels (Host, Dr. Okafor), rename-everywhere. |
| Hola, pingüino (25 s) | Spanish | Language detection. |
| Bonjour, banquise (28 s) | French | Translate-to-English. The base model garbles proper nouns on this clip, so the shipped text is the script aligned to Whisper's word timings (`"aligned": "script"`). |

## What was tested

Everything below was driven with puppeteer against Chromium (headless, `--no-sandbox`, SwiftShader flags). At most one browser was open at a time. The final run was against the production build served from a sub-folder (`tests/serve-static.mjs`, no `vite preview`). Earlier runs used the dev server on 49590, which was stopped afterwards.

| File | Covers |
|---|---|
| `t1-demos` | Every demo opened from the start cards and the Demos menu: ready transcript, waveform painted (pixel check), click-word seeks the media, highlight advances during playback, Space pauses. Penguin Suite link target. No console errors, zero external requests. |
| `t2-edit` | Double-click, Enter and F2 editing with commit and Esc-cancel. Space-split, Backspace-merge, Tab, insert, delete, paragraph toggle, speaker label. Undo and redo (keys and buttons). Find (count, highlight, next, phrase across words), replace-all, and undo of the replace. Arrow-key seeking, `?` help, Esc. |
| `t3-io` | Export SRT/VTT/TXT/JSON through a mocked File System Access picker (content checked), the export dialog (options, preview, tabs), session save and load. Then the same through the download-link and file-input fallback, Ctrl+O session detection, and an invalid-session error toast. |
| `t4-asr` | Opening a video with the real model on the WASM engine. Model-load phase, language detection, live token stream, progressive word counts, moving progress bar, monotone and clamped word timestamps. Forcing Spanish, undoing a re-run, cancelling mid-run (worker is terminated if it can't stop), undecodable file error. |
| `t5-mic` | Chrome's fake microphone fed with a wav. R starts recording, timer, live captions, Stop gives a new document with a full transcript and a playable WAV. |
| `t6-lan` | Opened as `http://<LAN-IP>:49590/…` (not secure): notice banner, Record explanation, demo, re-run on WASM with the http explanation, downloads, Help environment report. |
| `t7-visual` | Light theme, waveform zoom, 420 px mobile layout (no horizontal overflow), menus. Screenshots reviewed. |
| `t8-webgpu` | Chrome's software WebGPU adapter (no `shader-f16`) gives a clean automatic fallback with a message. |
| `t9-embed` | A dropped file is transcribed, a session is saved with embedded audio and reloaded (audio seeks, re-run enabled), a session is saved without audio, then edited, and audio is re-attached. |
| `t10-suite` | The Penguin Suite link navigates to `../../`. |

Also checked:
- `rerun.mjs base` runs the base model in the browser: 60 s of audio in about 20 s on WASM.
- Node and browser use the same `asr-core.js`.
- `npx vite build` finishes with no warnings.
- Every file in `dist` is under 100 MB.

Screenshots are in `tests/screenshots/`. Fixtures are created with `tests/make-fixtures.sh`.

## Known gaps

- **WebGPU inference is not verified on real hardware.** The sandbox only has a software adapter without `shader-f16`. The WebGPU path (fp16 encoder, q4f16 decoder) is implemented from transformers.js's documented options. Failure to load or run falls back to WASM, and that fallback is tested, but speed and correctness on a real GPU have not been seen.
- **WASM runs single-threaded.** GitHub Pages can't send COOP/COEP headers, so `SharedArrayBuffer` is unavailable. It is still about 3–6× real time here (tiny/base) in headless Chrome, but slower machines will be slower. Tiny is the escape hatch.
- **Cancel is not instant.** WASM inference can't receive messages. The worker checks between windows, and after 1.5 s the app terminates the worker and reloads the model on the next run.
- **Long files are decoded fully into memory.** An hour of 44.1 kHz stereo audio is heavy to decode. There is no streaming decode.
- **No speaker diarization.** Speaker labels are manual. The two-voices demo has them because the script's turns were matched to the recognition output.
- **No word-timing editing.** Words keep their original or proportionally redistributed times; you can't drag boundaries.
- **Whisper limits.** Tiny and base make errors, hallucinate on music or silence (some known phrases are filtered, near-silent windows are skipped), and are weaker on low-resource languages. Word times come from cross-attention alignment and can be off by a few hundred ms. Translate-to-English quality is lower with tiny.
- **Large downloads.** About 41 MB (tiny) or 77 MB (base) of int8 weights for WASM, and more for the WebGPU variants. The browser's HTTP cache handles repeat visits; there is no service worker or offline install.
- **Safari/Firefox** weren't tested. Safari before 26 without WebGPU gets the non-asyncify WASM build by user-agent sniffing, untested.

## Design choices (look and layout)

- **Polar-night theme.** Deep navy panels with aurora teal/ice-blue accents and a warm orange (beak) accent for the playhead, recording and editing state. This fits the penguin name and keeps long reading sessions easy on the eyes. A light "ice" theme is one click away. All colours are CSS variables, and the canvas reads them, so the waveform re-themes too.
- **Start screen first.** A hero with one primary action (Open), Record, and four demo cards. The demos are the fastest route to the "magic": a finished, playable, editable transcript in a click, with no download. Faint aurora and snow add atmosphere and stop for `prefers-reduced-motion`.
- **Workspace: waveform on top, transcript in the middle, tools on the right.** The waveform and transport sit above the text so the playhead and the highlighted word are always visible together. The sidebar groups recognition settings, speakers, session, export and stats, so the transcript column stays clean. On narrow screens the sidebar stacks below and the toolbar scrolls sideways.
- **Transcript as reading text.** A serif face at 19 px, paragraphs with a timestamp and speaker gutter, and the current word marked with an aurora highlight and underline. Word-by-word editing keeps timings intact. Inline editing is cheaper and safer than a free-form rich-text region, which would lose word times.
- **Labelled word bands on the waveform.** This shows the timestamps without extra UI, and zooming turns it into a timeline editor-style view.
- **Failure messages in plain words.** Banners, dialogs and toasts say what failed and what to do next (https, a file instead, WASM fallback). No silent failures; undo is always one key away.
- **Original art.** The logo is an inline SVG penguin drawn for this project. Icons are a small inline stroke set. System font stacks only, so nothing external loads.

## Project layout

- `src/lib/asr-core.js`: shared model loading, windowing, language detection, transcription.
- `src/lib/asr.worker.js` and `asr.client.js`: the worker and its client.
- `src/lib/transcript.js`: edits, find/replace, cues, exports.
- `src/lib/store.svelte.js`: state and actions.
- `src/components/`: the UI.
- `tools/`: model fetch, Node recognition, and the demo transcript builders.
- `public/models`, `public/demos`: the shipped model files and demos.
