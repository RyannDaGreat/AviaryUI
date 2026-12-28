<script>
  import { app, toast } from '../lib/store.svelte.js';
  import { exportArtboards } from '../lib/exporter.js';
  import { renderLayer } from '../lib/render.js';
  import Modal from './Modal.svelte';

  let fmt = $state('png');
  let scale = $state(2);
  let background = $state(true);
  let zip = $state(false);
  let which = $state(app.exportAb ? 'current' : 'all');
  let picked = $state({});
  let busy = $state(false);
  let status = $state('');

  const abs = $derived.by(() => {
    if (which === 'all') return app.doc.artboards;
    if (which === 'pick') return app.doc.artboards.filter((a) => picked[a.id]);
    return [app.doc.artboards.find((a) => a.id === app.exportAb) || app.doc.artboards[0]];
  });
  const cur = $derived(app.doc.artboards.find((a) => a.id === app.exportAb) || app.doc.artboards[0]);
  const html = $derived(app.doc.layers.map((l) => renderLayer(l, {})).join(''));

  async function go() {
    if (!abs.length) { toast('Pick at least one artboard to export.', 'info'); return; }
    busy = true;
    status = 'Exporting…';
    try {
      const n = await exportArtboards(app.doc, abs, fmt, { scale, background, zip });
      toast(`Exported ${n} file${n > 1 ? 's' : ''} as ${zip && n > 1 ? 'ZIP' : fmt.toUpperCase()}`, 'success');
      app.dialog = null;
    } catch (e) {
      status = 'Export failed: ' + e.message;
      toast('Export failed: ' + e.message, 'error', 8000);
    } finally { busy = false; }
  }
</script>

<Modal title="Export artboards" width={640}>
  <div class="wrap" data-testid="export-dialog">
    <div class="pv">
      <svg viewBox={`${cur.x} ${cur.y} ${cur.w} ${cur.h}`} preserveAspectRatio="xMidYMid meet">
        <defs><clipPath id="expclip"><rect x={cur.x} y={cur.y} width={cur.w} height={cur.h} /></clipPath></defs>
        <g clip-path="url(#expclip)">
          <rect x={cur.x} y={cur.y} width={cur.w} height={cur.h} fill={background && cur.bg ? cur.bg : '#cfd8e0'} />
          {@html html}
        </g>
      </svg>
      <div class="cap">{cur.name} · {Math.round(cur.w)}×{Math.round(cur.h)}{fmt === 'png' ? ` → ${Math.round(cur.w * scale)}×${Math.round(cur.h * scale)} px` : ''}</div>
    </div>
    <div class="form">
      <div class="f">
        <span class="l">Format</span>
        <div class="seg" data-testid="fmt-seg">
          {#each ['svg', 'png', 'pdf'] as f}<button class={[{ on: fmt === f }]} onclick={() => (fmt = f)} data-testid={'fmt-' + f}>{f.toUpperCase()}</button>{/each}
        </div>
      </div>
      {#if fmt === 'png'}
        <div class="f">
          <span class="l">Scale</span>
          <div class="seg">{#each [1, 2, 3, 4] as s}<button class={[{ on: scale === s }]} onclick={() => (scale = s)} data-testid={'scale-' + s}>{s}×</button>{/each}</div>
        </div>
      {/if}
      <div class="f">
        <span class="l">Artboards</span>
        <div class="seg">
          <button class={[{ on: which === 'current' }]} onclick={() => (which = 'current')} data-testid="which-current">Current</button>
          <button class={[{ on: which === 'all' }]} onclick={() => (which = 'all')} data-testid="which-all">All ({app.doc.artboards.length})</button>
          <button class={[{ on: which === 'pick' }]} onclick={() => (which = 'pick')}>Choose</button>
        </div>
      </div>
      {#if which === 'pick'}
        <div class="picks">
          {#each app.doc.artboards as a (a.id)}
            <label><input type="checkbox" checked={!!picked[a.id]} onchange={(e) => (picked[a.id] = e.currentTarget.checked)} /> {a.name} <small>{Math.round(a.w)}×{Math.round(a.h)}</small></label>
          {/each}
        </div>
      {/if}
      <label class="chk"><input type="checkbox" bind:checked={background} /> Include artboard background {fmt === 'png' ? '(untick for transparent PNG)' : ''}</label>
      {#if abs.length > 1}<label class="chk"><input type="checkbox" bind:checked={zip} data-testid="zip" /> Bundle into one ZIP file</label>{/if}
      <p class="note">
        {#if fmt === 'svg'}SVG keeps everything as vectors; the fonts used are embedded in the file.
        {:else if fmt === 'png'}Rasterised at {scale}× using the browser's renderer, effects included.
        {:else}PDF is vector (text is converted to outlines). Objects with blur or drop-shadow are embedded as high-resolution bitmaps so they look the same.{/if}
      </p>
      <div class="act">
        <span class="st">{status}</span>
        <button class="go" onclick={go} disabled={busy} data-testid="do-export">{busy ? 'Working…' : `Export ${abs.length} ${fmt.toUpperCase()}`}</button>
      </div>
    </div>
  </div>
</Modal>

<style>
  .wrap { display: grid; grid-template-columns: 230px 1fr; gap: 18px; }
  .pv { background: #0a131d; border: 1px solid #25394d; border-radius: 10px; padding: 8px; align-self: start; }
  .pv svg { width: 100%; height: 190px; display: block; border-radius: 6px; background: repeating-conic-gradient(#222f3c 0 25%, #2a3947 0 50%) 0 0/14px 14px; }
  .cap { font: 500 11px Inter, sans-serif; color: #8aa3ba; padding: 8px 2px 2px; }
  .form { display: flex; flex-direction: column; gap: 12px; }
  .f { display: flex; align-items: center; gap: 12px; }
  .l { width: 70px; font: 600 11px Inter, sans-serif; color: #8aa3ba; text-transform: uppercase; letter-spacing: .06em; }
  .seg { display: flex; background: #0a131d; border: 1px solid #25394d; border-radius: 8px; padding: 2px; gap: 2px; }
  .seg button { background: none; border: 0; color: #9db2c6; font: 600 12px Inter, sans-serif; padding: 5px 12px; border-radius: 6px; cursor: pointer; }
  .seg button.on { background: #2b5b8a; color: #fff; }
  .picks { display: flex; flex-direction: column; gap: 4px; max-height: 110px; overflow: auto; padding: 6px 8px; background: #0a131d; border-radius: 8px; border: 1px solid #25394d; }
  .picks label, .chk { display: flex; align-items: center; gap: 8px; font: 500 12.5px Inter, sans-serif; color: #c4d6e8; cursor: pointer; }
  small { opacity: .5; }
  .note { margin: 0; font: 400 12px/1.5 Inter, sans-serif; color: #7f97ad; }
  .act { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: 4px; }
  .st { font: 500 12px Inter, sans-serif; color: #ff9a8a; }
  .go { background: linear-gradient(#3b97f2, #2273c9); border: 1px solid #5db0ff; color: #fff; font: 700 13px Inter, sans-serif; padding: 9px 18px; border-radius: 9px; cursor: pointer; margin-left: auto; }
  .go:disabled { opacity: .6; }
  @media (max-width: 700px) { .wrap { grid-template-columns: 1fr; } }
</style>
