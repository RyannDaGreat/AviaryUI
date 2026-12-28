<script>
  import { onMount, untrack } from 'svelte';
  import { app } from '../lib/app.svelte.js';
  import { History } from '../lib/history.js';
  import { PALETTE_HEX, PALETTE_RGB, PALETTE_NAMES } from '../lib/spec.js';
  import { line as lineAlg, rect as rectAlg, ellipse as ellAlg, flood } from '../lib/draw.js';
  import { saveFile, openFile } from '../lib/fileio.js';

  const EDIT = 480;
  let sel = $state(1);
  let bsize = $state(1);
  let tool = $state('pencil');
  let color = $state(9);
  let color2 = $state(0);
  let selRect = $state(null); // {x0,y0,x1,y1} in region pixels
  let hover = $state(null);
  let showGrid = $state(true);
  let editCv, sheetCv, prevCv1, prevCv2;
  let dragging = null;
  let clip = null; // {w,h,data}
  let bgPreview = $state('dark');

  const N = $derived(bsize * 8);
  const Z = $derived(EDIT / N);
  const originX = $derived((sel & 15) * 8);
  const originY = $derived((sel >> 4) * 8);
  const flagsByte = $derived.by(() => { app.rev.gfx; return app.cart.flags[sel]; });

  const TOOLS = [
    ['pencil', 'Pencil', 'P', '✎'], ['eraser', 'Eraser', 'E', '⌫'], ['fill', 'Fill', 'F', '▼'], ['line', 'Line', 'L', '╱'],
    ['rect', 'Rectangle', 'R', '▭'], ['rectf', 'Filled rectangle', 'Shift+R', '■'], ['circ', 'Ellipse', 'C', '◯'], ['circf', 'Filled ellipse', 'Shift+C', '●'],
    ['pick', 'Colour picker', 'I', '◉'], ['select', 'Select region', 'S', '⬚'],
  ];

  // ---------- history ----------
  const hist = new History(
    () => ({ g: app.cart.gfx.slice(), f: app.cart.flags.slice() }),
    (s) => { app.cart.gfx.set(s.g); app.cart.flags.set(s.f); app.touch('gfx'); redrawAll(); },
  );

  function commit() { hist.record(); app.touch('gfx'); redrawAll(); }

  // ---------- pixel access (region coords) ----------
  const gi = (x, y) => (originY + y) * 128 + originX + x;
  const inReg = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
  const getp = (x, y) => app.cart.gfx[gi(x, y)];
  const setp = (x, y, c) => { if (inReg(x, y)) app.cart.gfx[gi(x, y)] = c; };

  // ---------- rendering ----------
  function redrawEdit() {
    if (!editCv) return;
    const ctx = editCv.getContext('2d');
    const z = Z;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const c = getp(x, y);
      if (c === 0) { ctx.fillStyle = ((x + y) & 1) ? '#0f1630' : '#0b1126'; } else ctx.fillStyle = PALETTE_HEX[c];
      ctx.fillRect(x * z, y * z, z, z);
    }
    if (showGrid) {
      ctx.fillStyle = '#ffffff14';
      for (let i = 1; i < N; i++) { ctx.fillRect(i * z, 0, 1, EDIT); ctx.fillRect(0, i * z, EDIT, 1); }
      ctx.fillStyle = '#9be7f244';
      for (let i = 8; i < N; i += 8) { ctx.fillRect(i * z - 1, 0, 2, EDIT); ctx.fillRect(0, i * z - 1, EDIT, 2); }
    }
    if (selRect) {
      const a = Math.min(selRect.x0, selRect.x1), b = Math.max(selRect.x0, selRect.x1), c = Math.min(selRect.y0, selRect.y1), d = Math.max(selRect.y0, selRect.y1);
      ctx.strokeStyle = '#f4c34d'; ctx.setLineDash([6, 4]); ctx.lineWidth = 2;
      ctx.strokeRect(a * z + 1, c * z + 1, (b - a + 1) * z - 2, (d - c + 1) * z - 2);
      ctx.setLineDash([]);
    }
    if (hover && inReg(hover.x, hover.y) && !dragging) {
      ctx.strokeStyle = '#ffffffaa'; ctx.lineWidth = 1; ctx.strokeRect(hover.x * z + 0.5, hover.y * z + 0.5, z - 1, z - 1);
    }
  }
  function redrawSheet() {
    if (!sheetCv) return;
    const ctx = sheetCv.getContext('2d');
    const img = ctx.createImageData(128, 128);
    const g = app.cart.gfx;
    for (let i = 0; i < 16384; i++) {
      const c = g[i];
      let r, gg, b;
      if (c === 0) { const x = i & 127, y = i >> 7; const k = ((x >> 1) + (y >> 1)) & 1 ? 14 : 22; r = k; gg = k + 4; b = k + 18; }
      else [r, gg, b] = PALETTE_RGB[c];
      img.data[i * 4] = r; img.data[i * 4 + 1] = gg; img.data[i * 4 + 2] = b; img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    // selection frame
    ctx.strokeStyle = '#f4c34d'; ctx.lineWidth = 1;
    ctx.strokeRect(originX + 0.5, originY + 0.5, N - 1, N - 1);
    ctx.strokeStyle = '#000'; ctx.strokeRect(originX - 0.5, originY - 0.5, N + 1, N + 1);
  }
  function redrawPreview() {
    for (const [cv, sc] of [[prevCv1, 1], [prevCv2, 3]]) {
      if (!cv) continue;
      const ctx = cv.getContext('2d');
      ctx.fillStyle = bgPreview === 'dark' ? '#262a55' : bgPreview === 'light' ? '#9be7f2' : '#3d9ae8';
      ctx.fillRect(0, 0, cv.width, cv.height);
      const img = ctx.createImageData(N, N);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const c = getp(x, y); const o = (y * N + x) * 4;
        if (c === 0) { img.data[o + 3] = 0; continue; }
        img.data[o] = PALETTE_RGB[c][0]; img.data[o + 1] = PALETTE_RGB[c][1]; img.data[o + 2] = PALETTE_RGB[c][2]; img.data[o + 3] = 255;
      }
      const tmp = document.createElement('canvas'); tmp.width = N; tmp.height = N; tmp.getContext('2d').putImageData(img, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(tmp, 0, 0, cv.width, cv.height);
      void sc;
    }
  }
  function redrawAll() { redrawEdit(); redrawSheet(); redrawPreview(); }

  $effect(() => { app.rev.gfx; app.rev.cart; sel; bsize; selRect; showGrid; bgPreview; if (editCv && app.tab === 'sprites') untrack(redrawAll); });
  $effect(() => { app.rev.cart; hist.reset(); });

  // ---------- pointer ----------
  function ptr(e) {
    const r = editCv.getBoundingClientRect();
    return { x: Math.floor(((e.clientX - r.left) / r.width) * N), y: Math.floor(((e.clientY - r.top) / r.height) * N) };
  }
  function paint(x, y, c) { setp(x, y, c); }
  function onDown(e) {
    editCv.setPointerCapture?.(e.pointerId);
    const p = ptr(e);
    const right = e.button === 2;
    const col = right ? color2 : color;
    if (e.altKey || tool === 'pick') { if (inReg(p.x, p.y)) { if (right) color2 = getp(p.x, p.y); else color = getp(p.x, p.y); } if (tool === 'pick' && !e.altKey) return; return; }
    if (tool === 'select') { dragging = { kind: 'select', x0: p.x, y0: p.y }; selRect = { x0: p.x, y0: p.y, x1: p.x, y1: p.y }; return; }
    if (tool === 'fill') {
      flood(p.x, p.y, N, N, getp, setp, tool === 'fill' ? col : col);
      commit(); return;
    }
    if (tool === 'pencil' || tool === 'eraser') {
      const c = tool === 'eraser' ? 0 : col;
      dragging = { kind: 'free', last: p, c };
      paint(p.x, p.y, c);
      redrawEdit(); redrawSheet(); redrawPreview();
      return;
    }
    // shapes
    dragging = { kind: 'shape', x0: p.x, y0: p.y, base: app.cart.gfx.slice(), c: col };
    shape(p);
  }
  function shape(p) {
    const d = dragging;
    app.cart.gfx.set(d.base);
    const plot = (x, y) => setp(x, y, d.c);
    if (tool === 'line') lineAlg(d.x0, d.y0, p.x, p.y, plot);
    else if (tool === 'rect' || tool === 'rectf') rectAlg(d.x0, d.y0, p.x, p.y, tool === 'rectf', plot);
    else if (tool === 'circ' || tool === 'circf') ellAlg(d.x0, d.y0, p.x, p.y, tool === 'circf', plot);
    redrawEdit(); redrawSheet(); redrawPreview();
  }
  function onMove(e) {
    const p = ptr(e);
    hover = p;
    if (!dragging) { redrawEdit(); return; }
    const d = dragging;
    if (d.kind === 'free') {
      lineAlg(d.last.x, d.last.y, p.x, p.y, (x, y) => paint(x, y, d.c));
      d.last = p;
      redrawEdit(); redrawSheet(); redrawPreview();
    } else if (d.kind === 'shape') shape(p);
    else if (d.kind === 'select') { selRect = { x0: d.x0, y0: d.y0, x1: Math.max(0, Math.min(N - 1, p.x)), y1: Math.max(0, Math.min(N - 1, p.y)) }; }
  }
  function onUp(e) {
    if (!dragging) return;
    const d = dragging; dragging = null;
    if (d.kind === 'select') { if (selRect && selRect.x0 === selRect.x1 && selRect.y0 === selRect.y1 && d.x0 === selRect.x1 && d.y0 === selRect.y1) { /* single click: keep 1px selection */ } return; }
    commit();
  }
  function onLeave() { hover = null; if (!dragging) redrawEdit(); }

  function pickSprite(e) {
    const r = sheetCv.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * 16), y = Math.floor(((e.clientY - r.top) / r.height) * 16);
    selectSprite(Math.max(0, Math.min(15, y)) * 16 + Math.max(0, Math.min(15, x)));
  }
  function selectSprite(n) {
    let x = n & 15, y = n >> 4;
    x = Math.min(x, 16 - bsize); y = Math.min(y, 16 - bsize);
    sel = y * 16 + x; selRect = null;
  }
  function setBsize(s) { bsize = s; selectSprite(sel); selRect = null; }

  // ---------- transforms ----------
  function bounds() {
    if (selRect) return { a: Math.min(selRect.x0, selRect.x1), b: Math.max(selRect.x0, selRect.x1), c: Math.min(selRect.y0, selRect.y1), d: Math.max(selRect.y0, selRect.y1) };
    return { a: 0, b: N - 1, c: 0, d: N - 1 };
  }
  function grab(bd) { const w = bd.b - bd.a + 1, h = bd.d - bd.c + 1; const o = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) o[y * w + x] = getp(bd.a + x, bd.c + y); return { w, h, data: o }; }
  function putBack(bd, o, w = o.w, h = o.h) { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) setp(bd.a + x, bd.c + y, o.data[y * w + x]); }
  function flip(h) {
    const bd = bounds(); const g = grab(bd); const o = { w: g.w, h: g.h, data: new Uint8Array(g.data.length) };
    for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) o.data[y * g.w + x] = h ? g.data[y * g.w + (g.w - 1 - x)] : g.data[(g.h - 1 - y) * g.w + x];
    putBack(bd, o); commit();
  }
  function rotate() {
    const bd = bounds(); const g = grab(bd);
    const s = Math.min(g.w, g.h);
    const o = { w: s, h: s, data: new Uint8Array(s * s) };
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) o.data[x * s + (s - 1 - y)] = g.data[y * g.w + x];
    putBack(bd, o); commit();
  }
  function shift(dx, dy) {
    const bd = bounds(); const g = grab(bd); const o = { w: g.w, h: g.h, data: new Uint8Array(g.data.length) };
    for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) o.data[((y + dy + g.h) % g.h) * g.w + ((x + dx + g.w) % g.w)] = g.data[y * g.w + x];
    putBack(bd, o); commit();
  }
  function clearRegion() { const bd = bounds(); const g = grab(bd); g.data.fill(0); putBack(bd, g); commit(); }
  function copy(cut) {
    const bd = bounds(); clip = grab(bd);
    app.status = `Copied ${clip.w}×${clip.h} pixels${cut ? ' (cut)' : ''}.`;
    if (cut) clearRegion();
  }
  function paste() {
    if (!clip) { app.status = 'Clipboard is empty.'; return; }
    const bd = selRect ? bounds() : { a: 0, c: 0 };
    putBack({ a: bd.a, c: bd.c }, clip); commit();
  }
  function invertColors() { const bd = bounds(); const g = grab(bd); for (let i = 0; i < g.data.length; i++) if (g.data[i]) g.data[i] = 15 - g.data[i] || 1; putBack(bd, g); commit(); }
  function toggleFlag(b) {
    const mask = 1 << b; const first = !(app.cart.flags[sel] & mask);
    for (let j = 0; j < bsize; j++) for (let i = 0; i < bsize; i++) { const n = sel + j * 16 + i; if (first) app.cart.flags[n] |= mask; else app.cart.flags[n] &= ~mask; }
    commit();
  }

  // ---------- import / export ----------
  async function importImage() {
    try {
      const f = await openFile('image/*,.png,.gif,.jpg,.jpeg,.webp', [{ description: 'Image', accept: { 'image/*': ['.png', '.gif', '.jpg', '.jpeg', '.webp'] } }]);
      if (!f) return;
      const bmp = await createImageBitmap(new Blob([f.bytes]));
      const cv = document.createElement('canvas'); cv.width = 128; cv.height = 128;
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      const sc = Math.min(1, 128 / bmp.width, 128 / bmp.height);
      ctx.drawImage(bmp, 0, 0, Math.round(bmp.width * sc), Math.round(bmp.height * sc));
      const d = ctx.getImageData(0, 0, 128, 128).data;
      const g = app.cart.gfx;
      for (let i = 0; i < 16384; i++) {
        if (d[i * 4 + 3] < 128) { g[i] = 0; continue; }
        let best = 1, bd = 1e9;
        for (let c = 1; c < 16; c++) { const p = PALETTE_RGB[c]; const e = (p[0] - d[i * 4]) ** 2 + (p[1] - d[i * 4 + 1]) ** 2 + (p[2] - d[i * 4 + 2]) ** 2; if (e < bd) { bd = e; best = c; } }
        g[i] = best;
      }
      commit();
      app.toast(`Imported ${f.name} onto the sprite sheet (nearest palette colours).`, 'ok');
    } catch (e) { app.toast('Could not import image: ' + e.message, 'error'); }
  }
  async function exportSheet() {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 512;
    const ctx = cv.getContext('2d'); ctx.imageSmoothingEnabled = false;
    const small = document.createElement('canvas'); small.width = 128; small.height = 128;
    const sctx = small.getContext('2d'); const img = sctx.createImageData(128, 128);
    for (let i = 0; i < 16384; i++) { const c = app.cart.gfx[i]; img.data.set([...PALETTE_RGB[c], c === 0 ? 0 : 255], i * 4); }
    sctx.putImageData(img, 0, 0); ctx.drawImage(small, 0, 0, 512, 512);
    const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
    const res = await saveFile(blob, app.safeName() + '-sprites.png', [{ description: 'PNG image', accept: { 'image/png': ['.png'] } }]);
    if (res) app.toast('Sprite sheet exported: ' + res.name, 'ok');
  }

  // ---------- keyboard ----------
  function onKey(e) {
    if (app.tab !== 'sprites' || app.modal || app.confirm) return;
    const t = e.target && e.target.tagName;
    if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT') return;
    const ctrl = e.ctrlKey || e.metaKey; const k = e.key.toLowerCase();
    if (ctrl) {
      if (k === 'c') { e.preventDefault(); copy(false); } else if (k === 'x') { e.preventDefault(); copy(true); } else if (k === 'v') { e.preventDefault(); paste(); }
      return;
    }
    if (e.altKey) return;
    const map = { p: 'pencil', e: 'eraser', f: 'fill', l: 'line', i: 'pick', s: 'select' };
    if (k === 'r') tool = e.shiftKey ? 'rectf' : 'rect';
    else if (k === 'c') tool = e.shiftKey ? 'circf' : 'circ';
    else if (map[k]) tool = map[k];
    else if (k === 'h') flip(true);
    else if (k === 'v') flip(false);
    else if (k === 'o') rotate();
    else if (k === 'g') showGrid = !showGrid;
    else if (k === '[') color = (color + 15) % 16;
    else if (k === ']') color = (color + 1) % 16;
    else if (k === 'delete' || k === 'backspace') { clearRegion(); }
    else if (k === 'escape') { selRect = null; }
    else if (k === 'arrowleft' && e.shiftKey) shift(-1, 0);
    else if (k === 'arrowright' && e.shiftKey) shift(1, 0);
    else if (k === 'arrowup' && e.shiftKey) shift(0, -1);
    else if (k === 'arrowdown' && e.shiftKey) shift(0, 1);
    else if (k === 'arrowleft') selectSprite(Math.max(0, sel - 1));
    else if (k === 'arrowright') selectSprite(Math.min(255, sel + 1));
    else if (k === 'arrowup') selectSprite(Math.max(0, sel - 16));
    else if (k === 'arrowdown') selectSprite(Math.min(255, sel + 16));
    else return;
    e.preventDefault();
  }

  onMount(() => { app.register('sprites', hist); redrawAll(); });
</script>

<svelte:window onkeydown={onKey} />

<div class="se">
  <section class="left">
    <div class="toolbar">
      {#each TOOLS as [id, name, key, icon]}
        <button class="btn icon tl" class:on={tool === id} onclick={() => (tool = id)} title="{name} ({key})" aria-label={name} data-tool={id}>{icon}</button>
      {/each}
      <span class="sep"></span>
      <button class="btn small" onclick={() => flip(true)} title="Flip horizontally (H)">Flip H</button>
      <button class="btn small" onclick={() => flip(false)} title="Flip vertically (V)">Flip V</button>
      <button class="btn small" onclick={rotate} title="Rotate 90° (O)">Rot</button>
      <button class="btn small" onclick={() => shift(-1, 0)} title="Shift left (Shift+←)">←</button>
      <button class="btn small" onclick={() => shift(1, 0)} title="Shift right (Shift+→)">→</button>
      <button class="btn small" onclick={() => shift(0, -1)} title="Shift up (Shift+↑)">↑</button>
      <button class="btn small" onclick={() => shift(0, 1)} title="Shift down (Shift+↓)">↓</button>
      <button class="btn small danger" onclick={clearRegion} title="Clear (Delete)">Clear</button>
    </div>
    <div class="canvaswrap">
      <canvas
        bind:this={editCv}
        width={EDIT}
        height={EDIT}
        class="edit"
        aria-label="Sprite pixel editor"
        onpointerdown={onDown}
        onpointermove={onMove}
        onpointerup={onUp}
        onpointerleave={onLeave}
        oncontextmenu={(e) => e.preventDefault()}
      ></canvas>
    </div>
    <div class="under">
      <span class="label">Sprite</span> <b class="num">{sel}</b>
      <span class="label">Pos</span> <span class="num">{originX},{originY}</span>
      {#if hover && inReg(hover.x, hover.y)}<span class="label">Pixel</span> <span class="num">{hover.x},{hover.y} = {getp(hover.x, hover.y)} {PALETTE_NAMES[getp(hover.x, hover.y)]}</span>{/if}
      <span class="sp"></span>
      <button class="btn small" class:on={showGrid} onclick={() => (showGrid = !showGrid)} title="Grid (G)">Grid</button>
    </div>
    <div class="box">
      <div class="label">Palette <span class="dimt">left click = draw, right click = alt</span></div>
      <div class="pal" role="listbox" aria-label="Palette">
        {#each PALETTE_HEX as hex, i}
          <button class="sw" class:c1={color === i} class:c2={color2 === i} style="background:{hex}" title="{i} {PALETTE_NAMES[i]}" aria-label="Colour {i} {PALETTE_NAMES[i]}" data-color={i}
            onclick={() => (color = i)} oncontextmenu={(e) => { e.preventDefault(); color2 = i; }}><i>{i === 0 ? '∅' : ''}</i></button>
        {/each}
      </div>
      <div class="cur"><span class="chip" style="background:{PALETTE_HEX[color]}"></span> {color} {PALETTE_NAMES[color]} <span class="chip" style="background:{PALETTE_HEX[color2]}"></span> alt {color2}</div>
    </div>

  </section>

  <section class="right">
    <div class="box">
      <div class="label">Sprite sheet <span class="dimt">click to select</span></div>
      <canvas bind:this={sheetCv} width="128" height="128" class="sheet" aria-label="Sprite sheet" onpointerdown={pickSprite}></canvas>
      <div class="row">
        <span class="label">Edit size</span>
        {#each [1, 2, 4] as s}<button class="btn small" class:on={bsize === s} onclick={() => setBsize(s)} data-bsize={s}>{s}×{s}</button>{/each}
      </div>
    </div>

    <div class="box">
      <div class="label">Flags <span class="dimt">sprite {sel}{bsize > 1 ? '…' : ''} · value {flagsByte}</span></div>
      <div class="flags">
        {#each [0, 1, 2, 3, 4, 5, 6, 7] as b}
          <button class="fl" class:on={(flagsByte >> b) & 1} onclick={() => toggleFlag(b)} title="Flag bit {b} (fget(n,{b}))" aria-label="Flag {b}">{b}</button>
        {/each}
      </div>
    </div>

    <div class="box">
      <div class="label">Preview
        {#each ['dark', 'light', 'sky'] as bg}<button class="mini" class:on={bgPreview === bg} onclick={() => (bgPreview = bg)} aria-label="{bg} background">{bg[0]}</button>{/each}
      </div>
      <div class="prev">
        <canvas bind:this={prevCv1} width={N} height={N} style="width:{N}px;height:{N}px"></canvas>
        <canvas bind:this={prevCv2} width={N * 3} height={N * 3} style="width:{Math.min(N * 3, 96)}px;height:{Math.min(N * 3, 96)}px"></canvas>
      </div>
    </div>

    <div class="box acts">
      <button class="btn small" onclick={() => copy(false)} title="Copy (Ctrl+C)">Copy</button>
      <button class="btn small" onclick={() => copy(true)} title="Cut (Ctrl+X)">Cut</button>
      <button class="btn small" onclick={paste} title="Paste (Ctrl+V)">Paste</button>
      <button class="btn small" onclick={() => hist.undo()} title="Undo (Ctrl+Z)">↶</button>
      <button class="btn small" onclick={() => hist.redo()} title="Redo (Ctrl+Y)">↷</button>
      <button class="btn small" onclick={importImage} title="Import any image, quantised to the palette">Import img</button>
      <button class="btn small" onclick={exportSheet}>Export PNG</button>
    </div>
  </section>
</div>

<style>
  .se { display: flex; gap: 14px; padding: 12px; flex: 1; min-width: 0; overflow: auto; align-items: flex-start; }
  .left { display: flex; flex-direction: column; gap: 8px; flex: none; }
  .toolbar { display: flex; flex-wrap: wrap; gap: 4px; max-width: 480px; align-items: center; }
  .tl { font-size: 14px; font-family: var(--mono); padding: 0; width: 30px; }
  .sep { width: 8px; }
  .canvaswrap { border: 3px solid var(--line2); background: #000; line-height: 0; box-shadow: 0 4px 0 #04081c; }
  canvas.edit { width: 480px; height: 480px; cursor: crosshair; touch-action: none; }
  .under { display: flex; gap: 8px; align-items: center; font-size: 11px; flex-wrap: wrap; }
  .num { color: var(--beak); font-family: var(--mono); }
  .sp { flex: 1; }
  .right { display: flex; flex-direction: column; gap: 10px; width: 400px; flex: none; }
  .box { background: var(--bg2); border: 2px solid var(--line); padding: 8px; display: flex; flex-direction: column; gap: 6px; }
  .dimt { color: var(--dim); text-transform: none; font-family: var(--mono); letter-spacing: 0; margin-left: 6px; }
  .pal { display: grid; grid-template-columns: repeat(16, 1fr); gap: 3px; }
  .left .box { width: 486px; }
  .sw { aspect-ratio: 1; border: 2px solid #000; cursor: pointer; position: relative; padding: 0; color: #fff8; }
  .sw.c1 { outline: 3px solid var(--beak); outline-offset: 1px; z-index: 2; }
  .sw.c2 { box-shadow: inset 0 0 0 3px #fff; }
  .sw i { font-style: normal; font-size: 12px; }
  .cur { display: flex; gap: 8px; align-items: center; color: var(--muted); }
  .chip { width: 14px; height: 14px; border: 2px solid #000; display: inline-block; }
  canvas.sheet { width: 384px; height: 384px; align-self: center; cursor: pointer; border: 2px solid #000; box-shadow: 0 0 0 2px var(--line); }
  .row { display: flex; gap: 6px; align-items: center; }
  .flags { display: flex; gap: 4px; }
  .fl { width: 30px; height: 26px; background: var(--bg0); border: 2px solid var(--line); color: var(--dim); cursor: pointer; font-family: var(--pixel); }
  .fl.on { background: var(--kelp); color: #04140a; border-color: #8cf0b0; }
  .prev { display: flex; gap: 16px; align-items: flex-end; min-height: 40px; }
  .prev canvas { image-rendering: pixelated; border: 1px dashed var(--line2); }
  .mini { width: 20px; height: 18px; margin-left: 4px; background: var(--bg0); border: 1px solid var(--line2); color: var(--muted); cursor: pointer; font-size: 10px; padding: 0; }
  .mini.on { background: var(--sky); color: #04122a; }
  .acts { flex-direction: row; flex-wrap: wrap; }
</style>
