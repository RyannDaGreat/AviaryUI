<script>
  import { ui, handles, exportPNG, exportSVG, platformNotice } from '../store.svelte.js';
  import Modal from './Modal.svelte';

  let fmt = $state(ui.exportKind === 'svg' ? 'svg' : 'png');
  let scale = $state(2);
  let transparent = $state(false);
  let busy = $state(false);
  const { w, h } = handles.canvasSize;
  const note = platformNotice();

  async function go() {
    busy = true;
    try {
      if (fmt === 'png') await exportPNG({ scale, transparent });
      else await exportSVG({ background: !transparent });
    } finally { busy = false; }
    ui.dialog = null;
  }
</script>

<Modal title="Export image" onclose={() => { ui.dialog = null; }} width={460}>
  <div class="grid">
    <fieldset>
      <legend>Format</legend>
      <label><input type="radio" name="fmt" value="png" bind:group={fmt} data-autofocus /> PNG <small>raster, great for slides and documents</small></label>
      <label><input type="radio" name="fmt" value="svg" bind:group={fmt} /> SVG <small>vector curves; shaded areas are embedded images</small></label>
    </fieldset>
    {#if fmt === 'png'}
      <label class="row">Resolution
        <select bind:value={scale}>
          <option value={1}>1× ({w} × {h})</option>
          <option value={2}>2× ({w * 2} × {h * 2})</option>
          <option value={3}>3× ({w * 3} × {h * 3})</option>
          <option value={4}>4× ({w * 4} × {h * 4})</option>
        </select>
      </label>
    {/if}
    <label class="row chk"><input type="checkbox" bind:checked={transparent} /> Transparent background</label>
    <p class="hint">The export shows exactly the area currently visible on the graph.</p>
    {#if note}<p class="hint">{note}</p>{/if}
  </div>
  <div class="foot">
    <button class="btn" onclick={() => { ui.dialog = null; }}>Cancel</button>
    <button class="btn primary" disabled={busy} onclick={go}>{busy ? 'Exporting…' : `Export ${fmt.toUpperCase()}`}</button>
  </div>
</Modal>

<style>
  .grid { display: grid; gap: 14px; }
  fieldset { border: 1px solid var(--line); border-radius: 10px; padding: 8px 12px 10px; display: grid; gap: 6px; }
  legend { font-size: 12px; color: var(--muted); padding: 0 6px; }
  small { color: var(--muted); margin-left: 4px; }
  .row { display: flex; align-items: center; gap: 10px; }
  .row select { flex: 1; padding: 6px 8px; border-radius: 8px; border: 1px solid var(--line-2); background: var(--panel); }
  .hint { margin: 0; font-size: 12.5px; color: var(--muted); line-height: 1.45; }
  .foot { display: flex; justify-content: flex-end; gap: 8px; margin-top: 18px; }
</style>
