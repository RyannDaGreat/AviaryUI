<script>
  import Modal from './Modal.svelte';
  import { app, EXPORTS, renderExport, downloadExport, toast, setSetting } from '../lib/store.svelte.js';
  import { copyText } from '../lib/io.js';

  let fmt = $state('srt');
  let timestamps = $state(false);
  let speakers = $state(true);
  const opts = $derived(fmt === 'txt' ? { timestamps, speakers } : fmt === 'json' ? {} : { speakers });
  const text = $derived(renderExport(fmt, opts));
  async function copy() {
    const ok = await copyText(text);
    toast(ok ? 'Copied to the clipboard.' : 'Copy was blocked by the browser — select the text and press Ctrl+C.', ok ? 'ok' : 'warn');
  }
  const hasSpk = $derived(app.words.some((w) => w.spk));
</script>

<Modal title="Export transcript" onclose={() => (app.dialog = '')} wide testid="export-dialog">
  <div class="tabs" role="tablist">
    {#each Object.entries(EXPORTS) as [k, x]}
      <button role="tab" aria-selected={fmt === k} class={fmt === k && 'on'} onclick={() => (fmt = k)} data-testid="tab-{k}">{x.ext.toUpperCase()}<small>{x.label}</small></button>
    {/each}
  </div>
  <div class="opts">
    {#if fmt === 'srt' || fmt === 'vtt'}
      <label>Max characters per line <input type="number" min="20" max="80" value={app.settings.maxLine} onchange={(e) => setSetting('maxLine', Math.max(20, Math.min(80, +e.currentTarget.value || 42)))} /></label>
    {/if}
    {#if fmt === 'txt'}
      <label><input type="checkbox" bind:checked={timestamps} /> Paragraph timestamps</label>
    {/if}
    {#if fmt !== 'json' && hasSpk}
      <label><input type="checkbox" bind:checked={speakers} /> Speaker names</label>
    {/if}
  </div>
  <textarea readonly value={text} rows="14" spellcheck="false" aria-label="Export preview" data-testid="export-preview"></textarea>
  <div class="foot">
    <span class="muted">{text.length.toLocaleString()} characters</span>
    <span class="grow"></span>
    <button class="btn" onclick={copy}>Copy</button>
    <button class="btn primary" onclick={() => downloadExport(fmt, opts)} data-testid="export-download">Save as {EXPORTS[fmt].ext.toUpperCase()}</button>
  </div>
</Modal>

<style>
  .tabs { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-bottom: 12px; }
  .tabs button { display: flex; flex-direction: column; gap: 1px; padding: 8px 10px; border-radius: 10px; border: 1px solid var(--line); background: var(--panel2); font-weight: 700; text-align: left; }
  .tabs button small { font-weight: 400; color: var(--muted); font-size: 11.5px; }
  .tabs button.on { border-color: var(--aurora); background: color-mix(in srgb, var(--aurora) 16%, var(--panel2)); }
  .opts { display: flex; gap: 18px; flex-wrap: wrap; font-size: 13.5px; margin-bottom: 10px; min-height: 24px; }
  .opts label { display: inline-flex; gap: 8px; align-items: center; }
  .opts input[type='number'] { width: 64px; padding: 3px 6px; background: var(--bg2); border: 1px solid var(--line); border-radius: 7px; }
  textarea { width: 100%; font-family: var(--mono); font-size: 12.5px; resize: vertical; line-height: 1.5; }
  .foot { display: flex; align-items: center; gap: 8px; margin-top: 10px; }
  .grow { flex: 1; }
</style>
