<script>
  import {
    app, commit, addLayer, deleteLayer, moveLayer, moveNode, node, setLocked, setVisible, newArtboardAfter, deleteArtboard,
    duplicateArtboard, zoomToRect, toast, groupSel,
  } from '../lib/store.svelte.js';
  import { findNode } from '../lib/model.js';
  import Icon from './Icon.svelte';

  function focusSel(el) { el.focus(); el.select(); }
  let collapsed = $state({});
  let renaming = $state(null);
  let dragId = null;
  let drop = $state(null); // {id, pos}

  const TYPE_ICON = { group: 'folder', text: 'text', rect: 'rect', ellipse: 'ellipse', polygon: 'polygon', star: 'star', path: 'pen' };
  function swatch(n) {
    const f = n.type === 'group' ? null : n.fill;
    if (f && f.t === 'solid') return f.c;
    if (f) return `linear-gradient(135deg, ${f.stops[0].c}, ${f.stops[f.stops.length - 1].c})`;
    const s = n.stroke && n.stroke.paint;
    if (s && s.t === 'solid') return 'transparent';
    return 'transparent';
  }
  function strokeCol(n) {
    return n.type !== 'group' && n.stroke && n.stroke.paint ? (n.stroke.paint.t === 'solid' ? n.stroke.paint.c : n.stroke.paint.stops[0].c) : 'transparent';
  }
  function select(e, n) {
    if (e.shiftKey || e.ctrlKey || e.metaKey) {
      app.sel = app.sel.includes(n.id) ? app.sel.filter((i) => i !== n.id) : [...app.sel, n.id];
    } else app.sel = [n.id];
    const f = findNode(app.doc, n.id);
    if (f) app.layer = f.layer.id;
    app.editId = null;
  }
  function startRename(id) { renaming = id; }
  function endRename(e, obj) {
    obj.name = e.currentTarget.value || obj.name;
    renaming = null;
    commit();
  }
  function dStart(e, id) { dragId = id; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', id); }
  function dOver(e, target, isLayer) {
    if (!dragId) return;
    e.preventDefault();
    const r = e.currentTarget.getBoundingClientRect();
    const y = (e.clientY - r.top) / r.height;
    let pos = y < 0.3 ? 'above' : y > 0.7 ? 'below' : 'inside';
    if (isLayer) pos = 'inside';
    if (pos === 'inside' && !isLayer && target.type !== 'group') pos = y < 0.5 ? 'above' : 'below';
    drop = { id: target.id, pos };
  }
  function dDrop(e, target, isLayer) {
    e.preventDefault();
    if (dragId && drop) {
      const pos = drop.pos === 'above' ? 'after' : drop.pos === 'below' ? 'before' : 'inside';
      moveNode(dragId, target.id, pos);
    }
    dragId = null; drop = null;
  }
  function dEnd() { dragId = null; drop = null; }

  function selectAbTab(id) { app.exportAb = id; const ab = app.doc.artboards.find((a) => a.id === id); if (ab) zoomToRect(ab); }
</script>

{#snippet row(n, depth)}
  <div class={["row", { sel: app.sel.includes(n.id), hid: n.visible === false, dropabove: drop && drop.id === n.id && drop.pos === 'above', dropbelow: drop && drop.id === n.id && drop.pos === 'below', dropin: drop && drop.id === n.id && drop.pos === 'inside' }]} style:padding-left="{6 + depth * 14}px" draggable="true" ondragstart={(e) => dStart(e, n.id)} ondragover={(e) => dOver(e, n, false)} ondrop={(e) => dDrop(e, n, false)} ondragend={dEnd} onclick={(e) => select(e, n)} onkeydown={(e) => e.key === 'Enter' && select(e, n)} role="treeitem" aria-selected={app.sel.includes(n.id)} tabindex="-1" data-testid="layer-row">
    {#if n.type === 'group'}
      <button class="tw" onclick={(e) => { e.stopPropagation(); collapsed[n.id] = !collapsed[n.id]; }} aria-label="Toggle group"><span class={[{ rot: !collapsed[n.id] }]}><Icon name="chevronr" size={13} /></span></button>
    {:else}<span class="tw"></span>{/if}
    <span class="thumb" style:background={swatch(n)} style:border-color={strokeCol(n) !== 'transparent' ? strokeCol(n) : '#ffffff40'}>
      {#if n.type === 'group' || n.type === 'text'}<Icon name={TYPE_ICON[n.type]} size={11} sw={2} />{/if}
    </span>
    {#if renaming === n.id}
            <input class="rn" value={n.name} {@attach focusSel} onblur={(e) => endRename(e, n)} onkeydown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); e.stopPropagation(); }} onclick={(e) => e.stopPropagation()} />
    {:else}
      <span class="nm" ondblclick={(e) => { e.stopPropagation(); startRename(n.id); }} role="presentation">{n.name}{n.clip ? ' ◐' : ''}</span>
    {/if}
    <button class={["ic", { on: n.locked }]} onclick={(e) => { e.stopPropagation(); setLocked([n.id], !n.locked); }} aria-label={n.locked ? 'Unlock' : 'Lock'} title={n.locked ? 'Unlock' : 'Lock'}><Icon name={n.locked ? 'lock' : 'unlock'} size={13} /></button>
    <button class={["ic", { off: n.visible === false }]} onclick={(e) => { e.stopPropagation(); setVisible([n.id], n.visible === false); }} aria-label={n.visible === false ? 'Show' : 'Hide'} title={n.visible === false ? 'Show' : 'Hide'}><Icon name={n.visible === false ? 'eyeoff' : 'eye'} size={13} /></button>
  </div>
  {#if n.type === 'group' && !collapsed[n.id]}
    {#each [...n.children].reverse() as c (c.id)}
      {@render row(c, depth + 1)}
    {/each}
  {/if}
{/snippet}

<div class="panel" data-testid="layers-panel">
  <div class="tabs">
    <button class={[{ on: app.rightTab === 'layers' }]} onclick={() => (app.rightTab = 'layers')} data-testid="tab-layers">Layers</button>
    <button class={[{ on: app.rightTab === 'artboards' }]} onclick={() => (app.rightTab = 'artboards')} data-testid="tab-artboards">Artboards <b>{app.doc.artboards.length}</b></button>
    <span class="sp"></span>
    {#if app.rightTab === 'layers'}
      <button class="ic" onclick={addLayer} title="New layer" aria-label="New layer" data-testid="add-layer"><Icon name="plus" size={15} /></button>
    {:else}
      <button class="ic" onclick={() => newArtboardAfter()} title="New artboard" aria-label="New artboard" data-testid="add-artboard"><Icon name="plus" size={15} /></button>
    {/if}
  </div>
  <div class="list" role="tree">
    {#if app.rightTab === 'layers'}
      {#each [...app.doc.layers].reverse() as l (l.id)}
        <div class={["row layer", { active: app.layer === l.id, hid: l.visible === false, dropin: drop && drop.id === l.id }]} onclick={() => (app.layer = l.id)} onkeydown={(e) => e.key === 'Enter' && (app.layer = l.id)} ondragover={(e) => dOver(e, l, true)} ondrop={(e) => dDrop(e, l, true)} role="treeitem" aria-selected={app.layer === l.id} tabindex="-1" data-testid="layer-header">
          <button class="tw" onclick={(e) => { e.stopPropagation(); collapsed[l.id] = !collapsed[l.id]; }} aria-label="Toggle layer"><span class={[{ rot: !collapsed[l.id] }]}><Icon name="chevronr" size={13} /></span></button>
          <span class="lcol" style:background={app.layer === l.id ? '#4aa3ff' : '#35506a'}></span>
          {#if renaming === l.id}
                        <input class="rn" value={l.name} {@attach focusSel} onblur={(e) => endRename(e, l)} onkeydown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); e.stopPropagation(); }} onclick={(e) => e.stopPropagation()} />
          {:else}
            <span class="nm lname" ondblclick={(e) => { e.stopPropagation(); startRename(l.id); }} role="presentation">{l.name}</span>
          {/if}
          <span class="cnt">{l.children.length}</span>
          <button class="ic" onclick={(e) => { e.stopPropagation(); moveLayer(l.id, 1); }} title="Move layer up" aria-label="Move layer up"><span style="transform:rotate(180deg);display:flex"><Icon name="chevron" size={13} /></span></button>
          <button class="ic" onclick={(e) => { e.stopPropagation(); moveLayer(l.id, -1); }} title="Move layer down" aria-label="Move layer down"><Icon name="chevron" size={13} /></button>
          <button class={["ic", { on: l.locked }]} onclick={(e) => { e.stopPropagation(); l.locked = !l.locked; commit(); }} aria-label={l.locked ? 'Unlock layer' : 'Lock layer'}><Icon name={l.locked ? 'lock' : 'unlock'} size={13} /></button>
          <button class={["ic", { off: l.visible === false }]} onclick={(e) => { e.stopPropagation(); l.visible = l.visible === false; commit(); }} aria-label={l.visible === false ? 'Show layer' : 'Hide layer'}><Icon name={l.visible === false ? 'eyeoff' : 'eye'} size={13} /></button>
          <button class="ic" onclick={(e) => { e.stopPropagation(); deleteLayer(l.id); }} aria-label="Delete layer" title="Delete layer"><Icon name="trash" size={13} /></button>
        </div>
        {#if !collapsed[l.id]}
          {#each [...l.children].reverse() as n (n.id)}
            {@render row(n, 1)}
          {/each}
        {/if}
      {/each}
    {:else}
      {#each app.doc.artboards as ab, i (ab.id)}
        <div class={["row ab", { sel: app.exportAb === ab.id }]} onclick={() => selectAbTab(ab.id)} onkeydown={(e) => e.key === 'Enter' && selectAbTab(ab.id)} role="treeitem" aria-selected={app.exportAb === ab.id} tabindex="-1" data-testid="ab-row">
          <span class="abthumb" style:background={ab.bg || 'repeating-conic-gradient(#8a97a5 0 25%, #c9d2db 0 50%) 0 0/8px 8px'} style:aspect-ratio="{ab.w}/{ab.h}"></span>
          {#if renaming === ab.id}
                        <input class="rn" value={ab.name} {@attach focusSel} onblur={(e) => endRename(e, ab)} onkeydown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); e.stopPropagation(); }} onclick={(e) => e.stopPropagation()} />
          {:else}
            <span class="nm" ondblclick={(e) => { e.stopPropagation(); renaming = ab.id; }} role="presentation">{ab.name}<small>{Math.round(ab.w)}×{Math.round(ab.h)}</small></span>
          {/if}
          <button class="ic" onclick={(e) => { e.stopPropagation(); duplicateArtboard(ab.id); }} title="Duplicate artboard with its content" aria-label="Duplicate artboard"><Icon name="group" size={13} /></button>
          <button class="ic" onclick={(e) => { e.stopPropagation(); deleteArtboard(ab.id); }} title="Delete artboard" aria-label="Delete artboard"><Icon name="trash" size={13} /></button>
        </div>
      {/each}
      <p class="hint">Click an artboard to zoom to it. Drag its title on the canvas to move it with its artwork. Use the Artboard tool (B) to draw new ones.</p>
    {/if}
  </div>
</div>

<style>
  .panel { display: flex; flex-direction: column; height: 100%; min-height: 0; }
  .tabs { display: flex; align-items: center; gap: 2px; padding: 6px 8px 0; border-bottom: 1px solid #22364a; }
  .tabs > button:not(.ic) { background: none; border: 0; border-bottom: 2px solid transparent; color: #8aa3ba; font: 700 11px Inter, sans-serif; letter-spacing: .05em; text-transform: uppercase; padding: 6px 8px; cursor: pointer; }
  .tabs > button.on { color: #fff; border-bottom-color: #4aa3ff; }
  .tabs b { font-weight: 600; opacity: .55; }
  .sp { flex: 1; }
  .list { flex: 1; overflow: auto; padding: 4px 0 20px; }
  .row { display: flex; align-items: center; gap: 4px; height: 26px; padding-right: 6px; font: 500 12px Inter, sans-serif; color: #c9dcee; cursor: default; position: relative; border-top: 2px solid transparent; border-bottom: 2px solid transparent; box-sizing: border-box; }
  .row:hover { background: #15283a; }
  .row.sel { background: #214a73; color: #fff; }
  .row.hid { opacity: .5; }
  .row.layer { background: #0f1b28; font-weight: 600; border-top: 1px solid #1d3043; }
  .row.layer.active { background: #14283c; }
  .row.dropabove { border-top-color: #ff9a3c; }
  .row.dropbelow { border-bottom-color: #ff9a3c; }
  .row.dropin { outline: 2px solid #ff9a3c; outline-offset: -2px; }
  .tw { width: 14px; height: 18px; background: none; border: 0; color: #7f97ad; padding: 0; display: grid; place-items: center; cursor: pointer; }
  .tw span { display: flex; transition: transform .12s; }
  .tw span.rot { transform: rotate(90deg); }
  .thumb { width: 16px; height: 16px; border-radius: 4px; border: 1.5px solid; display: grid; place-items: center; color: #b4c9dc; flex: none; }
  .lcol { width: 4px; height: 16px; border-radius: 2px; }
  .nm { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .nm small { margin-left: 6px; opacity: .5; font-size: 10px; }
  .lname { font-weight: 700; }
  .cnt { font: 500 10px Inter, sans-serif; color: #6f869b; margin-right: 2px; }
  .ic { width: 20px; height: 20px; display: grid; place-items: center; background: none; border: 0; border-radius: 5px; color: #7f97ad; cursor: pointer; padding: 0; flex: none; }
  .ic:hover { background: #ffffff18; color: #fff; }
  .ic.on { color: #ff9a3c; }
  .ic.off { color: #566a7d; }
  .rn { flex: 1; min-width: 0; background: #0a131d; color: #fff; border: 1px solid #4aa3ff; border-radius: 4px; padding: 2px 5px; font: 500 12px Inter, sans-serif; }
  .ab { height: 40px; padding-left: 10px; gap: 8px; }
  .abthumb { height: 22px; max-width: 40px; border-radius: 3px; border: 1px solid #ffffff44; flex: none; }
  .hint { color: #6f869b; font: 400 11.5px/1.5 Inter, sans-serif; margin: 12px 14px; }
</style>
