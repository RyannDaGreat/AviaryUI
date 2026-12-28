<script>
  import {
    app, selNodes, selBounds, setSelBounds, setFill, setStroke, setProp, commit, rotateSel, flipSel, topSelected,
  } from '../lib/store.svelte.js';
  import { ACTIONS } from '../lib/actions.js';
  import { FONT_LIST } from '../lib/fontlist.js';
  import { ARROWS } from '../lib/render.js';
  import { mkStroke } from '../lib/model.js';
  import { clone } from '../lib/util.js';
  import PaintEditor from './PaintEditor.svelte';
  import ColorPicker from './ColorPicker.svelte';
  import Num from './Num.svelte';
  import Icon from './Icon.svelte';

  const nodes = $derived(selNodes());
  const n = $derived(nodes[0] || null);
  const b = $derived(nodes.length ? selBounds() : null);
  const kind = $derived(!n ? 'none' : nodes.length > 1 ? 'multi' : n.type);
  const isShape = $derived(n && ['rect', 'ellipse', 'polygon', 'star'].includes(n.type));
  const hasText = $derived(nodes.some((x) => x.type === 'text'));
  const paintable = $derived(nodes.some((x) => x.type !== 'group') || nodes.some((x) => x.type === 'group'));
  let lockAR = $state(false);
  let abColorOpen = $state(false);

  function setB(k, v) {
    if (!b) return;
    const patch = { [k]: v };
    if (lockAR && (k === 'w' || k === 'h') && b.w && b.h) {
      if (k === 'w') patch.h = (v * b.h) / b.w; else patch.w = (v * b.w) / b.h;
    }
    setSelBounds(patch);
  }
  const rotVal = $derived(isShape || n?.type === 'text' ? Math.round(((n.rot || 0) % 360) * 100) / 100 : 0);
  function setRot(v) {
    const cur = isShape || n?.type === 'text' ? n.rot || 0 : 0;
    rotateSel(v - cur);
  }
  function live(fn) { fn(); }
  const stroke = $derived(n && n.type !== 'group' ? n.stroke : (n && n.type === 'group' ? firstStroke(n) : null));
  function firstStroke(g) {
    for (const c of g.children) { if (c.type === 'group') { const s = firstStroke(c); if (s) return s; } else if (c.stroke) return c.stroke; }
    return null;
  }
  function firstFill(g) {
    for (const c of g.children) { if (c.type === 'group') { const s = firstFill(c); if (s !== undefined) return s; } else return c.fill; }
    return null;
  }
  const fillPaint = $derived(n ? (n.type === 'group' ? firstFill(n) : n.fill) : app.cur.fill);
  function strokeProp(k, v, liveFlag = false) { setStroke({ [k]: v }, liveFlag); }
  const DASHES = [
    ['Solid', []],
    ['Dashed', [10, 6]],
    ['Long dash', [18, 8]],
    ['Dotted', [0.1, 5]],
    ['Dash-dot', [12, 5, 2, 5]],
    ['Fine', [4, 3]],
  ];
  const dashKey = $derived(stroke ? JSON.stringify(stroke.dash || []) : '[]');
  function setDash(e) {
    const idx = +e.currentTarget.value;
    const d = DASHES[idx][1];
    const patch = { dash: d };
    if (idx === 3) patch.cap = 'round';
    setStroke(patch);
  }
  const dashPresetIdx = $derived(DASHES.findIndex(([, d]) => JSON.stringify(d) === dashKey));
  let customDash = $state('');
  $effect(() => { customDash = stroke && stroke.dash ? stroke.dash.join(' ') : ''; });
  function dashText(e) {
    const arr = e.currentTarget.value.split(/[\s,]+/).map(Number).filter((x) => !Number.isNaN(x) && x >= 0);
    setStroke({ dash: arr });
  }
  const opacityPct = $derived(n ? Math.round((n.opacity ?? 1) * 100) : 100);
  const BLENDS = ['normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn', 'hard-light', 'soft-light', 'difference', 'exclusion'];
  function toggleShadow(on) {
    for (const x of nodes) x.shadow = on ? { dx: 0, dy: 6, b: 14, c: '#000000', a: 0.35 } : null;
    commit();
  }
  function shadowProp(k, v, liveFlag) {
    for (const x of nodes) if (x.shadow) x.shadow[k] = v;
    if (!liveFlag) commit();
  }
  const arrowName = { none: 'None', arrow: 'Arrow', open: 'Open arrow', circle: 'Circle', square: 'Square', diamond: 'Diamond', bar: 'Bar' };

  // document / artboard
  const ab = $derived(app.doc.artboards.find((a) => a.id === app.exportAb) || app.doc.artboards[0]);
  function abProp(k, v) { ab[k] = v; commit(); }
  const textNode = $derived(nodes.find((x) => x.type === 'text'));
  function textProp(k, v, liveFlag = false) {
    for (const x of nodes) if (x.type === 'text') x[k] = v;
    if (!liveFlag) commit();
  }
  function shapeProp(k, v, liveFlag = false) {
    for (const x of nodes) if (k in x || (k === 'r' && x.type === 'rect') || (k === 'sides' && x.type === 'polygon') || (k === 'points' && x.type === 'star') || (k === 'inner' && x.type === 'star')) x[k] = v;
    if (!liveFlag) commit();
  }
</script>

<div class="insp" data-testid="inspector">
  {#if !n}
    <section>
      <h4>Artboard</h4>
      <div class="r2"><input class="txt" value={ab.name} onchange={(e) => abProp('name', e.currentTarget.value)} aria-label="Artboard name" data-testid="ab-name" /></div>
      <div class="grid4">
        <Num label="X" value={ab.x} width={70} onchange={(v) => abProp('x', v)} />
        <Num label="Y" value={ab.y} width={70} onchange={(v) => abProp('y', v)} />
        <Num label="W" value={ab.w} width={70} min={1} onchange={(v) => abProp('w', v)} />
        <Num label="H" value={ab.h} width={70} min={1} onchange={(v) => abProp('h', v)} />
      </div>
      <div class="row">
        <span class="lbl">Background</span>
        <button class="swatch" style:background={ab.bg || 'transparent'} onclick={() => (abColorOpen = !abColorOpen)} aria-label="Artboard background"></button>
        <button class="chip" onclick={() => abProp('bg', ab.bg ? null : '#ffffff')}>{ab.bg ? 'Transparent' : 'Solid'}</button>
      </div>
      {#if abColorOpen && ab.bg}<ColorPicker color={ab.bg} showAlpha={false} onchange={(c, a, liveF) => { ab.bg = c; if (!liveF) commit(); }} />{/if}
    </section>
    <section>
      <h4>New object style</h4>
      <PaintEditor label="Fill" paint={app.cur.fill} onchange={(p) => { app.cur.fill = p; }} />
      <div class="row">
        <span class="lbl">Stroke</span>
        <button class="chip" onclick={() => { app.cur.stroke = app.cur.stroke ? null : mkStroke('#14202b', 2, { cap: 'round', join: 'round' }); }}>{app.cur.stroke ? 'Remove' : 'Add'}</button>
        {#if app.cur.stroke}<Num label="W" width={64} min={0} value={app.cur.stroke.w} onchange={(v) => { app.cur.stroke.w = v; }} />{/if}
      </div>
      {#if app.cur.stroke}<PaintEditor label="Stroke colour" paint={app.cur.stroke.paint} onchange={(p) => { if (p) app.cur.stroke.paint = p; }} />{/if}
    </section>
    <section>
      <h4>Snapping & Grid</h4>
      <label class="chk"><input type="checkbox" checked={app.opts.smartGuides} onchange={(e) => (app.opts.smartGuides = e.currentTarget.checked)} /> Smart guides</label>
      <label class="chk"><input type="checkbox" checked={app.opts.showGrid} onchange={(e) => (app.opts.showGrid = e.currentTarget.checked)} /> Show grid</label>
      <label class="chk"><input type="checkbox" checked={app.opts.snapGrid} onchange={(e) => (app.opts.snapGrid = e.currentTarget.checked)} /> Snap to grid</label>
      <div class="row"><span class="lbl">Grid size</span><Num width={70} min={1} value={app.opts.gridSize} onchange={(v) => (app.opts.gridSize = v)} /></div>
    </section>
    <p class="tip-p">Select an object to edit its appearance. Double-click shapes to edit nodes; hold <kbd>Space</kbd> to pan.</p>
  {:else}
    <section>
      <div class="titleline">
        <input class="txt name" value={n.name} onchange={(e) => { n.name = e.currentTarget.value; commit(); }} aria-label="Object name" disabled={nodes.length > 1} />
        <span class="kind">{nodes.length > 1 ? nodes.length + ' objects' : n.type}</span>
      </div>
      <h4>Transform</h4>
      <div class="grid4">
        <Num label="X" value={b?.x} width={70} onchange={(v) => setB('x', v)} />
        <Num label="Y" value={b?.y} width={70} onchange={(v) => setB('y', v)} />
        <Num label="W" value={b?.w} width={70} min={0.01} onchange={(v) => setB('w', v)} />
        <Num label="H" value={b?.h} width={70} min={0.01} onchange={(v) => setB('h', v)} />
      </div>
      <div class="row">
        <Num label="∠" value={rotVal} width={74} onchange={(v) => setRot(v)} unit="°" />
        <button class={["ib", { on: lockAR }]} onclick={() => (lockAR = !lockAR)} title="Lock aspect ratio" aria-label="Lock aspect ratio"><Icon name={lockAR ? 'lock' : 'unlock'} size={15} /></button>
        <button class="ib" onclick={() => flipSel('h')} title="Flip horizontal" aria-label="Flip horizontal"><Icon name="flipH" size={15} /></button>
        <button class="ib" onclick={() => flipSel('v')} title="Flip vertical" aria-label="Flip vertical"><Icon name="flipV" size={15} /></button>
      </div>
      {#if isShape}
        <div class="row">
          {#if n.type === 'rect'}<Num label="Radius" value={n.r || 0} width={96} min={0} onchange={(v) => shapeProp('r', v)} />{/if}
          {#if n.type === 'polygon'}<Num label="Sides" value={n.sides} width={90} min={3} max={60} digits={0} onchange={(v) => shapeProp('sides', Math.round(v))} />{/if}
          {#if n.type === 'star'}
            <Num label="Points" value={n.points} width={92} min={3} max={60} digits={0} onchange={(v) => shapeProp('points', Math.round(v))} />
            <Num label="Inner" value={n.inner} width={86} min={0.05} max={0.95} step={0.05} onchange={(v) => shapeProp('inner', v)} />
          {/if}
        </div>
      {/if}
    </section>

    <section>
      <h4>Appearance</h4>
      <div class="row">
        <span class="lbl">Opacity</span>
        <input type="range" min="0" max="100" value={opacityPct} oninput={(e) => setProp('opacity', +e.currentTarget.value / 100, true)} onchange={() => commit()} aria-label="Opacity" data-testid="opacity" />
        <span class="val">{opacityPct}%</span>
      </div>
      <div class="row">
        <span class="lbl">Blend</span>
        <select value={n.blend || 'normal'} onchange={(e) => setProp('blend', e.currentTarget.value)} aria-label="Blend mode">
          {#each BLENDS as m}<option value={m}>{m}</option>{/each}
        </select>
      </div>
    </section>

    {#if hasText}
      <section>
        <h4>Type</h4>
        <div class="row">
          <select value={textNode.font} onchange={(e) => textProp('font', e.currentTarget.value)} aria-label="Font" data-testid="font-select" style="flex:1">
            {#each FONT_LIST as f}<option value={f.family} style:font-family={f.family}>{f.family}</option>{/each}
          </select>
        </div>
        <div class="row">
          <Num label="Size" value={textNode.size} width={84} min={1} onchange={(v) => textProp('size', v)} />
          <select value={textNode.weight} onchange={(e) => textProp('weight', +e.currentTarget.value)} aria-label="Weight">
            <option value={400}>Regular</option><option value={700}>Bold</option>
          </select>
          <button class={["ib", { on: textNode.italic }]} onclick={() => textProp('italic', !textNode.italic)} title="Italic" aria-label="Italic"><i style="font-family:serif;font-weight:700">I</i></button>
        </div>
        <div class="row">
          {#each ['left', 'center', 'right'] as a}
            <button class={["ib", { on: textNode.align === a }]} onclick={() => textProp('align', a)} aria-label={'Align ' + a} title={'Align ' + a}><Icon name={a === 'left' ? 'alignL' : a === 'center' ? 'alignC' : 'alignR'} size={15} /></button>
          {/each}
          <Num label="Track" value={textNode.ls || 0} width={84} step={0.5} onchange={(v) => textProp('ls', v)} />
          <Num label="Lead" value={textNode.lh} width={76} step={0.05} min={0.5} onchange={(v) => textProp('lh', v)} />
        </div>
        {#if textNode.tpath}
          <div class="row">
            <span class="lbl">Path offset</span>
            <input type="range" min="0" max="100" value={Math.round((textNode.offset || 0) * 100)} oninput={(e) => textProp('offset', +e.currentTarget.value / 100, true)} onchange={() => commit()} aria-label="Offset along path" />
          </div>
        {/if}
      </section>
    {/if}

    <section>
      <h4>Fill</h4>
      <PaintEditor label="Fill" paint={fillPaint} lastColor={app.cur.fill?.c || '#4aa3ff'} onchange={(p, lv) => setFill(p, lv)} />
    </section>

    <section data-testid="stroke-section">
      <h4>Stroke</h4>
      {#if !stroke}
        <button class="chip wide" onclick={() => setStroke({ paint: { t: 'solid', c: '#14202b', a: 1 }, w: 2 })} data-testid="add-stroke">+ Add stroke</button>
      {:else}
        <PaintEditor label="Stroke" paint={stroke.paint} onchange={(p, lv) => { if (p === null) setStroke(null); else setStroke({ paint: p }, lv); }} />
        <div class="row">
          <Num label="Width" value={stroke.w} width={96} min={0} step={0.5} onchange={(v, lv) => strokeProp('w', v, lv)} />
          <Num label="Miter" value={stroke.miter ?? 4} width={80} min={1} onchange={(v) => strokeProp('miter', v)} />
        </div>
        <div class="row">
          <span class="lbl">Cap</span>
          <div class="seg" data-testid="cap-seg">
            {#each ['butt', 'round', 'square'] as c}<button class={[{ on: stroke.cap === c }]} onclick={() => strokeProp('cap', c)} title={c + ' cap'} aria-label={c + ' cap'}>{c}</button>{/each}
          </div>
        </div>
        <div class="row">
          <span class="lbl">Join</span>
          <div class="seg" data-testid="join-seg">
            {#each ['miter', 'round', 'bevel'] as c}<button class={[{ on: stroke.join === c }]} onclick={() => strokeProp('join', c)} title={c + ' join'} aria-label={c + ' join'}>{c}</button>{/each}
          </div>
        </div>
        <div class="row">
          <span class="lbl">Dash</span>
          <select value={dashPresetIdx} onchange={setDash} aria-label="Dash preset" data-testid="dash-select">
            {#each DASHES as d, i}<option value={i}>{d[0]}</option>{/each}
            {#if dashPresetIdx < 0}<option value={-1}>Custom</option>{/if}
          </select>
          <input class="txt dash" value={customDash} onchange={dashText} placeholder="8 4" aria-label="Custom dash array" />
        </div>
        <div class="row">
          <span class="lbl">Start</span>
          <select value={stroke.start || 'none'} onchange={(e) => strokeProp('start', e.currentTarget.value)} aria-label="Start arrowhead" data-testid="arrow-start">
            {#each ARROWS as a}<option value={a}>{arrowName[a]}</option>{/each}
          </select>
          <span class="lbl">End</span>
          <select value={stroke.end || 'none'} onchange={(e) => strokeProp('end', e.currentTarget.value)} aria-label="End arrowhead" data-testid="arrow-end">
            {#each ARROWS as a}<option value={a}>{arrowName[a]}</option>{/each}
          </select>
        </div>
        {#if (stroke.start && stroke.start !== 'none') || (stroke.end && stroke.end !== 'none')}
          <div class="row"><Num label="Arrow scale" value={stroke.as || 1} width={120} step={0.1} min={0.3} onchange={(v) => strokeProp('as', v)} /></div>
        {/if}
        <button class="chip" onclick={() => setStroke(null)}>Remove stroke</button>
      {/if}
    </section>

    <section>
      <h4>Effects</h4>
      <label class="chk"><input type="checkbox" checked={!!n.shadow} onchange={(e) => toggleShadow(e.currentTarget.checked)} data-testid="shadow-toggle" /> Drop shadow</label>
      {#if n.shadow}
        <div class="row">
          <Num label="X" value={n.shadow.dx} width={62} onchange={(v) => shadowProp('dx', v)} />
          <Num label="Y" value={n.shadow.dy} width={62} onchange={(v) => shadowProp('dy', v)} />
          <Num label="Blur" value={n.shadow.b} width={78} min={0} onchange={(v) => shadowProp('b', v)} />
        </div>
        <div class="row"><span class="lbl">Opacity</span><input type="range" min="0" max="100" value={Math.round(n.shadow.a * 100)} oninput={(e) => shadowProp('a', +e.currentTarget.value / 100, true)} onchange={() => commit()} aria-label="Shadow opacity" /></div>
      {/if}
      <div class="row"><span class="lbl">Blur</span><input type="range" min="0" max="40" value={n.blur || 0} oninput={(e) => setProp('blur', +e.currentTarget.value, true)} onchange={() => commit()} aria-label="Blur" data-testid="blur" /><span class="val">{n.blur || 0}</span></div>
    </section>

    <section>
      <h4>Pathfinder</h4>
      <div class="pf">
        {#each [['path.unite', 'union'], ['path.subtract', 'subtract'], ['path.intersect', 'intersect'], ['path.exclude', 'exclude']] as [id, ic]}
          <button class="ib big" disabled={app.sel.length < 2} onclick={() => ACTIONS[id].run()} title={ACTIONS[id].label} aria-label={ACTIONS[id].label} data-testid={id}><Icon name={ic} size={18} /></button>
        {/each}
      </div>
    </section>
  {/if}
</div>

<style>
  .insp { padding: 4px 12px 24px; color: #d3e3f2; font: 500 12px Inter, system-ui, sans-serif; }
  section { padding: 10px 0 8px; border-bottom: 1px solid #1f3042; }
  h4 { margin: 0 0 8px; font: 700 10px Inter, sans-serif; letter-spacing: .09em; text-transform: uppercase; color: #6f90ad; }
  .grid4 { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  .row { display: flex; align-items: center; gap: 6px; margin-top: 7px; flex-wrap: wrap; }
  .r2 { margin-bottom: 7px; }
  .lbl { font: 600 11px Inter, sans-serif; color: #8aa3ba; min-width: 38px; }
  .val { font: 500 11px Inter, sans-serif; color: #8aa3ba; min-width: 32px; text-align: right; }
  .txt { background: #0a131d; border: 1px solid #25394d; color: #e2eefa; border-radius: 6px; padding: 4px 8px; font: 500 12px Inter, sans-serif; min-width: 0; width: 100%; box-sizing: border-box; }
  .txt.dash { width: 70px; }
  .txt:focus { border-color: #4aa3ff; outline: none; }
  .titleline { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
  .name { font-weight: 600; }
  .kind { font: 600 10px Inter, sans-serif; color: #5ad1ff; text-transform: uppercase; letter-spacing: .08em; white-space: nowrap; }
  select { background: #0a131d; border: 1px solid #25394d; color: #e2eefa; border-radius: 6px; padding: 4px 6px; font: 500 12px Inter, sans-serif; max-width: 130px; }
  input[type='range'] { flex: 1; min-width: 60px; accent-color: #4aa3ff; }
  .ib { width: 28px; height: 26px; display: grid; place-items: center; background: #12202e; border: 1px solid #25394d; border-radius: 6px; color: #c4d8ea; cursor: pointer; padding: 0; }
  .ib:hover:not(:disabled) { background: #1c3349; }
  .ib.on { background: #2b5b8a; border-color: #4aa3ff; color: #fff; }
  .ib.big { width: 46px; height: 34px; }
  .ib:disabled { opacity: .35; cursor: default; }
  .pf { display: flex; gap: 6px; }
  .chip { background: #14283b; border: 1px solid #2a4157; color: #c9dcee; border-radius: 7px; padding: 5px 10px; font: 600 11px Inter, sans-serif; cursor: pointer; margin-top: 6px; }
  .chip:hover { background: #1c3a55; }
  .chip.wide { width: 100%; }
  .seg { display: flex; background: #0a131d; border: 1px solid #25394d; border-radius: 7px; padding: 2px; gap: 2px; }
  .seg button { background: none; border: 0; color: #9db2c6; font: 600 11px Inter, sans-serif; padding: 3px 8px; border-radius: 5px; cursor: pointer; text-transform: capitalize; }
  .seg button.on { background: #2b5b8a; color: #fff; }
  .swatch { width: 28px; height: 22px; border-radius: 6px; border: 1.5px solid #ffffff55; cursor: pointer; padding: 0; }
  .chk { display: flex; align-items: center; gap: 8px; margin: 5px 0; color: #c4d6e8; cursor: pointer; }
  .tip-p { color: #6f869b; font: 400 11.5px/1.5 Inter, sans-serif; margin: 14px 2px; }
  kbd { background: #1a2b3c; border: 1px solid #2f465c; border-radius: 4px; padding: 0 4px; font: 600 10px Inter, sans-serif; color: #b6cde2; }
</style>
