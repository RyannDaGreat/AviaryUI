<script>
  import { onMount, untrack } from 'svelte';
  import { app, topSelected, node, commit, fitAll, zoomAt, moveArtboardWithContent, selNodes } from '../lib/store.svelte.js';
  import { renderNode } from '../lib/render.js';
  import { getBounds, findNode } from '../lib/model.js';
  import { nodeSubs, subsToD } from '../lib/geom.js';
  import { measureText } from '../lib/model.js';
  import { fontStack } from '../lib/fontlist.js';
  import {
    ix, onDown, onMove, onUp, onDblClick, toScreen, frameOfNodes, HANDLES, handlePos, editSubs, gradHandles, radiusHandlePos,
    endTextEdit, penNode, finishPen, penActive,
  } from '../lib/interact.svelte.js';
  import Rulers from './Rulers.svelte';
  import Minimap from './Minimap.svelte';
  import ContextMenu from './ContextMenu.svelte';

  let el = $state();
  let ta = $state();
  let ctxMenu = $state(null);

  const view = $derived(app.view);
  const gridStep = $derived.by(() => {
    let s = app.opts.gridSize;
    while (s * app.view.z < 8) s *= 2;
    return s;
  });

  function updateRect() {
    if (!el) return;
    const r = el.getBoundingClientRect();
    ix.rect = { left: r.left, top: r.top, width: r.width, height: r.height };
    app.vp.w = r.width; app.vp.h = r.height;
  }
  onMount(() => {
    updateRect();
    const ro = new ResizeObserver(updateRect);
    ro.observe(el);
    const wheel = (e) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey || e.altKey) {
        const f = Math.exp(-e.deltaY * (e.ctrlKey && !e.altKey ? 0.01 : 0.0022));
        bump();
        zoomAt(app.view.z * f, e.clientX - r.left, e.clientY - r.top);
      } else {
        bump();
        app.view.x -= e.deltaX;
        app.view.y -= e.deltaY;
      }
    };
    el.addEventListener('wheel', wheel, { passive: false });
    window.addEventListener('resize', updateRect);
    const t = setTimeout(() => { updateRect(); fitAll(); }, 30);
    return () => { ro.disconnect(); el.removeEventListener('wheel', wheel); window.removeEventListener('resize', updateRect); clearTimeout(t); };
  });

  // finish in-progress things when the tool changes
  let lastTool = 'select';
  $effect(() => {
    const t = app.tool;
    if (lastTool === 'pen' && t !== 'pen') finishPen();
    if (lastTool === 'text' && t !== 'text' && app.editText) endTextEdit();
    lastTool = t;
  });

  let capture = false;
  let busy = $state(false);
  let busyTimer;
  function bump(ms = 160) { busy = true; clearTimeout(busyTimer); busyTimer = setTimeout(() => (busy = false), ms); }
  $effect(() => { if (ix.dragging) { busy = true; clearTimeout(busyTimer); } else bump(120); });
  function pdown(e) {
    ctxMenu = null;
    updateRect();
    if (app.openMenu) app.openMenu = null;
    if (e.target.closest && e.target.closest('.ab-label, .minimap, .ctxmenu')) return;
    if (app.editText && e.target !== ta) { /* blur handles commit */ }
    // current artboard = the one under the cursor
    const wx = (e.clientX - ix.rect.left - app.view.x) / app.view.z, wy = (e.clientY - ix.rect.top - app.view.y) / app.view.z;
    for (let i = app.doc.artboards.length - 1; i >= 0; i--) {
      const a = app.doc.artboards[i];
      if (wx >= a.x && wx <= a.x + a.w && wy >= a.y && wy <= a.y + a.h) { app.exportAb = a.id; break; }
    }
    if (e.button === 0 || e.button === 1) { try { el.setPointerCapture(e.pointerId); capture = true; } catch (er) { /* ignore */ } }
    if (e.button === 1) e.preventDefault();
    onDown(e);
  }
  function pmove(e) { onMove(e); }
  function pup(e) {
    onUp(e);
    if (capture) { try { el.releasePointerCapture(e.pointerId); } catch (er) { /* ignore */ } capture = false; }
  }
  function ctx(e) {
    e.preventDefault();
    const r = el.getBoundingClientRect();
    ctxMenu = { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  /* artboard label dragging */
  let abDrag = null;
  function labelDown(e, ab) {
    e.stopPropagation();
    app.exportAb = ab.id;
    if (app.tool !== 'select' && app.tool !== 'direct' && app.tool !== 'artboard') return;
    const content = [];
    for (const l of app.doc.layers) for (const n of l.children) {
      const b = getBounds(n);
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      if (cx >= ab.x && cx <= ab.x + ab.w && cy >= ab.y && cy <= ab.y + ab.h) content.push(n.id);
    }
    abDrag = { id: ab.id, sx: e.clientX, sy: e.clientY, content, moved: false, last: { x: 0, y: 0 } };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function labelMove(e) {
    if (!abDrag) return;
    const dx = (e.clientX - abDrag.sx) / app.view.z, dy = (e.clientY - abDrag.sy) / app.view.z;
    if (!abDrag.moved && Math.hypot(dx, dy) * app.view.z < 3) return;
    abDrag.moved = true;
    const ab = app.doc.artboards.find((a) => a.id === abDrag.id);
    const ddx = Math.round(dx) - abDrag.last.x, ddy = Math.round(dy) - abDrag.last.y;
    if (!ddx && !ddy) return;
    abDrag.last = { x: Math.round(dx), y: Math.round(dy) };
    moveArtboardWithContent(ab, ddx, ddy, abDrag.content.map((id) => node(id)).filter(Boolean));
  }
  function labelUp() {
    if (abDrag && abDrag.moved) commit();
    abDrag = null;
  }

  /* overlay helpers */
  const S = (x, y) => [x * app.view.z + app.view.x, y * app.view.z + app.view.y];
  function outlineD(n) {
    if (n.type === 'path' || (n.type !== 'group' && n.type !== 'text')) {
      const s = nodeSubs(n);
      return s ? subsToD(s) : '';
    }
    const b = getBounds(n);
    return `M${b.x} ${b.y}h${b.w}v${b.h}h${-b.w}z`;
  }
  const selected = $derived(app.sel.map((id) => node(id)).filter(Boolean));
  const hoverNode = $derived(ix.hoverId && !app.sel.includes(ix.hoverId) ? node(ix.hoverId) : null);
  const frame = $derived(app.tool === 'select' || app.tool === 'zoom' ? frameOfNodes(topSelected()) : null);
  const framePts = $derived.by(() => {
    if (!frame) return null;
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => S(...handlePos(frame, { hx: a, hy: b })));
  });
  const editNode = $derived(app.editId && (app.tool === 'direct' || app.tool === 'pen') ? node(app.editId) : null);
  const editS = $derived(editNode ? editSubs(editNode) : null);
  const gh = $derived(app.tool === 'select' || app.tool === 'direct' || app.tool === 'gradient' ? gradHandles() : null);
  const penLive = $derived.by(() => {
    if (app.tool !== 'pen' || !ix.penCursor || !penActive()) return null;
    const pn = penNode();
    if (!pn) return null;
    const s = pn.subs[0];
    const last = s.pts[s.pts.length - 1];
    if (!last || s.closed) return null;
    const c = ix.penCursor;
    return `M${last.x} ${last.y}C${last.x + last.ox} ${last.y + last.oy} ${c.x} ${c.y} ${c.x} ${c.y}`;
  });
  const isSel = (k) => app.ptSel.includes(k);

  const txt = $derived.by(() => {
    if (!app.editText) return null;
    const n = node(app.editText);
    if (!n) return null;
    const m = measureText(n);
    const z = app.view.z;
    const w = Math.max(m.w, n.size * 0.6) * z + 28;
    let x = n.x;
    if (n.align === 'center') x -= (w / z) / 2 - 0; else if (n.align === 'right') x -= w / z - 14 / z;
    else x -= 0;
    const [sx, sy] = S(x, n.y - m.ascent);
    return { n, left: sx - 14, top: sy - 4, w, h: Math.max(m.h, n.size * n.lh) * z + 8, z };
  });
  let editStart = 0;
  let lastEdit = null;
  $effect(() => {
    const id = app.editText;
    const el2 = ta;
    untrack(() => {
      if (!id) { lastEdit = null; return; }
      if (el2 && lastEdit !== id) {
        editStart = performance.now(); lastEdit = id;
        el2.focus();
        const n = node(id);
        if (n && n.text) el2.select();
      }
    });
  });
  function fillCss(n) {
    const f = n.fill;
    if (!f) return '#14202b';
    if (f.t === 'solid') return f.c;
    return f.stops[0]?.c || '#000';
  }
  const cursor = $derived(ix.space ? 'grab' : ix.cursor);
  function tick(n) { return Math.round(n * 10) / 10; }
  const renderOpts = $derived({ hideId: app.editText });
</script>

<div class={["canvas-wrap", { rulers: app.opts.rulers }]}>
  {#if app.opts.rulers}<Rulers />{/if}
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <div
    class="canvas"
    bind:this={el}
    style:cursor={cursor}
    onpointerdown={pdown}
    onmousedown={(e) => { if (app.tool === 'text') e.preventDefault(); else if (document.activeElement && document.activeElement !== document.body && !e.target.closest('textarea')) document.activeElement.blur(); }}
    onpointermove={pmove}
    onpointerup={pup}
    onpointercancel={pup}
    ondblclick={onDblClick}
    oncontextmenu={ctx}
    role="application"
    aria-label="Design canvas"
    data-testid="canvas"
  >
    <svg class={["world", { outline: app.opts.outline, fast: busy }]} width="100%" height="100%" data-testid="world">
      <defs>
        <pattern id="checker" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="16" height="16" fill="#fff" /><rect width="8" height="8" fill="#d9dee4" /><rect x="8" y="8" width="8" height="8" fill="#d9dee4" /></pattern>
        <filter id="abshadow" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow dx="0" dy="3" stdDeviation="9" flood-color="#000" flood-opacity="0.45" /></filter>
      </defs>
      <g transform={`translate(${view.x} ${view.y}) scale(${view.z})`}>
        {#each app.doc.artboards as ab (ab.id)}
          <rect x={ab.x} y={ab.y} width={ab.w} height={ab.h} fill={ab.bg || '#ffffff'} filter="url(#abshadow)" />
          {#if !ab.bg}<rect x={ab.x} y={ab.y} width={ab.w} height={ab.h} fill="url(#checker)" />{/if}
        {/each}
        {#if app.opts.showGrid}
          {#each app.doc.artboards as ab (ab.id)}
            <path d={`M${ab.x} ${ab.y}` + Array.from({ length: Math.min(400, Math.floor(ab.w / gridStep)) }, (_, i) => `M${ab.x + (i + 1) * gridStep} ${ab.y}v${ab.h}`).join('') + Array.from({ length: Math.min(400, Math.floor(ab.h / gridStep)) }, (_, i) => `M${ab.x} ${ab.y + (i + 1) * gridStep}h${ab.w}`).join('')} stroke="#4aa3ff" stroke-opacity="0.22" stroke-width={1 / view.z} fill="none" />
          {/each}
        {/if}
        {#each app.doc.layers as l (l.id)}
          {#if l.visible !== false}
            <g data-layer={l.id}>
              {#each l.children as n (n.id)}
                {@html renderNode(n, renderOpts)}
              {/each}
            </g>
          {/if}
        {/each}
      </g>
    </svg>

    <svg class="overlay" width="100%" height="100%" data-testid="overlay">
      <g transform={`translate(${view.x} ${view.y}) scale(${view.z})`} fill="none">
        {#each app.doc.artboards as ab (ab.id)}
          <rect x={ab.x} y={ab.y} width={ab.w} height={ab.h} stroke={app.exportAb === ab.id ? '#5ad1ff' : '#ffffff'} stroke-opacity={app.exportAb === ab.id ? 0.7 : 0.12} stroke-width="1" vector-effect="non-scaling-stroke" />
        {/each}
        {#if hoverNode}
          <path d={outlineD(hoverNode)} class="hover" vector-effect="non-scaling-stroke" />
        {/if}
        {#each selected as n (n.id)}
          <path d={outlineD(n)} class="selpath" vector-effect="non-scaling-stroke" />
        {/each}
        {#if editNode && editS}
          <path d={subsToD(editS)} class="selpath" vector-effect="non-scaling-stroke" />
        {/if}
        {#if ix.preview}<path d={ix.preview.d} class="preview" vector-effect="non-scaling-stroke" />{/if}
        {#if penLive}<path d={penLive} class="preview" vector-effect="non-scaling-stroke" />{/if}
        {#each ix.guides as g}
          <line x1={g.x1} y1={g.y1} x2={g.x2} y2={g.y2} class="guide" vector-effect="non-scaling-stroke" />
        {/each}
        {#if ix.marquee}
          <rect x={ix.marquee.x} y={ix.marquee.y} width={ix.marquee.w} height={ix.marquee.h} class={ix.marquee.ab ? 'abmarquee' : 'marquee'} vector-effect="non-scaling-stroke" />
        {/if}
      </g>

      <!-- screen-space adornments -->
      {#each ix.gaps as g}
        {const a = $derived(S(g.x1, g.y1))}
        {const b = $derived(S(g.x2, g.y2))}
        <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} class="gapline" />
        <g transform={`translate(${(a[0] + b[0]) / 2} ${(a[1] + b[1]) / 2})`}>
          <rect x="-14" y="-8" width="28" height="16" rx="4" class="gapbg" />
          <text text-anchor="middle" dy="4" class="gaptxt">{g.label}</text>
        </g>
      {/each}

      {#if framePts}
        <polygon points={framePts.map((p) => p.join(',')).join(' ')} class="frame" />
        {#each HANDLES as h (h.id)}
          {const p = $derived(S(...handlePos(frame, h)))}
          <rect x={p[0] - 4} y={p[1] - 4} width="8" height="8" class="handle" />
        {/each}
        {#if frame.single && frame.single.type === 'rect' && frame.w * view.z > 60 && frame.h * view.z > 60}
          {const rp = $derived(S(...radiusHandlePos(frame)))}
          <circle cx={rp[0]} cy={rp[1]} r="4.5" class="radius" />
        {/if}
        {const dp = $derived(S(...handlePos(frame, { hx: 0, hy: 1 })))}
        {#if !ix.tip}<text x={dp[0]} y={dp[1] + 24} text-anchor="middle" class="dims">{tick(frame.w)} × {tick(frame.h)}</text>{/if}
      {/if}

      {#if gh}
        {const p0 = $derived(S(...gh.pts[0].xy))}
        {const p1 = $derived(S(...gh.pts[1].xy))}
        <line x1={p0[0]} y1={p0[1]} x2={p1[0]} y2={p1[1]} class="gradline" />
        {#if gh.kind === 'linear'}
          {#each gh.stops as st}
            <circle cx={p0[0] + (p1[0] - p0[0]) * st.o} cy={p0[1] + (p1[1] - p0[1]) * st.o} r="4" fill={st.c} stroke="#fff" stroke-width="1.5" />
          {/each}
        {/if}
        {#each gh.pts as pt}
          {const q = $derived(S(...pt.xy))}
          <circle cx={q[0]} cy={q[1]} r="6" class="gradhandle" />
        {/each}
      {/if}

      {#if editNode && editS}
        {#each editS as s, si}
          {#each s.pts as pt, i}
            {#if isSel(si + ':' + i)}
              {#if pt.ix || pt.iy}
                {const a = $derived(S(pt.x, pt.y))}{const h = $derived(S(pt.x + pt.ix, pt.y + pt.iy))}
                <line x1={a[0]} y1={a[1]} x2={h[0]} y2={h[1]} class="hline" />
                <circle cx={h[0]} cy={h[1]} r="3.6" class="hdot" />
              {/if}
              {#if pt.ox || pt.oy}
                {const a = $derived(S(pt.x, pt.y))}{const h = $derived(S(pt.x + pt.ox, pt.y + pt.oy))}
                <line x1={a[0]} y1={a[1]} x2={h[0]} y2={h[1]} class="hline" />
                <circle cx={h[0]} cy={h[1]} r="3.6" class="hdot" />
              {/if}
            {/if}
          {/each}
        {/each}
        {#each editS as s, si}
          {#each s.pts as pt, i}
            {const a = $derived(S(pt.x, pt.y))}
            {#if pt.ix || pt.iy || pt.ox || pt.oy}
              <circle cx={a[0]} cy={a[1]} r="4.2" class={isSel(si + ':' + i) ? 'anchor sel' : 'anchor'} />
            {:else}
              <rect x={a[0] - 4} y={a[1] - 4} width="8" height="8" class={isSel(si + ':' + i) ? 'anchor sel' : 'anchor'} />
            {/if}
          {/each}
        {/each}
      {/if}

      {#if ix.tip}<text x={ix.tip.x} y={ix.tip.y} class="tip">{ix.tip.text}</text>{/if}
    </svg>

    {#each app.doc.artboards as ab (ab.id)}
      {const p = $derived(S(ab.x, ab.y))}
      <div class={["ab-label", { cur: app.exportAb === ab.id }]} style:left="{p[0]}px" style:top="{p[1] - 22}px" onpointerdown={(e) => labelDown(e, ab)} onpointermove={labelMove} onpointerup={labelUp} role="button" tabindex="-1">{ab.name} <span>{Math.round(ab.w)}×{Math.round(ab.h)}</span></div>
    {/each}

    {#if txt}
      <textarea
        bind:this={ta}
        class="text-edit"
        data-testid="text-editor"
        value={txt.n.text}
        placeholder="Type…"
        spellcheck="false"
        style:left="{txt.left}px"
        style:top="{txt.top}px"
        style:width="{txt.w}px"
        style:height="{txt.h}px"
        style:font-family={fontStack(txt.n.font)}
        style:font-size="{txt.n.size * txt.z}px"
        style:font-weight={txt.n.weight}
        style:font-style={txt.n.italic ? 'italic' : 'normal'}
        style:line-height={txt.n.lh}
        style:letter-spacing="{(txt.n.ls || 0) * txt.z}px"
        style:text-align={txt.n.align}
        style:color={fillCss(txt.n)}
        style:transform={txt.n.rot ? `rotate(${txt.n.rot}deg)` : null}
        style:transform-origin="14px {txt.n.size * txt.z * 0.9}px"
        oninput={(e) => { txt.n.text = e.currentTarget.value; }}
        onblur={() => { if (performance.now() - editStart < 400) { setTimeout(() => ta && ta.focus(), 0); return; } lastEdit = null; endTextEdit(); }}
        onpointerdown={(e) => e.stopPropagation()}
      ></textarea>
    {/if}

    {#if app.opts.minimap}<Minimap />{/if}
    {#if ctxMenu}<ContextMenu pos={ctxMenu} onclose={() => (ctxMenu = null)} />{/if}
    <div class="hint-bar">
      {#if app.enter}<button class="crumb" onclick={() => { app.enter = null; app.sel = []; }}>◂ Exit group</button>{/if}
    </div>
  </div>
</div>

<style>
  .canvas-wrap { position: relative; flex: 1; min-width: 0; min-height: 0; display: grid; grid-template-columns: 1fr; grid-template-rows: 1fr; background: #0d1620; }
  .canvas-wrap.rulers { grid-template-columns: 22px 1fr; grid-template-rows: 22px 1fr; }
  .canvas { position: relative; overflow: hidden; background: radial-gradient(1200px 800px at 50% 0%, #1a2a3a, #0f1822 70%); touch-action: none; user-select: none; -webkit-user-select: none; outline: none; grid-column: -2; grid-row: -2; }
  svg.world, svg.overlay { position: absolute; inset: 0; display: block; }
  svg.overlay { pointer-events: none; }
  svg.world :global(*) { pointer-events: none; }
  svg.world.fast :global(*) { filter: none !important; mix-blend-mode: normal !important; }
  svg.world.outline :global(g > *:not(defs):not(clipPath)) { fill: none; stroke: #7ec8ff; stroke-width: 1px; vector-effect: non-scaling-stroke; }
  .hover { stroke: #5ad1ff; stroke-width: 1.2; opacity: .85; }
  .selpath { stroke: #4aa3ff; stroke-width: 1.2; }
  .preview { stroke: #4aa3ff; stroke-width: 1.2; stroke-dasharray: 4 3; }
  .marquee { fill: rgba(74,163,255,.1); stroke: #4aa3ff; stroke-width: 1; }
  .abmarquee { fill: rgba(255,154,60,.08); stroke: #ff9a3c; stroke-width: 1; stroke-dasharray: 5 3; }
  .guide { stroke: #ff3d8b; stroke-width: 1; }
  .gapline { stroke: #ff3d8b; stroke-width: 1; stroke-dasharray: 3 2; }
  .gapbg { fill: #ff3d8b; }
  .gaptxt { fill: #fff; font: 600 10px Inter, system-ui, sans-serif; }
  .frame { fill: none; stroke: #4aa3ff; stroke-width: 1.2; }
  .handle { fill: #fff; stroke: #4aa3ff; stroke-width: 1.3; }
  .radius { fill: #ff9a3c; stroke: #fff; stroke-width: 1.3; }
  .dims { fill: #cfe6ff; font: 600 11px Inter, system-ui, sans-serif; paint-order: stroke; stroke: #0b1520; stroke-width: 3px; }
  .tip { fill: #fff; font: 600 12px Inter, system-ui, sans-serif; paint-order: stroke; stroke: #0b1520; stroke-width: 3px; }
  .gradline { stroke: #fff; stroke-width: 1.5; stroke-dasharray: 0; filter: drop-shadow(0 0 1px #000); }
  .gradhandle { fill: #ff9a3c; stroke: #fff; stroke-width: 2; }
  .hline { stroke: #7a8da0; stroke-width: 1; }
  .hdot { fill: #fff; stroke: #4aa3ff; stroke-width: 1.3; }
  .anchor { fill: #fff; stroke: #4aa3ff; stroke-width: 1.4; }
  .anchor.sel { fill: #4aa3ff; stroke: #fff; }
  .ab-label { position: absolute; font: 600 12px Inter, system-ui, sans-serif; color: #8fa4b8; cursor: default; white-space: nowrap; padding: 2px 4px; border-radius: 4px; user-select: none; }
  .ab-label span { opacity: .55; font-weight: 400; margin-left: 4px; }
  .ab-label:hover { color: #fff; background: rgba(255,255,255,.07); }
  .ab-label.cur { color: #5ad1ff; }
  .text-edit { position: absolute; resize: none; overflow: hidden; background: rgba(255,255,255,.04); outline: 1.5px dashed #4aa3ff; border: 0; padding: 4px 14px; margin: 0; white-space: pre; caret-color: #4aa3ff; box-sizing: border-box; }
  .hint-bar { position: absolute; left: 12px; bottom: 12px; display: flex; gap: 8px; }
  .crumb { background: #1b2a3a; color: #cfe6ff; border: 1px solid #36506b; border-radius: 8px; padding: 6px 10px; font: 600 12px Inter, sans-serif; cursor: pointer; }
</style>
