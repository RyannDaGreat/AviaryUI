<script>
  import { app, newDocument } from '../lib/store.svelte.js';
  import { ACTIONS, TOOLS } from '../lib/actions.js';
  import { fsaStatus } from '../lib/io.js';
  import Modal from './Modal.svelte';

  const PRESETS = [
    ['Web 1920×1080', 1920, 1080], ['Social 1080×1080', 1080, 1080], ['Poster 1200×1700', 1200, 1700],
    ['A4 595×842', 595, 842], ['Icon 512×512', 512, 512], ['Banner 1500×500', 1500, 500],
  ];
  let name = $state('Untitled');
  let w = $state(1200), h = $state(800);
  const groups = [
    ['File', ['file.new', 'file.open', 'file.save', 'file.saveas', 'file.import', 'file.export']],
    ['Edit', ['edit.undo', 'edit.redo', 'edit.copy', 'edit.paste', 'edit.duplicate', 'edit.delete', 'edit.selectall', 'edit.deselect']],
    ['Arrange', ['obj.group', 'obj.ungroup', 'obj.front', 'obj.back', 'obj.lock', 'obj.hide']],
    ['Path', ['path.unite', 'path.subtract', 'path.intersect', 'path.exclude', 'path.compound', 'path.clip', 'type.outline']],
    ['View', ['view.fit', 'view.fitsel', 'view.actual', 'view.in', 'view.out', 'view.guides', 'view.grid', 'view.outline']],
  ];
  const fsa = fsaStatus();
</script>

{#if app.dialog === 'new'}
  <Modal title="New document" width={480}>
    <div class="f" data-testid="new-dialog">
      <label>Name <input bind:value={name} data-testid="new-name" /></label>
      <div class="presets">
        {#each PRESETS as [l, pw, ph]}<button class={[{ on: w === pw && h === ph }]} onclick={() => { w = pw; h = ph; }}>{l}</button>{/each}
      </div>
      <div class="wh">
        <label>Width <input type="number" bind:value={w} min="16" max="20000" data-testid="new-w" /></label>
        <label>Height <input type="number" bind:value={h} min="16" max="20000" data-testid="new-h" /></label>
      </div>
      <button class="go" onclick={() => newDocument(Math.max(16, w), Math.max(16, h), name || 'Untitled')} data-testid="new-create">Create</button>
    </div>
  </Modal>
{:else if app.dialog === 'shortcuts'}
  <Modal title="Keyboard shortcuts" width={760}>
    <div class="sc" data-testid="shortcuts-dialog">
      <div class="col">
        <h5>Tools</h5>
        {#each TOOLS as t}<div class="r"><span>{t.label}</span><kbd>{t.key}</kbd></div>{/each}
        <div class="r"><span>Pan</span><kbd>Space + drag</kbd></div>
        <div class="r"><span>Zoom</span><kbd>Ctrl + wheel</kbd></div>
        <div class="r"><span>Nudge / ×10</span><kbd>Arrows / Shift</kbd></div>
        <div class="r"><span>Constrain / from centre</span><kbd>Shift / Alt</kbd></div>
        <div class="r"><span>Skip snapping</span><kbd>Ctrl (while dragging)</kbd></div>
      </div>
      <div class="col">
        {#each groups as [g, ids]}
          <h5>{g}</h5>
          {#each ids as id}<div class="r"><span>{ACTIONS[id].label}</span><kbd>{ACTIONS[id].keys || ''}</kbd></div>{/each}
        {/each}
      </div>
    </div>
  </Modal>
{:else if app.dialog === 'about'}
  <Modal title="About Penguin Vector" width={480}>
    <div class="ab" data-testid="about-dialog">
      <p><b>Penguin Vector</b> is a vector design tool that runs entirely in your browser. Everything (fonts, boolean engine, PDF writer) is bundled, so it works offline and from any sub-folder.</p>
      <p>Part of the Penguin Suite. Documents are saved as <code>.pvec</code> (JSON) files on your computer.</p>
      <p class="muted">
        {#if fsa === 'native'}File access: native Save/Open dialogs (File System Access API).
        {:else if fsa === 'insecure'}File access: this page is not a secure context (plain http), so Save downloads a file and Open uses a file chooser. Use https or localhost for native dialogs.
        {:else}File access: Save downloads a file and Open uses a file chooser (no File System Access API in this browser).{/if}
      </p>
    </div>
  </Modal>
{/if}

<style>
  .f { display: flex; flex-direction: column; gap: 14px; }
  label { display: flex; flex-direction: column; gap: 5px; font: 600 11px Inter, sans-serif; color: #8aa3ba; text-transform: uppercase; letter-spacing: .06em; }
  input { background: #0a131d; border: 1px solid #25394d; color: #e2eefa; border-radius: 8px; padding: 8px 10px; font: 500 14px Inter, sans-serif; }
  input:focus { outline: none; border-color: #4aa3ff; }
  .presets { display: flex; flex-wrap: wrap; gap: 6px; }
  .presets button { background: #14283b; border: 1px solid #2a4157; color: #c9dcee; border-radius: 7px; padding: 6px 10px; font: 600 12px Inter, sans-serif; cursor: pointer; }
  .presets button.on { background: #2b5b8a; border-color: #4aa3ff; color: #fff; }
  .wh { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .go { background: linear-gradient(#3b97f2, #2273c9); border: 1px solid #5db0ff; color: #fff; font: 700 14px Inter, sans-serif; padding: 10px; border-radius: 10px; cursor: pointer; }
  .sc { display: grid; grid-template-columns: 1fr 1fr; gap: 28px; }
  h5 { margin: 14px 0 6px; font: 700 10px Inter, sans-serif; letter-spacing: .1em; text-transform: uppercase; color: #5ad1ff; }
  h5:first-child { margin-top: 0; }
  .r { display: flex; justify-content: space-between; gap: 12px; font: 500 12.5px Inter, sans-serif; padding: 3px 0; border-bottom: 1px solid #1a2b3c; }
  kbd { font: 600 11px Inter, sans-serif; color: #b6cde2; background: #1a2b3c; border: 1px solid #2f465c; border-radius: 5px; padding: 1px 6px; white-space: nowrap; }
  .ab p { font: 400 13.5px/1.6 Inter, sans-serif; color: #b9cde0; margin: 0 0 12px; }
  .muted { color: #7f97ad !important; font-size: 12.5px !important; }
  code { background: #1a2b3c; padding: 1px 5px; border-radius: 4px; font-family: 'Space Mono', monospace; font-size: 12px; }
</style>
