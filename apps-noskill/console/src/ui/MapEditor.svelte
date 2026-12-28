<script>
  import { onMount, untrack } from 'svelte';
  import { app } from '../lib/app.svelte.js';
  import { History } from '../lib/history.js';
  import { PALETTE_RGB } from '../lib/spec.js';
  import { line as lineAlg, rect as rectAlg, flood } from '../lib/draw.js';

  const MW = 128, MH = 64;
  let zoom = $state(2);
  let tool = $state('pencil');
  let tsel = $state({ x: 1, y: 0, w: 1, h: 1 }); // tile palette selection in sheet tiles
  let hover = $state(null);
  let mapCv, tilesCv, scroller;
  let dragging = null;
  let sel = $state(null); // map selection {x0,y0,x1,y1}
  let clip = null;
  let showGrid = $state(true);
  let showFrame = $state(true);
  let sheetCanvas = null; // offscreen canvas with the sprite sheet (colour 0 transparent)
  let panning = null;
  let spaceDown = $state(false);

  const TS = $derived(8 * zoom);
  const hist = new History(() => app.cart.map.slice(), (s) => { app.cart.map.set(s); app.touch('map'); redrawMap(); });
  const TOOLS = [['pencil', 'Pencil', 'P', '✎'], ['eraser', 'Eraser', 'E', '⌫'], ['fill', 'Flood fill', 'F', '▼'], ['line', 'Line', 'L', '╱'], ['rect', 'Rectangle outline', 'R', '▭'], ['rectf', 'Filled rectangle', 'Shift+R', '■'], ['pick', 'Pick tile', 'I', '◉'], ['select', 'Select region', 'S', '⬚']];

  function buildSheet() {
    if (!sheetCanvas) { sheetCanvas = document.createElement('canvas'); sheetCanvas.width = 128; sheetCanvas.height = 128; }
    const ctx = sheetCanvas.getContext('2d');
    const img = ctx.createImageData(128, 128);
    const g = app.cart.gfx;
    for (let i = 0; i < 16384; i++) {
      const c = g[i];
      if (c === 0) continue;
      img.data[i * 4] = PALETTE_RGB[c][0]; img.data[i * 4 + 1] = PALETTE_RGB[c][1]; img.data[i * 4 + 2] = PALETTE_RGB[c][2]; img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }
  function drawTile(ctx, x, y) {
    const t = app.cart.map[y * MW + x];
    ctx.fillStyle = ((x + y) & 1) ? '#0e1530' : '#0b1126';
    ctx.fillRect(x * TS, y * TS, TS, TS);
    if (t) ctx.drawImage(sheetCanvas, (t & 15) * 8, (t >> 4) * 8, 8, 8, x * TS, y * TS, TS, TS);
  }
  function redrawMap() {
    if (!mapCv) return;
    buildSheet();
    const ctx = mapCv.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) drawTile(ctx, x, y);
    drawTiles();
  }
  function drawTiles() {
    if (!tilesCv) return;
    const ctx = tilesCv.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#0b1126'; ctx.fillRect(0, 0, 384, 384);
    for (let i = 0; i < 256; i++) { const x = i & 15, y = i >> 4; if (((x + y) & 1)) { ctx.fillStyle = '#0e1530'; ctx.fillRect(x * 24, y * 24, 24, 24); } }
    ctx.drawImage(sheetCanvas, 0, 0, 384, 384);
    ctx.strokeStyle = '#ffffff12';
    for (let i = 1; i < 16; i++) { ctx.beginPath(); ctx.moveTo(i * 24 + 0.5, 0); ctx.lineTo(i * 24 + 0.5, 384); ctx.moveTo(0, i * 24 + 0.5); ctx.lineTo(384, i * 24 + 0.5); ctx.stroke(); }
    ctx.strokeStyle = '#f4c34d'; ctx.lineWidth = 2;
    ctx.strokeRect(tsel.x * 24 + 1, tsel.y * 24 + 1, tsel.w * 24 - 2, tsel.h * 24 - 2);
  }
  $effect(() => { app.rev.gfx; app.rev.map; app.rev.cart; zoom; tsel; if (mapCv) untrack(redrawMap); });
  $effect(() => { app.rev.cart; hist.reset(); sel = null; });

  // ---------- pointer ----------
  const mp = (e) => {
    const r = mapCv.getBoundingClientRect();
    return { x: Math.floor((e.clientX - r.left) / TS), y: Math.floor((e.clientY - r.top) / TS) };
  };
  const inMap = (x, y) => x >= 0 && y >= 0 && x < MW && y < MH;
  function setTile(x, y, t, ctx) {
    if (!inMap(x, y)) return;
    app.cart.map[y * MW + x] = t;
    drawTile(ctx || mapCv.getContext('2d'), x, y);
  }
  function stamp(x, y, erase) {
    const ctx = mapCv.getContext('2d');
    for (let j = 0; j < tsel.h; j++) for (let i = 0; i < tsel.w; i++) setTile(x + i, y + j, erase ? 0 : (tsel.y + j) * 16 + tsel.x + i, ctx);
  }
  const blockTile = () => tsel.y * 16 + tsel.x;
  function onDown(e) {
    if (e.button === 1 || spaceDown) { panning = { x: e.clientX, y: e.clientY, sl: scroller.scrollLeft, st: scroller.scrollTop }; mapCv.setPointerCapture?.(e.pointerId); e.preventDefault(); return; }
    mapCv.setPointerCapture?.(e.pointerId);
    const p = mp(e);
    const erase = e.button === 2 || tool === 'eraser';
    if (e.altKey || tool === 'pick') { if (inMap(p.x, p.y)) { const t = app.cart.map[p.y * MW + p.x]; tsel = { x: t & 15, y: t >> 4, w: 1, h: 1 }; } return; }
    if (tool === 'select') { dragging = { kind: 'select', x0: p.x, y0: p.y }; sel = { x0: p.x, y0: p.y, x1: p.x, y1: p.y }; return; }
    if (tool === 'fill') {
      const v = erase ? 0 : blockTile();
      flood(p.x, p.y, MW, MH, (x, y) => app.cart.map[y * MW + x], (x, y, t) => { app.cart.map[y * MW + x] = t; }, v);
      commit(); redrawMap(); return;
    }
    if (tool === 'pencil' || tool === 'eraser') {
      dragging = { kind: 'free', last: p, erase };
      stamp(p.x, p.y, erase);
      return;
    }
    dragging = { kind: 'shape', x0: p.x, y0: p.y, base: app.cart.map.slice(), erase };
    shapePreview(p);
  }
  function shapePreview(p) {
    const d = dragging;
    app.cart.map.set(d.base);
    const t = d.erase ? 0 : blockTile();
    const plot = (x, y) => { if (inMap(x, y)) app.cart.map[y * MW + x] = t; };
    if (tool === 'line') lineAlg(d.x0, d.y0, p.x, p.y, plot);
    else rectAlg(d.x0, d.y0, p.x, p.y, tool === 'rectf', plot);
    redrawMap();
  }
  function onMove(e) {
    if (panning) { scroller.scrollLeft = panning.sl - (e.clientX - panning.x); scroller.scrollTop = panning.st - (e.clientY - panning.y); return; }
    const p = mp(e);
    hover = p;
    const d = dragging;
    if (!d) return;
    if (d.kind === 'free') {
      lineAlg(d.last.x, d.last.y, p.x, p.y, (x, y) => stamp(x, y, d.erase));
      d.last = p;
    } else if (d.kind === 'shape') shapePreview(p);
    else if (d.kind === 'select') sel = { x0: d.x0, y0: d.y0, x1: Math.max(0, Math.min(MW - 1, p.x)), y1: Math.max(0, Math.min(MH - 1, p.y)) };
  }
  function onUp() {
    panning = null;
    if (!dragging) return;
    const d = dragging; dragging = null;
    if (d.kind !== 'select') commit();
  }
  function commit() { hist.record(); app.touch('map'); }

  // tile palette
  let tdrag = null;
  function tileAt(e) {
    const r = tilesCv.getBoundingClientRect();
    return { x: Math.max(0, Math.min(15, Math.floor(((e.clientX - r.left) / r.width) * 16))), y: Math.max(0, Math.min(15, Math.floor(((e.clientY - r.top) / r.height) * 16))) };
  }
  function tDown(e) { tilesCv.setPointerCapture?.(e.pointerId); const p = tileAt(e); tdrag = p; tsel = { x: p.x, y: p.y, w: 1, h: 1 }; if (tool === 'eraser' || tool === 'pick') tool = 'pencil'; }
  function tMove(e) {
    if (!tdrag) return; const p = tileAt(e);
    const x0 = Math.min(tdrag.x, p.x), y0 = Math.min(tdrag.y, p.y);
    tsel = { x: x0, y: y0, w: Math.min(8, Math.abs(p.x - tdrag.x) + 1), h: Math.min(8, Math.abs(p.y - tdrag.y) + 1) };
  }
  function tUp() { tdrag = null; }

  // ---------- selection ops ----------
  function selBounds() { if (!sel) return null; return { a: Math.min(sel.x0, sel.x1), b: Math.max(sel.x0, sel.x1), c: Math.min(sel.y0, sel.y1), d: Math.max(sel.y0, sel.y1) }; }
  function copySel(cut) {
    const s = selBounds(); if (!s) { app.status = 'Select a region first (S tool).'; return; }
    const w = s.b - s.a + 1, h = s.d - s.c + 1; const data = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data[y * w + x] = app.cart.map[(s.c + y) * MW + s.a + x];
    clip = { w, h, data };
    app.status = `Copied ${w}×${h} tiles.`;
    if (cut) deleteSel();
  }
  function deleteSel() {
    const s = selBounds(); if (!s) return;
    for (let y = s.c; y <= s.d; y++) for (let x = s.a; x <= s.b; x++) app.cart.map[y * MW + x] = 0;
    commit(); redrawMap();
  }
  function pasteClip() {
    if (!clip) { app.status = 'Clipboard is empty.'; return; }
    const at = hover && inMap(hover.x, hover.y) ? hover : selBounds() ? { x: selBounds().a, y: selBounds().c } : { x: 0, y: 0 };
    for (let y = 0; y < clip.h; y++) for (let x = 0; x < clip.w; x++) if (inMap(at.x + x, at.y + y)) app.cart.map[(at.y + y) * MW + at.x + x] = clip.data[y * clip.w + x];
    commit(); redrawMap();
  }
  function clearMap() {
    app.askConfirm('Clear the whole map?', 'Every tile will be set to 0. You can undo this with Ctrl+Z.', () => { app.cart.map.fill(0); commit(); redrawMap(); }, 'Clear map');
  }

  function onKey(e) {
    if (e.type === 'keyup') { if (e.code === 'Space') spaceDown = false; return; }
    if (app.tab !== 'map' || app.modal || app.confirm) return;
    const t = e.target && e.target.tagName;
    if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT') return;
    const ctrl = e.ctrlKey || e.metaKey; const k = e.key.toLowerCase();
    if (e.code === 'Space') { spaceDown = true; e.preventDefault(); return; }
    if (ctrl) {
      if (k === 'c') { e.preventDefault(); copySel(false); } else if (k === 'x') { e.preventDefault(); copySel(true); } else if (k === 'v') { e.preventDefault(); pasteClip(); }
      return;
    }
    if (e.altKey) return;
    const map = { p: 'pencil', e: 'eraser', f: 'fill', l: 'line', i: 'pick', s: 'select' };
    if (k === 'r') tool = e.shiftKey ? 'rectf' : 'rect';
    else if (map[k]) tool = map[k];
    else if (k === 'g') showGrid = !showGrid;
    else if (k === '=' || k === '+') zoom = Math.min(4, zoom + 1);
    else if (k === '-') zoom = Math.max(1, zoom - 1);
    else if (k === 'delete' || k === 'backspace') deleteSel();
    else if (k === 'escape') sel = null;
    else return;
    e.preventDefault();
  }

  onMount(() => { app.register('map', hist); buildSheet(); redrawMap(); });

  const selStyle = $derived.by(() => { const s = selBounds(); return s ? `left:${s.a * TS}px;top:${s.c * TS}px;width:${(s.b - s.a + 1) * TS}px;height:${(s.d - s.c + 1) * TS}px` : ''; });
</script>

<svelte:window onkeydown={onKey} onkeyup={onKey} />

<div class="me">
  <section class="main">
    <div class="toolbar">
      {#each TOOLS as [id, name, key, icon]}
        <button class="btn icon tl" class:on={tool === id} onclick={() => (tool = id)} title="{name} ({key})" aria-label={name} data-tool={id}>{icon}</button>
      {/each}
      <span class="sep"></span>
      <span class="label">Zoom</span>
      {#each [1, 2, 3, 4] as z}<button class="btn small" class:on={zoom === z} onclick={() => (zoom = z)} data-zoom={z}>{z}×</button>{/each}
      <button class="btn small" class:on={showGrid} onclick={() => (showGrid = !showGrid)} title="Grid (G)">Grid</button>
      <button class="btn small" class:on={showFrame} onclick={() => (showFrame = !showFrame)} title="Show a 16×16 tile screen frame at the cursor">Screen frame</button>
      <span class="sp"></span>
      <button class="btn small" onclick={() => hist.undo()} title="Undo (Ctrl+Z)">↶ Undo</button>
      <button class="btn small" onclick={() => hist.redo()} title="Redo (Ctrl+Y)">↷ Redo</button>
      <button class="btn small danger" onclick={clearMap}>Clear map</button>
    </div>
    <div class="scroller" bind:this={scroller} class:pan={spaceDown}>
      <div class="stage" style="width:{MW * TS}px;height:{MH * TS}px">
        <canvas bind:this={mapCv} width={MW * TS} height={MH * TS} aria-label="Map editor canvas"
          onpointerdown={onDown} onpointermove={onMove} onpointerup={onUp} onpointerleave={() => (hover = null)} oncontextmenu={(e) => e.preventDefault()}></canvas>
        {#if showGrid}<div class="grid" style="--ts:{TS}px"></div>{/if}
        {#if hover && inMap(hover.x, hover.y)}
          <div class="cursor" style="left:{hover.x * TS}px;top:{hover.y * TS}px;width:{tool === 'pencil' || tool === 'eraser' ? tsel.w * TS : TS}px;height:{tool === 'pencil' || tool === 'eraser' ? tsel.h * TS : TS}px"></div>
          {#if showFrame}<div class="frame" style="left:{hover.x * TS}px;top:{hover.y * TS}px;width:{16 * TS}px;height:{16 * TS}px"></div>{/if}
        {/if}
        {#if sel}<div class="selbox" style={selStyle}></div>{/if}
      </div>
    </div>
    <div class="status">
      {#if hover && inMap(hover.x, hover.y)}<span>Tile <b>{hover.x},{hover.y}</b> = <b>{app.cart.map[hover.y * MW + hover.x]}</b></span>{:else}<span class="dim">Hover the map…</span>{/if}
      <span class="dim">Middle-drag or hold Space + drag to pan · right-click erases · Alt+click picks</span>
    </div>
  </section>
  <aside class="side">
    <div class="box">
      <div class="label">Tiles <span class="dimt">click · drag for a block (max 8×8)</span></div>
      <canvas bind:this={tilesCv} width="384" height="384" class="tiles" aria-label="Tile palette" onpointerdown={tDown} onpointermove={tMove} onpointerup={tUp}></canvas>
      <div class="info">Selected: tile <b>{blockTile()}</b> ({tsel.w}×{tsel.h})</div>
    </div>
    <div class="box">
      <div class="label">Selection</div>
      <div class="acts">
        <button class="btn small" onclick={() => copySel(false)} title="Ctrl+C">Copy</button>
        <button class="btn small" onclick={() => copySel(true)} title="Ctrl+X">Cut</button>
        <button class="btn small" onclick={pasteClip} title="Ctrl+V (at cursor)">Paste</button>
        <button class="btn small" onclick={deleteSel} title="Delete">Clear</button>
      </div>
      <p class="dim">Map: 128×64 tiles. Draw it from Lua with <code>map(cx, cy, sx, sy, cw, ch)</code>. Tile 0 is empty and is not drawn.</p>
    </div>
  </aside>
</div>

<style>
  .me { display: flex; flex: 1; min-width: 0; min-height: 0; }
  .main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
  .toolbar { display: flex; gap: 5px; align-items: center; padding: 6px 8px; background: var(--bg1); border-bottom: 2px solid var(--line); flex-wrap: wrap; }
  .tl { font-size: 14px; font-family: var(--mono); padding: 0; width: 30px; }
  .sep { width: 10px; } .sp { flex: 1; }
  .scroller { flex: 1; overflow: auto; background: #04070f; min-height: 0; }
  .scroller.pan { cursor: grab; }
  .stage { position: relative; line-height: 0; }
  canvas { display: block; cursor: crosshair; touch-action: none; }
  .grid { position: absolute; inset: 0; pointer-events: none;
    background-image: linear-gradient(to right, #ffffff10 1px, transparent 1px), linear-gradient(to bottom, #ffffff10 1px, transparent 1px),
      linear-gradient(to right, #9be7f233 2px, transparent 2px), linear-gradient(to bottom, #9be7f233 2px, transparent 2px);
    background-size: var(--ts) var(--ts), var(--ts) var(--ts), calc(var(--ts) * 16) calc(var(--ts) * 16), calc(var(--ts) * 16) calc(var(--ts) * 16); }
  .cursor { position: absolute; outline: 2px solid #fff; outline-offset: -2px; pointer-events: none; background: #ffffff22; }
  .frame { position: absolute; outline: 2px dashed var(--beak); outline-offset: 0; pointer-events: none; }
  .selbox { position: absolute; border: 2px dashed var(--beak); background: #f4c34d22; pointer-events: none; }
  .status { display: flex; gap: 16px; padding: 3px 10px; background: #0a1030; border-top: 2px solid var(--line); font-size: 11px; }
  .dim { color: var(--dim); } .dimt { color: var(--dim); text-transform: none; font-family: var(--mono); letter-spacing: 0; margin-left: 6px; }
  .side { width: 316px; flex: none; border-left: 2px solid var(--line); background: var(--bg1); padding: 10px; display: flex; flex-direction: column; gap: 10px; overflow: auto; }
  .box { background: var(--bg2); border: 2px solid var(--line); padding: 8px; display: flex; flex-direction: column; gap: 6px; }
  canvas.tiles { width: 288px; height: 288px; align-self: center; border: 2px solid #000; cursor: pointer; box-shadow: 0 0 0 2px var(--line); }
  .info { color: var(--muted); }
  .info b { color: var(--beak); }
  .acts { display: flex; gap: 6px; flex-wrap: wrap; }
  code { color: var(--ice); }
</style>
