<script>
  import { app, zoomBy, fitAll, zoomActual, zoomAt, topSelected } from '../lib/store.svelte.js';
  import { ACTIONS } from '../lib/actions.js';
  import Icon from './Icon.svelte';
  import Num from './Num.svelte';

  const hasSel = $derived(app.sel.length > 0);
  const AL = [['align.left', 'alignL'], ['align.hcenter', 'alignC'], ['align.right', 'alignR'], ['align.top', 'alignT'], ['align.vcenter', 'alignM'], ['align.bottom', 'alignB']];
  const DI = [['dist.h', 'distH'], ['dist.v', 'distV']];
  const zoomPct = $derived(Math.round(app.view.z * 100));
  function setZoom(e) {
    const v = parseFloat(e.currentTarget.value);
    if (v > 0) zoomAt(v / 100, app.vp.w / 2, app.vp.h / 2);
  }
  const toolHint = $derived(({
    select: 'Click to select · drag to move · Shift to add · Alt-drag to duplicate · double-click to edit',
    direct: 'Click anchors to select · drag handles · double-click a point to toggle smooth/corner · double-click a segment to add a point',
    pen: 'Click for corner points · click-drag for smooth curves · click the first point to close · Enter to finish',
    pencil: 'Draw freehand; the stroke is smoothed into bezier curves',
    rect: 'Drag to draw · Shift = square · Alt = from centre',
    ellipse: 'Drag to draw · Shift = circle · Alt = from centre',
    polygon: 'Drag from the centre; the angle sets rotation',
    star: 'Drag from the centre; the angle sets rotation',
    line: 'Drag to draw · Shift = 45° steps',
    text: 'Click to place text · click existing text to edit · Esc to finish',
    artboard: 'Drag to create an artboard',
    gradient: 'Drag across the selected object to set the gradient direction (a solid fill becomes a gradient); drag the round handles to adjust',
    eyedropper: 'Click an object to copy its fill and stroke onto the selection',
    hand: 'Drag to pan the canvas',
    zoom: 'Click to zoom in · Alt-click to zoom out · drag to zoom to an area',
  })[app.tool]);
</script>

<div class="opts" data-testid="optionsbar">
  <div class="grp tool">
    {#if app.tool === 'polygon'}
      <Num label="Sides" value={app.opts.polySides} width={86} min={3} max={30} digits={0} onchange={(v) => (app.opts.polySides = Math.round(v))} />
    {:else if app.tool === 'star'}
      <Num label="Points" value={app.opts.starPoints} width={92} min={3} max={30} digits={0} onchange={(v) => (app.opts.starPoints = Math.round(v))} />
      <Num label="Inner" value={app.opts.starInner} width={84} min={0.1} max={0.9} step={0.05} onchange={(v) => (app.opts.starInner = v)} />
    {:else if app.tool === 'rect'}
      <Num label="Radius" value={app.opts.rectRadius} width={96} min={0} onchange={(v) => (app.opts.rectRadius = v)} />
    {:else if app.tool === 'pencil'}
      <label class="sm">Smoothing <input type="range" min="0" max="100" bind:value={app.opts.pencilSmooth} aria-label="Pencil smoothing" data-testid="pencil-smooth" /> <b>{app.opts.pencilSmooth}</b></label>
    {:else}
      <span class="hint">{toolHint}</span>
    {/if}
  </div>
  {#if ['polygon', 'star', 'rect', 'pencil'].includes(app.tool)}<span class="hint sm2">{toolHint}</span>{/if}
  <div class="spacer"></div>
  <div class="grp" role="group" aria-label="Align">
    {#each AL as [id, ic]}
      <button class="ib" disabled={!hasSel} onclick={() => ACTIONS[id].run()} title={ACTIONS[id].label} aria-label={ACTIONS[id].label} data-testid={id}><Icon name={ic} size={16} /></button>
    {/each}
    <span class="sepv"></span>
    {#each DI as [id, ic]}
      <button class="ib" disabled={app.sel.length < 3} onclick={() => ACTIONS[id].run()} title={ACTIONS[id].label} aria-label={ACTIONS[id].label} data-testid={id}><Icon name={ic} size={16} /></button>
    {/each}
    <select class="alt" value={app.opts.alignTo} onchange={(e) => (app.opts.alignTo = e.currentTarget.value)} aria-label="Align to" title="Align to">
      <option value="auto">Auto</option><option value="selection">Selection</option><option value="artboard">Artboard</option>
    </select>
  </div>
  <div class="grp zoom">
    <button class="ib" onclick={() => zoomBy(0.8)} title="Zoom out" aria-label="Zoom out"><Icon name="minus" size={15} /></button>
    <input class="zin" value={zoomPct + '%'} onchange={(e) => setZoom({ currentTarget: { value: e.currentTarget.value.replace('%', '') } })} aria-label="Zoom percent" data-testid="zoom-input" />
    <button class="ib" onclick={() => zoomBy(1.25)} title="Zoom in" aria-label="Zoom in"><Icon name="plus" size={15} /></button>
    <button class="chip" onclick={fitAll} title="Fit all artboards (Ctrl+0)" data-testid="fit">Fit</button>
    <button class="chip" onclick={zoomActual} title="100% (Ctrl+1)">1:1</button>
  </div>
</div>

<style>
  .opts { display: flex; align-items: center; gap: 12px; height: 38px; padding: 0 12px; background: #0f1a27; border-bottom: 1px solid #22364a; flex: none; overflow: hidden; }
  .grp { display: flex; align-items: center; gap: 4px; }
  .grp.tool { min-width: 0; }
  .spacer { flex: 1; }
  .hint { font: 500 12px Inter, sans-serif; color: #7f97ad; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .hint.sm2 { color: #5d7489; font-size: 11.5px; }
  .sm { display: flex; align-items: center; gap: 8px; font: 600 11px Inter, sans-serif; color: #8aa3ba; }
  .sm input { width: 120px; accent-color: #4aa3ff; }
  .sm b { color: #cfe0f0; font-weight: 600; width: 22px; }
  .ib { width: 28px; height: 26px; display: grid; place-items: center; background: none; border: 0; border-radius: 6px; color: #c4d8ea; cursor: pointer; padding: 0; }
  .ib:hover:not(:disabled) { background: #1f3a54; }
  .ib:disabled { opacity: .3; cursor: default; }
  .sepv { width: 1px; height: 18px; background: #26394e; margin: 0 4px; }
  .alt { background: #0a131d; border: 1px solid #25394d; color: #b6cde2; border-radius: 6px; padding: 3px 4px; font: 500 11px Inter, sans-serif; margin-left: 4px; }
  .zoom { margin-left: 8px; padding-left: 10px; border-left: 1px solid #26394e; }
  .zin { width: 52px; text-align: center; background: #0a131d; border: 1px solid #25394d; color: #e2eefa; border-radius: 6px; padding: 4px 2px; font: 600 12px Inter, sans-serif; }
  .chip { background: #14283b; border: 1px solid #2a4157; color: #c9dcee; border-radius: 6px; padding: 4px 9px; font: 600 11px Inter, sans-serif; cursor: pointer; }
  .chip:hover { background: #1f3f5c; }
</style>
