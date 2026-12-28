<script>
  import { app } from '../lib/app.svelte.js';
  import { byId } from '../lib/sketchgeom.js';
  import ExprInput from './ExprInput.svelte';
  import Icon from './Icon.svelte';

  let density = $state(7.85);
  const f = $derived(app.selected);
  const st = $derived(f ? app.statusOf(f.id) : null);
  const sketches = $derived(app.features.filter((x) => x.type === 'sketch'));
  const geoFeats = $derived(app.features.filter((x) => x.type === 'extrude' || x.type === 'revolve'));
  const bodies = $derived((app.resultRev, app.result ? app.result.bodies : []));
  const info = $derived(f && f.sketch ? app.sketchInfo(f.sketch) : null);
  const axes = $derived.by(() => {
    if (!f || f.type !== 'revolve') return [];
    const sk = app.featureById(f.sketch);
    if (!sk) return [];
    return sk.entities.filter((e) => e.type === 'line').map((e) => ({ id: e.id, label: e.id === 'AX' ? 'Horizontal axis (X)' : e.id === 'AY' ? 'Vertical axis (Y)' : 'Line ' + e.id }));
  });

  const set = (key, val) => app.edit(f.id + ':' + key, () => { f[key] = val; });
  const setNow = (key, val) => app.commit(() => { f[key] = val; });
  const fmt = (v) => (Math.round(v * 100) / 100).toLocaleString();

  function toggleRegion(id) {
    const all = info ? info.regions.map((r) => r.id) : [];
    let cur = f.regions === 'all' || !Array.isArray(f.regions) ? all.slice() : f.regions.slice();
    cur = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
    app.commit(() => { f.regions = cur.length === all.length ? 'all' : cur; });
  }
  const regionOn = (id) => f.regions === 'all' || (Array.isArray(f.regions) && f.regions.includes(id));
  const dirs = ['X', 'Y', 'Z', '-X', '-Y', '-Z'];
</script>

{#snippet expr(key, label, suffix = '')}
  <div class="row"><label for={'p-' + key}>{label}</label><ExprInput id={'p-' + key} value={f[key]} {suffix} {label} oninput={(v) => set(key, v)} /></div>
{/snippet}
{#snippet sel(key, label, options)}
  <div class="row"><label for={'p-' + key}>{label}</label>
    <select id={'p-' + key} value={f[key]} onchange={(e) => setNow(key, e.currentTarget.value)}>
      {#each options as o}<option value={o[0]}>{o[1]}</option>{/each}
    </select></div>
{/snippet}
{#snippet chk(key, label)}
  <div class="row"><label for={'p-' + key}>{label}</label><input id={'p-' + key} type="checkbox" checked={!!f[key]} onchange={(e) => setNow(key, e.currentTarget.checked)} /></div>
{/snippet}

<div class="props" data-testid="properties">
  {#if !f}
    <h3>Model</h3>
    {#if app.stats && bodies.length}
      <div class="stat"><span>Bodies</span><b>{bodies.length}</b></div>
      <div class="stat"><span>Volume</span><b>{fmt(app.stats.vol / 1000)} cm³</b></div>
      <div class="stat"><span>Surface area</span><b>{fmt(app.stats.area / 100)} cm²</b></div>
      <div class="stat"><span>Size X×Y×Z</span><b>{fmt(app.stats.max[0] - app.stats.min[0])} × {fmt(app.stats.max[1] - app.stats.min[1])} × {fmt(app.stats.max[2] - app.stats.min[2])} mm</b></div>
      <div class="row"><label for="dens">Density g/cm³</label><input id="dens" type="number" step="0.01" bind:value={density} /></div>
      <div class="stat"><span>Mass</span><b>{fmt((app.stats.vol / 1000) * density)} g</b></div>
      <h4>Bodies</h4>
      {#each bodies as b}
        <div class="body"><i style="background:{b.color}"></i><span>{b.name || b.id}</span><em>{fmt(b.m.volume() / 1000)} cm³</em></div>
      {/each}
    {:else}
      <p class="muted">No solid yet. Create a sketch on a plane, draw a closed profile, then Extrude it. Or open a demo from the Demos menu.</p>
    {/if}
    <p class="muted small">Select a feature in the tree to edit its parameters. Values accept expressions and parameter names, e.g. <code>width/2 + 3</code>.</p>
  {:else}
    <div class="head">
      <h3>{f.name}</h3>
      <span class="type">{f.type}</span>
    </div>
    {#if st && (st.state === 'error' || st.state === 'warn')}
      <div class="msg {st.state}" role="alert">{st.state === 'error' ? '✖' : '⚠'} {st.msg}</div>
    {/if}
    <div class="row"><label for="p-name">Name</label><input id="p-name" value={f.name} oninput={(e) => app.rename(f.id, e.currentTarget.value)} /></div>

    {#if f.type === 'sketch'}
      <div class="stat"><span>Plane</span><b>{f.plane.kind === 'std' ? { XY: 'Top (XY)', XZ: 'Front (XZ)', YZ: 'Right (YZ)' }[f.plane.name] : 'Face-based'}</b></div>
      {@render expr2('plane-offset', 'Offset', f.plane.offset ?? '0', (v) => app.edit(f.id + ':off', () => { f.plane.offset = v; }))}
      <div class="stat"><span>Entities</span><b>{f.entities.filter((e) => !e.ref).length}</b></div>
      <div class="stat"><span>Constraints</span><b>{f.constraints.length}</b></div>
      <div class="btns">
        <button class="primary" onclick={() => app.enterSketch(f.id)}><Icon name="sketch" size={15} /> Edit sketch</button>
        <button onclick={() => app.exportSketch('svg')}>SVG</button>
        <button onclick={() => app.exportSketch('dxf')}>DXF</button>
      </div>
    {:else if f.type === 'extrude'}
      {@render sel('sketch', 'Profile', sketches.map((s) => [s.id, s.name]))}
      {#if info && info.regions.length > 1}
        <div class="row top"><span class="lbl">Regions</span>
          <div class="regions">
            {#each info.regions as r}
              <label class="rg"><input type="checkbox" checked={regionOn(r.id)} onchange={() => toggleRegion(r.id)} /> #{r.id + 1} · {fmt(r.area)} mm²</label>
            {/each}
          </div></div>
      {/if}
      {@render sel('op', 'Operation', [['new', 'New body'], ['join', 'Join'], ['cut', 'Cut'], ['intersect', 'Intersect']])}
      {@render sel('mode', 'Extent', [['one', 'One side'], ['sym', 'Symmetric'], ['two', 'Two sides'], ['through', 'Through all']])}
      {#if f.mode !== 'through'}{@render expr('dist', f.mode === 'sym' ? 'Total length' : 'Distance', ' mm')}{/if}
      {#if f.mode === 'two'}{@render expr('dist2', 'Distance 2', ' mm')}{/if}
      {@render chk('reverse', 'Reverse')}
      {#if f.mode !== 'through'}{@render expr('taper', 'Draft angle', '°')}{/if}
      {@render sel('target', 'Applies to', [['all', 'All bodies'], ...bodies.map((b) => [b.id, b.name || b.id])])}
    {:else if f.type === 'revolve'}
      {@render sel('sketch', 'Profile', sketches.map((s) => [s.id, s.name]))}
      {@render sel('axis', 'Axis', axes.map((a) => [a.id, a.label]))}
      {@render sel('op', 'Operation', [['new', 'New body'], ['join', 'Join'], ['cut', 'Cut'], ['intersect', 'Intersect']])}
      {@render expr('angle', 'Angle', '°')}
      {@render chk('reverse', 'Reverse')}
      {@render sel('target', 'Applies to', [['all', 'All bodies'], ...bodies.map((b) => [b.id, b.name || b.id])])}
    {:else if f.type === 'fillet'}
      {@render sel('mode', 'Type', [['fillet', 'Fillet (round)'], ['chamfer', 'Chamfer']])}
      {@render expr('size', f.mode === 'chamfer' ? 'Distance' : 'Radius', ' mm')}
      {@render sel('target', 'Body', [['all', 'All bodies'], ...bodies.map((b) => [b.id, b.name || b.id])])}
      <div class="stat"><span>Edges selected</span><b>{f.edges.length}</b></div>
      <div class="btns">
        <button class="primary" onclick={() => app.beginEdgePick(f.id)}>Pick edges</button>
        <button onclick={() => app.commit(() => { f.edges = []; })}>Clear</button>
      </div>
      <p class="muted small">Edges are remembered by position, so they follow the model when parameters change. Works on edges between flat or smoothly curved faces; convex edges are rounded off, concave edges get a filler.</p>
    {:else if f.type === 'pattern'}
      {@render sel('source', 'Feature to repeat', geoFeats.map((s) => [s.id, s.name]))}
      {@render sel('kind', 'Type', [['linear', 'Linear'], ['circular', 'Circular']])}
      {@render expr('count', 'Count')}
      {#if f.kind === 'linear'}
        {@render sel('dir', 'Direction', dirs.map((d) => [d, d]))}
        {@render expr('spacing', 'Spacing', ' mm')}
        {@render expr('count2', 'Count (2nd dir)')}
        {@render sel('dir2', 'Direction 2', dirs.map((d) => [d, d]))}
        {@render expr('spacing2', 'Spacing 2', ' mm')}
      {:else}
        {@render sel('dir', 'Axis', dirs.map((d) => [d, d]))}
        {@render expr('angle', 'Total angle', '°')}
        {@render expr('cx', 'Axis point X')}
        {@render expr('cy', 'Axis point Y')}
        {@render expr('cz', 'Axis point Z')}
      {/if}
    {:else if f.type === 'mirror'}
      {@render sel('source', 'Mirror', [['body', 'Whole body'], ...geoFeats.map((s) => [s.id, 'Feature: ' + s.name])])}
      {@render sel('plane', 'Plane', [['XY', 'XY (Top)'], ['XZ', 'XZ (Front)'], ['YZ', 'YZ (Right)']])}
      {@render expr('offset', 'Plane offset', ' mm')}
      {#if f.source === 'body'}{@render sel('target', 'Body', [['all', 'All bodies'], ...bodies.map((b) => [b.id, b.name || b.id])])}{/if}
    {:else if f.type === 'move'}
      {@render sel('target', 'Body', [['all', 'All bodies'], ...bodies.map((b) => [b.id, b.name || b.id])])}
      {@render expr('tx', 'Move X', ' mm')}{@render expr('ty', 'Move Y', ' mm')}{@render expr('tz', 'Move Z', ' mm')}
      {@render expr('rx', 'Rotate X', '°')}{@render expr('ry', 'Rotate Y', '°')}{@render expr('rz', 'Rotate Z', '°')}
    {/if}
    <div class="btns end">
      <button onclick={() => app.toggleSuppress(f.id)}>{f.suppressed ? 'Unsuppress' : 'Suppress'}</button>
      <button class="danger" onclick={() => app.deleteFeature(f.id)}><Icon name="trash" size={14} /> Delete</button>
    </div>
  {/if}
</div>

{#snippet expr2(key, label, val, handler)}
  <div class="row"><label for={'p-' + key}>{label}</label><ExprInput id={'p-' + key} value={val} suffix=" mm" {label} oninput={handler} /></div>
{/snippet}

<style>
  .props { padding: 12px 14px 24px; overflow: auto; height: 100%; }
  h3 { margin: 0 0 8px; font-size: 15px; }
  h4 { margin: 14px 0 6px; font-size: 12px; text-transform: uppercase; letter-spacing: .08em; color: var(--muted); }
  .head { display: flex; align-items: baseline; justify-content: space-between; }
  .type { font-size: 11px; text-transform: uppercase; letter-spacing: .1em; color: var(--accent); }
  .row { display: grid; grid-template-columns: 104px 1fr; align-items: center; gap: 8px; margin: 7px 0; }
  .row.top { align-items: start; }
  label, .lbl { font-size: 12px; color: var(--muted); }
  input:not([type='checkbox']), select { background: var(--field); border: 1px solid var(--line); border-radius: 5px; color: var(--text); padding: 5px 7px; font-size: 13px; min-width: 0; width: 100%; box-sizing: border-box; }
  input:focus, select:focus { outline: none; border-color: var(--accent); }
  .stat { display: flex; justify-content: space-between; font-size: 12.5px; padding: 4px 0; border-bottom: 1px dashed #ffffff12; gap: 10px; }
  .stat span { color: var(--muted); }
  .stat b { font-weight: 600; text-align: right; }
  .btns { display: flex; gap: 8px; margin: 12px 0 4px; flex-wrap: wrap; }
  .btns.end { margin-top: 22px; padding-top: 12px; border-top: 1px solid var(--line); }
  .msg { padding: 7px 9px; border-radius: 6px; font-size: 12.5px; margin: 6px 0 10px; }
  .msg.error { background: #4a1d22; border: 1px solid #a1424a; color: #ffc9cd; }
  .msg.warn { background: #473a17; border: 1px solid #9a7d2c; color: #ffe29a; }
  .muted { color: var(--muted); font-size: 13px; line-height: 1.5; }
  .small { font-size: 12px; }
  code { background: var(--field); padding: 1px 5px; border-radius: 4px; color: var(--accent2); }
  .regions { display: flex; flex-direction: column; gap: 4px; }
  .rg { display: flex; gap: 6px; align-items: center; font-size: 12px; color: var(--text); }
  .body { display: grid; grid-template-columns: 14px 1fr auto; gap: 8px; align-items: center; font-size: 13px; padding: 3px 0; }
  .body i { width: 12px; height: 12px; border-radius: 3px; display: block; }
  .body em { color: var(--muted); font-style: normal; font-size: 12px; }
</style>
