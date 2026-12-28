<script>
  import Modal from './Modal.svelte';
  import { app } from '../lib/store.svelte.js';

  const keys = [
    ['Playback', [['Space', 'Play / pause'], ['← →', 'Seek 5 s (Shift: 1 s)'], ['Alt + ← →', 'Previous / next word'], ['[  ]', 'Slower / faster'], ['Home', 'Back to the start']]],
    ['Editing', [['Click', 'Select a word and jump to it'], ['Enter · F2 · double-click', 'Edit the selected word'], ['Space (in editor)', 'Split the word at the caret'], ['Backspace at start', 'Merge with the previous word'], ['Tab / Shift+Tab', 'Commit and edit next / previous'], ['Shift+Enter', 'Commit and start a paragraph after'], ['Delete', 'Delete the selected word'], ['Insert', 'Insert a word after the selection'], ['Ctrl+Enter', 'Toggle paragraph break at the selection'], ['Ctrl+Z · Ctrl+Shift+Z / Ctrl+Y', 'Undo / redo']]],
    ['Find', [['Ctrl+F', 'Find'], ['Ctrl+H', 'Find & replace'], ['Enter · Shift+Enter', 'Next / previous match'], ['Ctrl+Enter (in replace box)', 'Replace all']]],
    ['App', [['Ctrl+O', 'Open audio, video or session'], ['Ctrl+Shift+O', 'Load a session'], ['Ctrl+S', 'Save session'], ['Ctrl+E', 'Export…'], ['R', 'Start / stop recording'], ['D', 'Demos menu'], ['Ctrl+Shift+Enter', 'Re-run recognition'], ['?', 'This help']]],
  ];
  const yn = (b) => (b ? 'yes' : 'no');
</script>

<Modal title="Help & keyboard shortcuts" onclose={() => (app.dialog = '')} wide testid="help-dialog">
  <div class="cols">
    {#each keys as [group, rows]}
      <section>
        <h3>{group}</h3>
        <dl>
          {#each rows as [k, d]}<dt><kbd>{k}</kbd></dt><dd>{d}</dd>{/each}
        </dl>
      </section>
    {/each}
  </div>
  <h3>About this app</h3>
  <p class="muted small">
    Penguin Transcribe runs OpenAI’s Whisper (tiny/base, quantized ONNX) inside your browser with transformers.js and ONNX Runtime Web — WebGPU when available, WASM otherwise — in a Web Worker.
    The model files are part of this site; nothing is sent anywhere. Demo speech was synthesised with Kokoro (Apache-2.0) from original scripts.
  </p>
  <h3>This browser</h3>
  <ul class="env" data-testid="env-report">
    <li>Secure context (https / localhost): <b class={!app.env.secure && 'bad'}>{yn(app.env.secure)}</b>{#if !app.env.secure} — microphone, WebGPU and native file dialogs are disabled by the browser on plain http{/if}</li>
    <li>WebGPU exposed: <b>{yn(app.env.webgpu)}</b> (the engine also checks for a usable GPU adapter)</li>
    <li>Microphone: <b class={!app.env.mic?.ok && 'bad'}>{app.env.mic?.ok ? 'available' : 'unavailable'}</b></li>
    <li>Native save/open dialogs (File System Access): <b>{yn(app.env.fsaSave)}</b>{#if !app.env.fsaSave} — using download links and a file chooser instead{/if}</li>
    <li>Engine now: <b>{app.engine.ready ? app.engine.device : 'not loaded yet'}</b></li>
  </ul>
</Modal>

<style>
  .cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 6px 26px; }
  h3 { margin: 12px 0 6px; font-size: 12px; text-transform: uppercase; letter-spacing: 1px; color: var(--muted); }
  dl { display: grid; grid-template-columns: auto 1fr; gap: 5px 12px; margin: 0; font-size: 13.5px; align-items: center; }
  dt { text-align: right; } dd { margin: 0; }
  .small { font-size: 13px; margin: 0; }
  .env { margin: 0; padding-left: 18px; font-size: 13px; }
  .bad { color: var(--warn); }
</style>
