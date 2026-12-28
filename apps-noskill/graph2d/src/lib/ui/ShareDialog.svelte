<script>
  import { ui, toast } from '../store.svelte.js';
  import { copyText } from '../io.js';
  import Modal from './Modal.svelte';

  let ta = $state(null);
  async function copy() {
    const ok = await copyText(ui.shareUrl);
    if (ok) toast('Link copied', 'ok', 2000);
    else { ta?.select(); toast('Automatic copy is not available here. The link is selected: press Ctrl+C.', 'warn', 6000); }
  }
</script>

<Modal title="Share link" onclose={() => { ui.dialog = null; }} width={560}>
  <p class="p">This link contains your whole graph (nothing is uploaded anywhere). Anyone who opens it sees the same graph.</p>
  <textarea bind:this={ta} readonly rows="5" value={ui.shareUrl} onfocus={(e) => e.target.select()} aria-label="Share link" data-autofocus></textarea>
  <p class="hint">{ui.shareUrl.length.toLocaleString()} characters{ui.shareUrl.length > 8000 ? ' (long; some chat apps may cut it off, so use File → Save for large graphs)' : ''}.
    {#if !window.isSecureContext}The page is not on HTTPS, so the browser blocks one-click copying. Select the text above and press Ctrl+C.{/if}</p>
  <div class="foot">
    <button class="btn" onclick={() => { ui.dialog = null; }}>Close</button>
    <button class="btn primary" onclick={copy}>Copy link</button>
  </div>
</Modal>

<style>
  .p { margin: 0 0 10px; font-size: 13.5px; line-height: 1.45; }
  textarea { width: 100%; font-family: var(--mono); font-size: 12px; padding: 8px; border-radius: 8px; border: 1px solid var(--line-2); background: var(--panel-2); color: var(--text); resize: vertical; }
  .hint { font-size: 12px; color: var(--muted); margin: 8px 0 0; line-height: 1.45; }
  .foot { display: flex; justify-content: flex-end; gap: 8px; margin-top: 14px; }
</style>
