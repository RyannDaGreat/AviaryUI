<script>
  import { onMount } from 'svelte';
  import { doc, ui, live, engine, handles, reportPlotErrors, applyDragEdits, dragTablePoint, DEFAULT_VIEW, toast } from '../store.svelte.js';
  import { makeView, toPx, toPy, toWx, toWy, fmtCoord, viewKey } from '../engine/plot.js';
  import { THEMES, drawPrims } from '../engine/draw.js';
  import { buildScene, hitTest } from '../engine/scene.js';
  import { computePOIs } from '../engine/poi.js';
  import Icon from './Icon.svelte';

  let { theme = 'light' } = $props();

  let box = $state(null);
  let cvs = $state(null);
  let ov = $state(null);
  let w = $state(800);
  let h = $state(600);
  let dpr = 1;
  let coordText = $state('');
  let cursor = $state('grab');

  // ---------- drawing ----------
  let drawQueued = false;
  let wantQ = 1;
  let settleTimer = 0;
  let lastScene = null;
  let lastView = null;
  let hover = null;
  let poiFor = null;
  let poiPts = [];
  let poiKey = '';
  let pinned = new Set();
  let hoverPoi = -1;
  let drawFailed = false;

  function scheduleDraw(q) {
    if (q === 0) wantQ = 0;
    if (!drawQueued) { drawQueued = true; requestAnimationFrame(doDraw); }
  }
  function doDraw() {
    drawQueued = false;
    const q = wantQ;
    wantQ = 1;
    const t0 = performance.now();
    draw(q);
    handles.lastDrawMs = performance.now() - t0;
    (handles.drawLog ||= []).push([q, handles.lastDrawMs]);
    if (handles.drawLog.length > 400) handles.drawLog.shift();
    if (q === 0) {
      clearTimeout(settleTimer);
      settleTimer = setTimeout(() => scheduleDraw(1), 150);
    }
  }
  function curView() {
    return makeView(doc.view.cx, doc.view.cy, doc.view.sx, doc.view.sy, w, h);
  }
  function draw(q) {
    if (!cvs) return;
    const view = curView();
    const th = THEMES[theme] || THEMES.light;
    let scene;
    try { scene = buildScene(engine, doc.items, view, doc.settings, th, q); }
    catch (e) { console.error('draw failed', e); if (!drawFailed) { drawFailed = true; toast(`Drawing failed: ${e.message}`, 'error', 8000); } return; }
    lastScene = scene; lastView = view;
    handles.lastQuality = q; handles.drawCount = (handles.drawCount || 0) + 1;
    reportPlotErrors(scene.errors);
    const ctx = cvs.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = th.bg;
    ctx.fillRect(0, 0, w, h);
    drawPrims(ctx, scene.prims, th, view);
    if (q === 1) refreshPOI();
    drawOverlay();
  }

  function dec() {
    const v = lastView || curView();
    return Math.max(0, Math.min(10, Math.ceil(Math.log10(Math.max(v.sx, v.sy))) + 1));
  }
  const fmtAt = (v) => (Number.isFinite(v) ? String(parseFloat(v.toFixed(dec() + 1))) : '—').replace('-', '−');

  function bubble(ctx, th, x, y, lines, color) {
    ctx.save();
    ctx.font = '600 12.5px system-ui, -apple-system, "Segoe UI", sans-serif';
    const pad = 7, lh = 16;
    const wd = Math.max(...lines.map((l) => ctx.measureText(l).width)) + pad * 2;
    const ht = lines.length * lh + pad * 2 - 4;
    let bx = x + 10, by = y - ht - 10;
    if (bx + wd > w - 4) bx = x - wd - 10;
    if (by < 4) by = y + 12;
    ctx.shadowColor = 'rgba(0,0,0,0.25)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 2;
    ctx.fillStyle = th.name === 'dark' ? '#1b2c40' : '#ffffff';
    ctx.strokeStyle = color; ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(bx, by, wd, ht, 7);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.stroke();
    ctx.fillStyle = th.name === 'dark' ? '#e4edf6' : '#17222d';
    ctx.textBaseline = 'top';
    lines.forEach((l, i) => { ctx.fillStyle = i === 0 && lines.length > 1 ? color : (th.name === 'dark' ? '#e4edf6' : '#17222d'); ctx.fillText(l, bx + pad, by + pad - 1 + i * lh); });
    ctx.restore();
  }

  const POI_NAMES = { root: 'x-intercept', yint: 'y-intercept', max: 'Maximum', min: 'Minimum', int: 'Intersection' };

  function drawOverlay() {
    if (!ov || !lastView) return;
    const ctx = ov.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const th = THEMES[theme] || THEMES.light;
    const view = lastView;
    if (ui.selectedId && lastScene) {
      ctx.save();
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      for (const p of lastScene.prims) {
        if (p.nodeId !== ui.selectedId) continue;
        if (p.k === 'poly') {
          ctx.strokeStyle = p.color; ctx.globalAlpha = 0.22; ctx.lineWidth = p.w + 7;
          ctx.beginPath();
          for (const l of p.lines) { ctx.moveTo(l[0], l[1]); for (let i = 2; i < l.length; i += 2) ctx.lineTo(l[i], l[i + 1]); }
          ctx.stroke();
        } else if (p.k === 'dots') {
          ctx.fillStyle = p.color; ctx.globalAlpha = 0.25;
          for (let i = 0; i < p.pts.length; i += 2) { ctx.beginPath(); ctx.arc(p.pts[i], p.pts[i + 1], p.r + 5, 0, Math.PI * 2); ctx.fill(); }
        }
      }
      ctx.restore();
    }
    poiPts.forEach((p, i) => {
      const x = toPx(view, p.x), y = toPy(view, p.y);
      ctx.save();
      ctx.fillStyle = th.bg; ctx.strokeStyle = th.name === 'dark' ? '#cfd9e4' : '#4a5a6c'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, i === hoverPoi ? 7 : 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    });
    poiPts.forEach((p, i) => {
      if (i === hoverPoi || pinned.has(i)) {
        bubble(ctx, th, toPx(view, p.x), toPy(view, p.y), [POI_NAMES[p.kind] || 'Point', `(${fmtAt(p.x)}, ${fmtAt(p.y)})`], '#6b7a8c');
      }
    });
    if (hover && hoverPoi < 0) {
      ctx.save();
      ctx.fillStyle = th.bg; ctx.strokeStyle = hover.color; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(hover.x, hover.y, 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
      bubble(ctx, th, hover.x, hover.y, [`(${fmtAt(toWx(view, hover.x))}, ${fmtAt(toWy(view, hover.y))})`], hover.color);
    }
  }

  // ---------- points of interest ----------
  function poiAt(px, py) {
    if (!lastView) return -1;
    let best = -1, bd = 10;
    poiPts.forEach((p, i) => {
      const d = Math.hypot(toPx(lastView, p.x) - px, toPy(lastView, p.y) - py);
      if (d < bd) { bd = d; best = i; }
    });
    return best;
  }
  function computePoiFor(prim, wx, wy) {
    poiFor = { plot: prim.plot, nodeId: prim.nodeId, wx, wy };
    runPOI();
  }
  function runPOI() {
    if (!poiFor || !lastScene) { poiPts = []; return; }
    const prim = lastScene.prims.find((p) => p.plot === poiFor.plot && p.k === 'poly') || lastScene.prims.find((p) => p.plot === poiFor.plot);
    if (!prim) { poiPts = []; poiFor = null; return; }
    try {
      poiPts = computePOIs(engine, doc.items, lastScene.prims, { prim }, lastView, poiFor.wx, poiFor.wy);
    } catch (e) { console.error('POI failed', e); poiPts = []; }
    poiKey = viewKey(lastView) + '|' + live.rev;
    handles.poi = poiPts.map((p) => ({ x: p.x, y: p.y, kind: p.kind }));
    const keep = new Set();
    pinned.forEach((i) => { if (i < poiPts.length) keep.add(i); });
    pinned = keep;
  }
  function refreshPOI() {
    if (!poiFor) return;
    if (ui.selectedId !== poiFor.nodeId) { poiFor = null; poiPts = []; handles.poi = []; pinned = new Set(); return; }
    const key = viewKey(lastView) + '|' + live.rev;
    if (key !== poiKey) runPOI();
  }
  $effect(() => {
    // clear points of interest when the selection moves elsewhere
    const sel = ui.selectedId;
    if (poiFor && sel !== poiFor.nodeId) { poiFor = null; poiPts = []; pinned = new Set(); drawOverlay(); }
    else if (sel !== null || poiPts.length) drawOverlay();
  });

  // ---------- view animation ----------
  let tv = null; // target view (+ optional anchor)
  let animRaf = 0;
  let inertia = null;
  const clampScale = (s) => Math.min(1e7, Math.max(1e-5, s));

  function startAnim() { if (!animRaf) { lastAnimT = 0; animRaf = requestAnimationFrame(animStep); } }
  function stopAnim() { if (animRaf) cancelAnimationFrame(animRaf); animRaf = 0; tv = null; inertia = null; }
  let lastAnimT = 0;
  function animStep(now) {
    animRaf = 0;
    const v = doc.view;
    // frame-rate independent: advance by elapsed time, not by frame count
    const dt = Math.min(100, Math.max(1, lastAnimT ? now - lastAnimT : 16));
    lastAnimT = now;
    if (inertia) {
      v.cx -= (inertia.vx * dt) / v.sx;
      v.cy += (inertia.vy * dt) / v.sy;
      const f = Math.pow(0.92, dt / 16);
      inertia.vx *= f; inertia.vy *= f;
      if (Math.hypot(inertia.vx, inertia.vy) < 0.02) inertia = null;
    }
    if (tv) {
      const k = 1 - Math.exp(-dt / 55);
      const lerpLog = (a, b) => Math.exp(Math.log(a) + (Math.log(b) - Math.log(a)) * k);
      v.sx = lerpLog(v.sx, tv.sx);
      v.sy = lerpLog(v.sy, tv.sy);
      if (tv.anchor) {
        v.cx = tv.anchor.wx - (tv.anchor.px - w / 2) / v.sx;
        v.cy = tv.anchor.wy + (tv.anchor.py - h / 2) / v.sy;
      } else {
        v.cx += (tv.cx - v.cx) * k;
        v.cy += (tv.cy - v.cy) * k;
      }
      const close = Math.abs(Math.log(v.sx / tv.sx)) < 1e-3 && Math.abs(Math.log(v.sy / tv.sy)) < 1e-3 &&
        (tv.anchor ? true : Math.abs(v.cx - tv.cx) * v.sx < 0.3 && Math.abs(v.cy - tv.cy) * v.sy < 0.3);
      if (close) {
        v.sx = tv.sx; v.sy = tv.sy;
        if (tv.anchor) {
          v.cx = tv.anchor.wx - (tv.anchor.px - w / 2) / v.sx;
          v.cy = tv.anchor.wy + (tv.anchor.py - h / 2) / v.sy;
        } else { v.cx = tv.cx; v.cy = tv.cy; }
        tv = null;
      }
    }
    if (tv || inertia) animRaf = requestAnimationFrame(animStep);
    else lastAnimT = 0;
  }
  function ensureTarget() {
    if (!tv) tv = { cx: doc.view.cx, cy: doc.view.cy, sx: doc.view.sx, sy: doc.view.sy };
  }
  function zoomAt(px, py, f, axes = 'xy') {
    ensureTarget();
    const wxa = tv.anchor ? tv.anchor.wx : tv.cx + (px - w / 2) / tv.sx;
    const wya = tv.anchor ? tv.anchor.wy : tv.cy - (py - h / 2) / tv.sy;
    // keep the anchor stable across consecutive wheel events when the pointer has not moved
    let ax = px, ay = py, awx = tv.cx + (px - w / 2) / tv.sx, awy = tv.cy - (py - h / 2) / tv.sy;
    if (tv.anchor && Math.abs(tv.anchor.px - px) < 1.5 && Math.abs(tv.anchor.py - py) < 1.5) { ax = tv.anchor.px; ay = tv.anchor.py; awx = wxa; awy = wya; }
    if (axes.includes('x')) tv.sx = clampScale(tv.sx * f);
    if (axes.includes('y')) tv.sy = clampScale(tv.sy * f);
    tv.cx = awx - (ax - w / 2) / tv.sx;
    tv.cy = awy + (ay - h / 2) / tv.sy;
    tv.anchor = { px: ax, py: ay, wx: awx, wy: awy };
    inertia = null;
    startAnim();
  }
  function animateTo(t) {
    tv = { cx: t.cx, cy: t.cy, sx: clampScale(t.sx), sy: clampScale(t.sy) };
    inertia = null;
    startAnim();
  }
  function panByPx(dx, dy) {
    ensureTarget();
    tv.anchor = null;
    tv.cx -= dx / tv.sx; tv.cy += dy / tv.sy;
    startAnim();
  }
  function reset() { animateTo({ ...DEFAULT_VIEW }); }
  function fit() {
    if (!lastScene) return;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of lastScene.prims) {
      if (p.k === 'dots' && p.world) {
        for (let i = 0; i < p.world.length; i += 2) {
          x0 = Math.min(x0, p.world[i]); x1 = Math.max(x1, p.world[i]); y0 = Math.min(y0, p.world[i + 1]); y1 = Math.max(y1, p.world[i + 1]);
        }
      } else if (p.k === 'fillpoly') {
        for (let i = 0; i < p.pts.length; i += 2) {
          const X = toWx(lastView, p.pts[i]), Y = toWy(lastView, p.pts[i + 1]);
          x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y);
        }
      }
    }
    if (!Number.isFinite(x0)) { toast('Nothing to fit yet. Add points or a table. Showing the default view.', 'info', 3000); reset(); return; }
    const pad = 0.12;
    let dx = (x1 - x0) || 2, dy = (y1 - y0) || 2;
    const sx = (w * (1 - 2 * pad)) / dx, sy = (h * (1 - 2 * pad)) / dy;
    const lock = doc.settings.lockRatio;
    const s = Math.min(sx, sy);
    animateTo({ cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, sx: lock ? s : sx, sy: lock ? s : sy });
  }

  // ---------- pointer interaction ----------
  const pointers = new Map();
  let mode = null;
  let start = null;
  let dragCtx = null;
  let pinch = null;
  let samples = [];
  let hoverRaf = 0;

  function pos(e) {
    const r = ov.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }
  function onDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    ov.setPointerCapture(e.pointerId);
    ov.focus({ preventScroll: true });
    const [px, py] = pos(e);
    pointers.set(e.pointerId, { x: px, y: py });
    stopAnim();
    ui.openMenu = null;
    if (pointers.size === 2) { startPinch(); return; }
    if (pointers.size > 2) return;
    const hit = lastScene ? hitTest(lastScene.prims, px, py, e.pointerType === 'touch' ? 14 : 9) : null;
    if (hit && hit.type === 'dot' && hit.prim.draggable && poiAt(px, py) < 0) {
      mode = 'drag';
      dragCtx = { prim: hit.prim, index: hit.index, moved: false };
      ui.selectedId = hit.prim.nodeId;
      cursor = 'grabbing';
      return;
    }
    mode = 'pan';
    start = { px, py, cx: doc.view.cx, cy: doc.view.cy, moved: false, hit, t: performance.now() };
    samples = [{ t: start.t, x: px, y: py }];
    cursor = 'grabbing';
  }
  function startPinch() {
    const [a, b] = [...pointers.values()];
    const d0 = Math.hypot(a.x - b.x, a.y - b.y) || 1;
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const v = doc.view;
    pinch = { d0, sx0: v.sx, sy0: v.sy, wx: v.cx + (mx - w / 2) / v.sx, wy: v.cy - (my - h / 2) / v.sy };
    mode = 'pinch';
    start = null;
  }
  function onMove(e) {
    const [px, py] = pos(e);
    if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: px, y: py });
    if (lastView) coordText = `${fmtAt(toWx(lastView, px))}, ${fmtAt(toWy(lastView, py))}`;
    if (mode === 'pinch' && pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const f = d / pinch.d0;
      const v = doc.view;
      v.sx = clampScale(pinch.sx0 * f); v.sy = clampScale(pinch.sy0 * f);
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      v.cx = pinch.wx - (mx - w / 2) / v.sx;
      v.cy = pinch.wy + (my - h / 2) / v.sy;
      return;
    }
    if (mode === 'drag' && dragCtx) { doDrag(px, py); return; }
    if (mode === 'pan' && start) {
      const dx = px - start.px, dy = py - start.py;
      if (!start.moved && Math.hypot(dx, dy) > 4) start.moved = true;
      if (start.moved) {
        doc.view.cx = start.cx - dx / doc.view.sx;
        doc.view.cy = start.cy + dy / doc.view.sy;
        const now = performance.now();
        samples.push({ t: now, x: px, y: py });
        while (samples.length > 2 && now - samples[0].t > 120) samples.shift();
      }
      return;
    }
    if (!hoverRaf) hoverRaf = requestAnimationFrame(() => { hoverRaf = 0; updateHover(px, py); });
  }
  function updateHover(px, py) {
    if (!lastScene || mode) return;
    const pi = poiAt(px, py);
    const hit = pi >= 0 ? null : hitTest(lastScene.prims, px, py, 9);
    const prev = hoverPoi;
    hoverPoi = pi;
    if (pi >= 0) { hover = null; cursor = 'pointer'; }
    else if (hit) {
      hover = { x: hit.x, y: hit.y, color: hit.prim.color || '#2d70b3' };
      cursor = hit.type === 'dot' && hit.prim.draggable ? 'move' : 'pointer';
    } else { hover = null; cursor = 'grab'; }
    drawOverlay();
    void prev;
  }
  function onLeave() { hover = null; hoverPoi = -1; coordText = ''; drawOverlay(); }
  function doDrag(px, py) {
    const view = lastView || curView();
    const wx = toWx(view, px), wy = toWy(view, py);
    const { prim, index } = dragCtx;
    const d = dec();
    dragCtx.moved = true;
    if (prim.plot.type === 'tablecol') {
      dragTablePoint(prim.plot.itemId, prim.plot.xcol, prim.plot.ycol, prim.rows[index], wx, wy, d);
    } else {
      applyDragEdits(engine.dragEdits(prim.plot, wx, wy, d));
    }
  }
  function onUp(e) {
    const [px, py] = pos(e);
    const had = pointers.delete(e.pointerId);
    if (!had) return;
    try { ov.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    if (mode === 'pinch') {
      if (pointers.size === 1) {
        const [p] = [...pointers.values()];
        mode = 'pan';
        start = { px: p.x, py: p.y, cx: doc.view.cx, cy: doc.view.cy, moved: true, hit: null, t: performance.now() };
        samples = [];
      } else { mode = null; }
      cursor = 'grab';
      return;
    }
    if (mode === 'drag') { mode = null; dragCtx = null; cursor = 'move'; return; }
    if (mode === 'pan' && start) {
      if (!start.moved) onClick(px, py, start.hit);
      else if (samples.length >= 2) {
        const a = samples[0], b = samples[samples.length - 1];
        const dt = b.t - a.t;
        if (dt > 8 && performance.now() - b.t < 80) {
          const vx = (b.x - a.x) / dt, vy = (b.y - a.y) / dt;
          if (Math.hypot(vx, vy) > 0.25) { inertia = { vx: -vx, vy: -vy }; startAnim(); }
        }
      }
    }
    mode = null; start = null; cursor = 'grab';
  }
  function onClick(px, py, hit) {
    const pi = poiAt(px, py);
    if (pi >= 0) {
      const n = new Set(pinned);
      if (n.has(pi)) n.delete(pi); else n.add(pi);
      pinned = n;
      drawOverlay();
      return;
    }
    if (hit && (hit.type === 'curve' || hit.type === 'dot')) {
      ui.selectedId = hit.prim.nodeId;
      pinned = new Set();
      const view = lastView || curView();
      if (hit.prim.plot) computePoiFor(hit.prim, toWx(view, px), toWy(view, py));
      const row = document.querySelector(`[data-row="${hit.prim.nodeId}"]`);
      row?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      drawOverlay();
    } else {
      ui.selectedId = null; poiFor = null; poiPts = []; pinned = new Set();
      drawOverlay();
    }
  }
  function onWheel(e) {
    e.preventDefault();
    const [px, py] = pos(e);
    let dy = e.deltaY;
    if (e.deltaMode === 1) dy *= 16; else if (e.deltaMode === 2) dy *= 300;
    if (e.shiftKey && dy === 0) dy = e.deltaX;
    const k = e.ctrlKey ? 0.011 : 0.0017;
    const f = Math.exp(-dy * k);
    zoomAt(px, py, f, e.shiftKey ? 'x' : e.altKey ? 'y' : 'xy');
  }
  function onDbl(e) {
    const [px, py] = pos(e);
    zoomAt(px, py, 2);
  }
  function onKey(e) {
    const step = 70;
    switch (e.key) {
      case 'ArrowLeft': panByPx(step, 0); break;
      case 'ArrowRight': panByPx(-step, 0); break;
      case 'ArrowUp': panByPx(0, step); break;
      case 'ArrowDown': panByPx(0, -step); break;
      case '+': case '=': zoomAt(w / 2, h / 2, 1.4); break;
      case '-': case '_': zoomAt(w / 2, h / 2, 1 / 1.4); break;
      case '0': case 'Home': reset(); break;
      default: return;
    }
    e.preventDefault();
  }

  // ---------- lifecycle ----------
  let first = true;
  $effect(() => {
    const v = doc.view;
    void v.cx; void v.cy; void v.sx; void v.sy; void w; void h;
    scheduleDraw(first ? 1 : 0);
    first = false;
  });
  $effect(() => {
    void live.rev; void theme;
    const s = doc.settings;
    void s.showGrid; void s.showMinor; void s.showAxes; void s.showNumbers; void s.piX;
    scheduleDraw(1);
  });

  onMount(() => {
    dpr = window.devicePixelRatio || 1;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0].contentRect;
      const nw = Math.max(50, Math.round(r.width)), nh = Math.max(50, Math.round(r.height));
      dpr = window.devicePixelRatio || 1;
      for (const c of [cvs, ov]) { c.width = Math.round(nw * dpr); c.height = Math.round(nh * dpr); }
      w = nw; h = nh;
      handles.canvasSize = { w: nw, h: nh };
    });
    ro.observe(box);
    handles.canvasApi = {
      zoomBy: (f) => zoomAt(w / 2, h / 2, f),
      reset, fit,
      settle: () => { stopAnim(); scheduleDraw(1); },
      animateTo,
      panByPx,
      size: () => ({ w, h }),
    };
    ov.addEventListener('wheel', onWheel, { passive: false });
    return () => { ro.disconnect(); ov.removeEventListener('wheel', onWheel); stopAnim(); clearTimeout(settleTimer); handles.canvasApi = null; };
  });
</script>

<div class="stage" bind:this={box}>
  <canvas bind:this={cvs} class="layer" aria-hidden="true"></canvas>
  <canvas bind:this={ov} class="layer top" style="cursor:{cursor}" tabindex="0" aria-label="Graph. Drag to pan, scroll or pinch to zoom, arrow keys pan, plus and minus zoom."
    onpointerdown={onDown} onpointermove={onMove} onpointerup={onUp} onpointercancel={onUp} onpointerleave={onLeave} ondblclick={onDbl} onkeydown={onKey}></canvas>

  <div class="controls" role="toolbar" aria-label="Graph view controls">
    <button class="cbtn" title="Zoom in (+)" aria-label="Zoom in" onclick={() => handles.canvasApi?.zoomBy(1.5)}><Icon name="plus" /></button>
    <button class="cbtn" title="Zoom out (−)" aria-label="Zoom out" onclick={() => handles.canvasApi?.zoomBy(1 / 1.5)}><Icon name="minus" /></button>
    <button class="cbtn" title="Reset view (0)" aria-label="Reset view" onclick={reset}><Icon name="home" /></button>
    <button class="cbtn" title="Zoom to fit points" aria-label="Zoom to fit data" onclick={fit}><Icon name="fit" /></button>
    <button class="cbtn" title="Graph settings" aria-label="Graph settings" onclick={() => { ui.dialog = 'view'; }}><Icon name="gear" /></button>
  </div>
  <div class="coords" aria-live="off">{coordText}</div>
</div>

<style>
  .stage { position: relative; width: 100%; height: 100%; overflow: hidden; background: var(--panel); touch-action: none; }
  .layer { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
  .top { touch-action: none; outline: none; }
  .top:focus-visible { box-shadow: inset 0 0 0 2px var(--accent); }
  .controls {
    position: absolute; top: 12px; right: 12px; display: flex; flex-direction: column; gap: 6px; padding: 5px; border-radius: 12px;
    background: color-mix(in srgb, var(--panel) 90%, transparent); border: 1px solid var(--line); box-shadow: var(--shadow); backdrop-filter: blur(6px);
  }
  .cbtn { width: 34px; height: 34px; display: grid; place-items: center; border-radius: 9px; border: 0; background: transparent; padding: 0; }
  .cbtn:hover { background: var(--accent-soft); color: var(--accent); }
  .coords {
    position: absolute; left: 10px; bottom: 8px; padding: 2px 8px; border-radius: 999px; font-size: 12px; font-variant-numeric: tabular-nums;
    color: var(--muted); background: color-mix(in srgb, var(--panel) 85%, transparent); pointer-events: none;
  }
  .coords:empty { display: none; }
</style>
