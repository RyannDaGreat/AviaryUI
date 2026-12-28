<script>
  import { doc, ui, handles, setSettings } from '../store.svelte.js';
  import { numText } from '../engine/format.js';
  import Modal from './Modal.svelte';

  const { w, h } = handles.canvasSize;
  const v = doc.view;
  let xmin = $state(numText(v.cx - w / (2 * v.sx), 6));
  let xmax = $state(numText(v.cx + w / (2 * v.sx), 6));
  let ymin = $state(numText(v.cy - h / (2 * v.sy), 6));
  let ymax = $state(numText(v.cy + h / (2 * v.sy), 6));
  let msg = $state('');
  const s = $derived(doc.settings);

  function apply() {
    const a = parseFloat(xmin), b = parseFloat(xmax), c = parseFloat(ymin), d = parseFloat(ymax);
    if (![a, b, c, d].every(Number.isFinite) || b <= a || d <= c) { msg = 'Enter numbers with min < max for both axes.'; return; }
    msg = '';
    let sx = w / (b - a), sy = h / (d - c);
    let cx = (a + b) / 2, cy = (c + d) / 2;
    if (s.lockRatio) { const k = Math.min(sx, sy); sx = k; sy = k; }
    handles.canvasApi?.animateTo({ cx, cy, sx, sy });
  }
  function toggle(key, e) { setSettings({ [key]: e.target.checked }); }
  function lock(e) {
    setSettings({ lockRatio: e.target.checked });
    if (e.target.checked) {
      const k = Math.min(doc.view.sx, doc.view.sy);
      handles.canvasApi?.animateTo({ cx: doc.view.cx, cy: doc.view.cy, sx: k, sy: k });
    }
  }
</script>

<Modal title="Graph settings" onclose={() => { ui.dialog = null; }} width={480}>
  <div class="range">
    <label>x min <input data-autofocus bind:value={xmin} onkeydown={(e) => e.key === 'Enter' && apply()} inputmode="decimal" /></label>
    <label>x max <input bind:value={xmax} onkeydown={(e) => e.key === 'Enter' && apply()} inputmode="decimal" /></label>
    <label>y min <input bind:value={ymin} onkeydown={(e) => e.key === 'Enter' && apply()} inputmode="decimal" /></label>
    <label>y max <input bind:value={ymax} onkeydown={(e) => e.key === 'Enter' && apply()} inputmode="decimal" /></label>
  </div>
  {#if msg}<p class="msg" role="alert">{msg}</p>{/if}
  <div class="apply"><button class="btn primary small" onclick={apply}>Apply range</button></div>
  <hr />
  <div class="opts">
    <label><input type="checkbox" checked={s.showGrid} onchange={(e) => toggle('showGrid', e)} /> Grid lines</label>
    <label><input type="checkbox" checked={s.showMinor} onchange={(e) => toggle('showMinor', e)} /> Minor grid</label>
    <label><input type="checkbox" checked={s.showAxes} onchange={(e) => toggle('showAxes', e)} /> Axes</label>
    <label><input type="checkbox" checked={s.showNumbers} onchange={(e) => toggle('showNumbers', e)} /> Axis numbers</label>
    <label><input type="checkbox" checked={s.piX} onchange={(e) => toggle('piX', e)} /> x-axis in multiples of π</label>
    <label><input type="checkbox" checked={s.lockRatio} onchange={lock} /> Lock 1:1 aspect ratio</label>
  </div>
  <div class="foot"><button class="btn" onclick={() => { ui.dialog = null; }}>Done</button></div>
</Modal>

<style>
  .range { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .range label { display: grid; gap: 4px; font-size: 12px; color: var(--muted); }
  .range input { padding: 7px 9px; border-radius: 8px; border: 1px solid var(--line-2); background: var(--panel); font-family: var(--mono); font-size: 14px; color: var(--text); }
  .apply { margin-top: 10px; }
  .msg { color: var(--danger); font-size: 12.5px; margin: 8px 0 0; }
  hr { border: 0; border-top: 1px solid var(--line); margin: 16px 0; }
  .opts { display: grid; grid-template-columns: 1fr 1fr; gap: 9px 14px; }
  .opts label { display: flex; align-items: center; gap: 7px; }
  .foot { display: flex; justify-content: flex-end; margin-top: 18px; }
</style>
