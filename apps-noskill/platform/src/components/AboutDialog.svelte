<script>
  import Modal from './Modal.svelte';
  import { fsAccessInfo } from '../lib/storage.js';
  import { gamepadSupported } from '../lib/input.js';
  import { audioState } from '../lib/audio.js';
  let { onclose } = $props();
  const fs = fsAccessInfo();
  const secure = window.isSecureContext;
  const a = audioState();
</script>

<Modal title="About Penguin Platformer" {onclose} width={560} testid="about-dialog">
  <p>A tiny platformer and level maker built with Svelte 5 and Vite. All art is drawn in code, all sound effects and music are synthesized live with Web Audio — there are no image or audio files and no network requests.</p>
  <h4>This browser</h4>
  <ul>
    <li><b>Secure context:</b> {secure ? 'yes' : 'no (plain http)'}</li>
    <li><b>Saving files:</b> {fs.note}</li>
    <li><b>Gamepad:</b> {gamepadSupported() ? (secure ? 'API available — press a button on your pad.' : 'API present, but most browsers only expose pads on https:// or http://localhost.') : 'not supported here; use the keyboard.'}</li>
    <li><b>Audio:</b> {a.ready ? 'running (' + a.state + ')' : 'starts after your first click or key press'}</li>
  </ul>
  <p class="dim">Levels are plain JSON files (<code>.json</code>); level packs bundle several levels. Everything you edit is also auto-saved in this browser’s storage.</p>
  <p><a href="../../">← Back to Penguin Suite</a></p>
</Modal>

<style> h4 { margin: 14px 0 4px; color: var(--accent2); } li { margin: 4px 0; line-height: 1.5; font-size: 14px; } p { line-height: 1.55; font-size: 14px; } code { background: var(--bg0); padding: 1px 5px; border-radius: 4px; } </style>
