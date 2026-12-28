<script>
  import { onMount, onDestroy, untrack } from 'svelte';
  import { TS, TILE_DEFS, ENT_DEFS, entRect, entSize, THEMES } from '../lib/defs.js';
  import { LAYERS, LAYER_NAMES, levelStats, validateLevel, serializeLevel } from '../lib/level.js';
  import { drawEditorView, drawEditorEnt, drawMinimap, blit, drawLayer } from '../lib/render.js';
  import { getTile, getSprite } from '../lib/art.js';
  import { backdropSkyColor } from '../lib/backdrops.js';
  import { prefs, savePrefs, toast } from '../lib/ui.svelte.js';
  import { lsSet } from '../lib/storage.js';
  import { sfx, resumeAudio } from '../lib/audio.js';
  import Ico from './Ico.svelte';
  import MenuBar from './MenuBar.svelte';
  import Palette from './Palette.svelte';
  import Inspector from './Inspector.svelte';

  let { editor, actions, blocked = false } = $props();
  const logoURL = getSprite('hero_idle', 0, 'ice').toDataURL();

  let canvas, wrap;
  let mini = $state(null);
  let cw = 0, ch = 0;
  let view = { x: 0, y: 0, z: 2 };
  let rev = $state(0);
  const ed0 = untrack(() => editor);
  let tool = $state(ed0.tool);
  let layer = $state(ed0.layer);
  let brush = $state(ed0.brush);
  let rectFilled = $state(ed0.rectFilled);
  let hover = $state({ x: -1, y: -1 });
  let zoomPct = $state(200);
  let showLayers = $state({ bg: true, main: true, fg: true, ents: true });
  let needDraw = true, raf = 0, lastMini = '';
  let spaceDown = false;
  let panning = null, drag = null, moving = null, pasting = $state(null);
  let lastHover = { x: 3, y: 3 };

  const theme = $derived((void rev, editor.level.theme));
  const level = $derived((void rev, editor.level));
  const selEnt = $derived((void rev, editor.selEnts.length === 1 ? editor.selEnts[0] : null));
  const hasSel = $derived((void rev, !!editor.sel || editor.selEnts.length > 0));
  const canUndo = $derived((void rev, editor.canUndo));
  const canRedo = $derived((void rev, editor.canRedo));
  const stats = $derived((void rev, levelStats(editor.level)));
  const dirty = $derived((void rev, editor.dirty));

  const TOOLS = [
    ['pencil', 'Pencil', 'B', 'pencil'], ['eraser', 'Eraser', 'E', 'eraser'], ['line', 'Line', 'L', 'line'], ['rect', 'Rectangle (Shift = hollow)', 'R', 'rect'],
    ['fill', 'Flood fill', 'F', 'fill'], ['select', 'Select / move / copy', 'S', 'select'], ['pick', 'Eyedropper', 'I', 'pick'],
    ['hand', 'Pan (or hold Space)', 'H', 'hand'], ['playfrom', 'Play-test from a clicked spot', 'T', 'flag'],
  ];

  function setTool(t) { tool = t; editor.tool = t; if (t !== 'select') { /* keep selection visible */ } if (pasting && t !== 'select') pasting = null; needDraw = true; }
  function setLayer(l) { layer = l; editor.layer = l; needDraw = true; }
  function setBrush(b) { brush = b; editor.brush = b; if (tool === 'eraser' || tool === 'hand' || tool === 'select' || tool === 'pick' || tool === 'playfrom') setTool('pencil'); needDraw = true; }

  // ------------------------------------------------------------- view
  function applyZoomLabel() { zoomPct = Math.round(view.z * 100 / 2); }
  function clampView() {
    const lw = editor.level.w * TS, lh = editor.level.h * TS;
    const vw = cw / view.z, vh = ch / view.z;
    view.x = Math.max(-vw * 0.6, Math.min(lw - vw * 0.4, view.x));
    view.y = Math.max(-vh * 0.6, Math.min(lh - vh * 0.4, view.y));
  }
  function zoomAt(sx, sy, factor) {
    const wx = view.x + sx / view.z, wy = view.y + sy / view.z;
    view.z = Math.max(0.3, Math.min(8, view.z * factor));
    view.x = wx - sx / view.z; view.y = wy - sy / view.z;
    clampView(); applyZoomLabel(); needDraw = true;
  }
  function setZoom(z) { zoomAt(cw / 2, ch / 2, z / view.z); }
  function fitView() {
    const lw = editor.level.w * TS, lh = editor.level.h * TS;
    view.z = Math.max(0.3, Math.min(6, Math.min(cw / lw, ch / lh) * 0.95));
    view.x = lw / 2 - cw / view.z / 2; view.y = lh / 2 - ch / view.z / 2;
    applyZoomLabel(); needDraw = true;
  }
  function centerOnStart() {
    const s = editor.level.ents.find((e) => e.type === 'start');
    view.z = 2;
    const sx = (s ? s.x : 3) * TS, sy = (s ? s.y : 3) * TS;
    const lh = editor.level.h * TS;
    view.x = Math.max(-16, sx - cw / view.z * 0.3); view.y = Math.max(-16, Math.min(lh - ch / view.z + 16, sy - ch / view.z * 0.6));
    clampView(); applyZoomLabel(); needDraw = true;
  }
  function centerOn(wx, wy) { view.x = wx - cw / view.z / 2; view.y = wy - ch / view.z / 2; clampView(); needDraw = true; }

  function local(e) { const r = canvas.getBoundingClientRect(); return { sx: e.clientX - r.left, sy: e.clientY - r.top }; }
  function cellOf(sx, sy) { return { x: Math.floor((view.x + sx / view.z) / TS), y: Math.floor((view.y + sy / view.z) / TS) }; }

  // ------------------------------------------------------------- pointer
  function ptrDown(e) {
    resumeAudio();
    canvas.focus({ preventScroll: true });
    const { sx, sy } = local(e);
    const c = cellOf(sx, sy);
    canvas.setPointerCapture(e.pointerId);
    const paintTool = ['pencil', 'eraser', 'line', 'rect', 'fill'].includes(tool);
    if (e.button === 1 || (e.button === 0 && (spaceDown || tool === 'hand')) || (e.button === 2 && !paintTool)) {
      panning = { sx, sy, vx: view.x, vy: view.y }; canvas.style.cursor = 'grabbing'; return;
    }
    if (pasting && e.button === 0) { editor.stamp(pasting, c.x - Math.floor(pasting.w / 2), c.y - Math.floor(pasting.h / 2), null, 'Paste'); return; }
    if (e.button === 2) {
      // right click erases with whichever drawing tool is active
      if (tool === 'pencil' || tool === 'eraser') { editor.beginStroke(true); editor.strokeTo(c.x, c.y); drag = { kind: 'stroke' }; }
      else if (tool === 'line' || tool === 'rect') drag = { kind: 'shape', erase: true, x0: c.x, y0: c.y, x1: c.x, y1: c.y };
      else if (tool === 'fill') { /* nothing */ }
      return;
    }
    if (e.button !== 0) return;
    switch (tool) {
      case 'pencil': case 'eraser':
        editor.beginStroke(tool === 'eraser'); editor.strokeTo(c.x, c.y); drag = { kind: 'stroke' }; break;
      case 'line': case 'rect':
        drag = { kind: 'shape', erase: false, x0: c.x, y0: c.y, x1: c.x, y1: c.y, hollow: e.shiftKey }; updatePreview(); break;
      case 'fill': editor.floodFill(c.x, c.y); break;
      case 'pick': pickAt(c); break;
      case 'playfrom': actions.play({ x: c.x, y: c.y }); break;
      case 'select': selectDown(c, e); break;
    }
    needDraw = true;
  }
  function pickAt(c) {
    const ent = editor.entAt(c.x, c.y);
    if (ent && ent.type !== 'start') { setBrush({ kind: 'ent', type: ent.type, props: { ...ent.props } }); toast('Picked ' + ENT_DEFS[ent.type].label); return; }
    const id = editor.getTile(layer, c.x, c.y);
    if (id) { setBrush({ kind: 'tile', id }); toast('Picked ' + TILE_DEFS[id].name); }
    else toast('Nothing to pick here (empty cell on this layer)');
    setTool('pencil');
  }
  function selectDown(c, e) {
    const ent = editor.entAt(c.x, c.y);
    const inSel = editor.sel && c.x >= editor.sel.x0 && c.x <= editor.sel.x1 && c.y >= editor.sel.y0 && c.y <= editor.sel.y1;
    if (ent && !(inSel && editor.sel && editor.selEnts.length > 1)) {
      if (!editor.selEnts.includes(ent)) { editor.selEnts = e.shiftKey ? [...editor.selEnts, ent] : [ent]; editor.sel = null; }
      moving = { kind: 'ents', cx: c.x, cy: c.y, dx: 0, dy: 0, orig: editor.selEnts.map((q) => [q, q.x, q.y]) };
      editor.touch();
    } else if (inSel) {
      moving = { kind: 'region', cx: c.x, cy: c.y, dx: 0, dy: 0, buf: editor.captureRegion(editor.sel), src: { ...editor.sel } };
    } else {
      editor.sel = null; editor.selEnts = [];
      drag = { kind: 'marquee', x0: c.x, y0: c.y, x1: c.x, y1: c.y };
      editor.touch();
    }
  }
  function updatePreview() {
    if (!drag || drag.kind !== 'shape') return;
    const filled = tool === 'rect' && editor.rectFilled && !drag.hollow;
    editor.preview = editor.shapeCells(tool, drag.x0, drag.y0, drag.x1, drag.y1, filled);
  }
  function ptrMove(e) {
    const { sx, sy } = local(e);
    const c = cellOf(sx, sy);
    if (c.x !== hover.x || c.y !== hover.y) { hover = c; if (c.x >= 0 && c.y >= 0) lastHover = c; needDraw = true; }
    if (panning) { view.x = panning.vx - (sx - panning.sx) / view.z; view.y = panning.vy - (sy - panning.sy) / view.z; clampView(); needDraw = true; return; }
    if (drag) {
      if (drag.kind === 'stroke') editor.strokeTo(c.x, c.y);
      else if (drag.kind === 'shape') { drag.x1 = c.x; drag.y1 = c.y; drag.hollow = e.shiftKey; updatePreview(); }
      else if (drag.kind === 'marquee') { drag.x1 = c.x; drag.y1 = c.y; }
      needDraw = true;
    }
    if (moving) {
      moving.dx = c.x - moving.cx; moving.dy = c.y - moving.cy;
      if (moving.kind === 'ents') for (const [q, ox, oy] of moving.orig) { q.x = ox + moving.dx; q.y = oy + moving.dy; }
      needDraw = true;
    }
  }
  function ptrUp(e) {
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    if (panning) { panning = null; canvas.style.cursor = ''; return; }
    if (drag) {
      if (drag.kind === 'stroke') editor.endStroke();
      else if (drag.kind === 'shape') { const cells = editor.preview || []; editor.preview = null; editor.commitShape(cells, drag.erase); }
      else if (drag.kind === 'marquee') {
        if (drag.x0 === drag.x1 && drag.y0 === drag.y1 && !editor.entAt(drag.x0, drag.y0)) { editor.selectRect(drag.x0, drag.y0, drag.x1, drag.y1); }
        else editor.selectRect(drag.x0, drag.y0, drag.x1, drag.y1);
      }
      drag = null;
    }
    if (moving) {
      const m = moving; moving = null;
      if (m.kind === 'ents') {
        for (const [q, ox, oy] of m.orig) { q.x = ox; q.y = oy; }
        editor.moveEntities(m.orig.map((o) => o[0]), m.dx, m.dy);
      } else if (m.dx || m.dy) {
        editor.stamp(m.buf, m.src.x0 + m.dx, m.src.y0 + m.dy, m.src, 'Move selection');
      }
    }
    needDraw = true;
  }
  function wheel(e) {
    e.preventDefault();
    const { sx, sy } = local(e);
    if (e.shiftKey) { view.x += (e.deltaY || e.deltaX) / view.z; clampView(); needDraw = true; return; }
    if (e.altKey) { view.y += e.deltaY / view.z; clampView(); needDraw = true; return; }
    zoomAt(sx, sy, Math.exp(-e.deltaY * 0.0015));
  }

  // ------------------------------------------------------------- keys
  function key(e) {
    if (blocked) return;
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.key !== 'Escape') return;
    const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (e.code === 'Space' && !ctrl) { spaceDown = true; const ae = document.activeElement; if (ae && ae.tagName === 'BUTTON') ae.blur(); if (document.activeElement === canvas || document.activeElement === document.body) e.preventDefault(); return; }
    if (ctrl) {
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); doUndo(); }
      else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); doRedo(); }
      else if (k === 's') { e.preventDefault(); e.shiftKey ? actions.saveAs() : actions.save(); }
      else if (k === 'o') { e.preventDefault(); actions.open(); }
      else if (k === 'c') { e.preventDefault(); doCopy(); }
      else if (k === 'x') { e.preventDefault(); doCut(); }
      else if (k === 'v') { e.preventDefault(); doPaste(); }
      else if (k === 'a') { e.preventDefault(); setTool('select'); editor.selectRect(0, 0, editor.level.w - 1, editor.level.h - 1); }
      return;
    }
    const map = { b: 'pencil', e: 'eraser', l: 'line', r: 'rect', f: 'fill', s: 'select', i: 'pick', h: 'hand', t: 'playfrom' };
    if (map[k] && !e.altKey) { setTool(map[k]); return; }
    switch (e.key) {
      case '1': setLayer('bg'); break;
      case '2': setLayer('main'); break;
      case '3': setLayer('fg'); break;
      case 'g': case 'G': prefs.grid = !prefs.grid; savePrefs(); needDraw = true; break;
      case 'm': case 'M': prefs.minimap = !prefs.minimap; savePrefs(); break;
      case 'p': case 'P': e.shiftKey ? actions.play(lastHover) : actions.play(null); break;
      case '+': case '=': setZoom(view.z * 1.25); break;
      case '-': case '_': setZoom(view.z / 1.25); break;
      case '0': setZoom(2); break;
      case 'Home': fitView(); break;
      case 'Delete': case 'Backspace': doDelete(); e.preventDefault(); break;
      case 'Escape': if (pasting) pasting = null; else if (drag || moving) { /* ignore */ } else { editor.clearSel(); } needDraw = true; break;
      case 'ArrowLeft': view.x -= (e.shiftKey ? 160 : 48) / view.z; clampView(); needDraw = true; e.preventDefault(); break;
      case 'ArrowRight': view.x += (e.shiftKey ? 160 : 48) / view.z; clampView(); needDraw = true; e.preventDefault(); break;
      case 'ArrowUp': view.y -= (e.shiftKey ? 160 : 48) / view.z; clampView(); needDraw = true; e.preventDefault(); break;
      case 'ArrowDown': view.y += (e.shiftKey ? 160 : 48) / view.z; clampView(); needDraw = true; e.preventDefault(); break;
      case '?': actions.help(); break;
      default: break;
    }
  }
  function keyUp(e) { if (e.code === 'Space') spaceDown = false; }

  function doUndo() { const l = editor.undo(); if (l) toast('Undo: ' + l, 'info', 1500); else toast('Nothing to undo', 'info', 1200); needDraw = true; }
  function doRedo() { const l = editor.redo(); if (l) toast('Redo: ' + l, 'info', 1500); else toast('Nothing to redo', 'info', 1200); needDraw = true; }
  function doCopy() { if (editor.copy()) toast('Copied selection'); else toast('Select an area first (Select tool)', 'warn'); }
  function doCut() { if (editor.cut()) toast('Cut selection'); else toast('Select an area first (Select tool)', 'warn'); }
  function doPaste() {
    if (!editor.clip) { toast('Clipboard is empty — copy a selection first', 'warn'); return; }
    pasting = editor.clip; setTool('select'); pasting = editor.clip; toast('Click to paste. Esc to stop.', 'info', 2500);
  }
  function doDelete() {
    if (editor.sel || editor.selEnts.length) editor.deleteSelection('Delete');
    else toast('Nothing selected. Use the Select tool (S) to pick an area or object.', 'warn', 2500);
  }

  // ------------------------------------------------------------- drawing
  function ghostBuf(ctx, v, buf, ox, oy, alpha = 0.6) {
    ctx.globalAlpha = alpha;
    for (const L of LAYERS) {
      for (let y = 0; y < buf.h; y++) for (let x = 0; x < buf.w; x++) {
        const id = buf.tiles[L][y * buf.w + x]; if (!id) continue;
        blit(ctx, getTile(editor.level.theme, id, 15, 0), (ox + x) * TS, (oy + y) * TS, v);
      }
    }
    for (const e of buf.ents) drawEditorEnt(ctx, { type: e.type, x: ox + e.dx, y: oy + e.dy, props: e.props }, v, 0, editor.level.theme, alpha);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#ffffff'; ctx.setLineDash([4, 3]);
    ctx.strokeRect(Math.round((ox * TS - v.x) * v.z) + 0.5, Math.round((oy * TS - v.y) * v.z) + 0.5, Math.round(buf.w * TS * v.z), Math.round(buf.h * TS * v.z));
    ctx.setLineDash([]);
  }

  function draw(t) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const v = { x: view.x, y: view.y, z: view.z, w: cw, h: ch };
    const time = t / 1000;
    const lv = editor.level;
    const sel = editor.selEnts;
    drawEditorView(ctx, lv, v, {
      time, layers: showLayers, active: layer, dim: prefs.dim, grid: prefs.grid, selected: sel.length === 1 ? sel[0] : null,
      showPaths: prefs.paths, backdrop: prefs.backdrop, entities: showLayers.ents,
    });
    const sxy = (wx, wy) => [Math.round((wx - view.x) * view.z), Math.round((wy - view.y) * view.z)];
    ctx.save();
    // shape preview
    if (editor.preview) {
      ctx.fillStyle = drag && drag.erase ? 'rgba(255,90,90,0.35)' : 'rgba(92,214,255,0.35)';
      for (const [x, y] of editor.preview) { const [a, b] = sxy(x * TS, y * TS); const [c2, d2] = sxy((x + 1) * TS, (y + 1) * TS); ctx.fillRect(a, b, c2 - a, d2 - b); }
    }
    // selection
    if (editor.sel) {
      const r = editor.sel; const [a, b] = sxy(r.x0 * TS, r.y0 * TS); const [c2, d2] = sxy((r.x1 + 1) * TS, (r.y1 + 1) * TS);
      ctx.fillStyle = 'rgba(92,214,255,0.12)'; ctx.fillRect(a, b, c2 - a, d2 - b);
      ctx.strokeStyle = '#fff'; ctx.setLineDash([6, 4]); ctx.lineDashOffset = -time * 20; ctx.strokeRect(a + 0.5, b + 0.5, c2 - a, d2 - b);
      ctx.setLineDash([]);
    }
    for (const e of sel) {
      const r = entRect(e); const [a, b] = sxy(r.x0 * TS, r.y0 * TS); const [c2, d2] = sxy((r.x1 + 1) * TS, (r.y1 + 1) * TS);
      ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 2; ctx.setLineDash([5, 3]); ctx.lineDashOffset = -time * 14;
      ctx.strokeRect(a + 1, b + 1, c2 - a - 2, d2 - b - 2); ctx.setLineDash([]); ctx.lineWidth = 1;
    }
    if (drag && drag.kind === 'marquee') {
      const x0 = Math.min(drag.x0, drag.x1), y0 = Math.min(drag.y0, drag.y1), x1 = Math.max(drag.x0, drag.x1), y1 = Math.max(drag.y0, drag.y1);
      const [a, b] = sxy(x0 * TS, y0 * TS); const [c2, d2] = sxy((x1 + 1) * TS, (y1 + 1) * TS);
      ctx.fillStyle = 'rgba(92,214,255,0.15)'; ctx.fillRect(a, b, c2 - a, d2 - b);
      ctx.strokeStyle = '#5cd6ff'; ctx.strokeRect(a + 0.5, b + 0.5, c2 - a, d2 - b);
    }
    if (moving && moving.kind === 'region') ghostBuf(ctx, v, moving.buf, moving.src.x0 + moving.dx, moving.src.y0 + moving.dy);
    // hover brush ghost
    if (hover.x >= 0 && !panning && !moving && hover.x < lv.w && hover.y < lv.h) {
      if (pasting) ghostBuf(ctx, v, pasting, hover.x - Math.floor(pasting.w / 2), hover.y - Math.floor(pasting.h / 2));
      else {
        const [a, b] = sxy(hover.x * TS, hover.y * TS); const [c2, d2] = sxy((hover.x + 1) * TS, (hover.y + 1) * TS);
        const paintTools = ['pencil', 'line', 'rect', 'fill'];
        if (paintTools.includes(tool) && !spaceDown) {
          ctx.globalAlpha = 0.55;
          if (brush.kind === 'tile') blit(ctx, getTile(lv.theme, brush.id, 15, 0), hover.x * TS, hover.y * TS, v);
          else drawEditorEnt(ctx, { type: brush.type, x: hover.x, y: hover.y, props: { ...ENT_DEFS[brush.type].props && Object.fromEntries(Object.entries(ENT_DEFS[brush.type].props).map(([k, p]) => [k, p.def])), ...(brush.props || {}) } }, v, time, lv.theme);
          ctx.globalAlpha = 1;
        }
        ctx.strokeStyle = tool === 'eraser' ? '#ff6b7d' : '#ffffff'; ctx.lineWidth = 1.5;
        ctx.strokeRect(a + 0.5, b + 0.5, c2 - a - 1, d2 - b - 1);
        if (tool === 'playfrom') { ctx.fillStyle = 'rgba(109,255,154,.35)'; ctx.fillRect(a, b, c2 - a, d2 - b); }
      }
    }
    ctx.restore();
  }

  function drawMini() {
    if (!mini || !prefs.minimap) return;
    const key = [editor.rev, Math.round(view.x), Math.round(view.y), view.z.toFixed(2), cw, ch, editor.level.theme].join('|');
    if (key === lastMini) return; lastMini = key;
    const ctx = mini.getContext('2d');
    const lv = editor.level;
    drawMinimap(ctx, lv, mini.width, mini.height, { x: view.x / TS, y: view.y / TS, w: cw / view.z / TS, h: ch / view.z / TS }, { sky: backdropSkyColor(lv.backdrop) || '#4a6fa5', solid: '#e8f0ff' });
  }
  function miniNav(e) {
    if (e.buttons !== 1 && e.type !== 'pointerdown') return;
    const r = mini.getBoundingClientRect();
    const lv = editor.level;
    const s = Math.min(mini.width / lv.w, mini.height / lv.h);
    const ox = (mini.width - lv.w * s) / 2, oy = (mini.height - lv.h * s) / 2;
    const px = (e.clientX - r.left) * (mini.width / r.width), py = (e.clientY - r.top) * (mini.height / r.height);
    centerOn(((px - ox) / s) * TS, ((py - oy) / s) * TS);
  }

  function frame(t) {
    raf = requestAnimationFrame(frame);
    if (!canvas) return;
    const r = wrap.getBoundingClientRect();
    const w = Math.max(100, Math.floor(r.width)), h = Math.max(100, Math.floor(r.height));
    if (w !== cw || h !== ch || canvas.width !== w) { cw = w; ch = h; canvas.width = w; canvas.height = h; needDraw = true; if (!view.init) { view.init = true; centerOnStart(); } }
    // idle animation at ~20fps
    if (needDraw || t - (frame.last || 0) > 50) { frame.last = t; needDraw = false; draw(t); }
    drawMini();
  }

  // autosave (debounced)
  let saveTimer = 0, warnedSave = false;
  const off = ed0.onChange(() => {
    rev = editor.rev; needDraw = true;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      const ok = lsSet('penguin.autosave', serializeLevel(editor.level));
      if (!ok && !warnedSave) { warnedSave = true; toast('Could not autosave to browser storage (full or blocked). Use File → Save to keep your work.', 'warn', 7000); }
    }, 700);
  });
  onMount(() => {
    rev = editor.rev;
    raf = requestAnimationFrame(frame);
    window.__editor = editor; window.__editorApi = { setTool, setLayer, setBrush, fitView, centerOn, view, zoomAt, cellToScreen: (x, y) => { const r = canvas.getBoundingClientRect(); return { x: r.left + (x * TS - view.x) * view.z, y: r.top + (y * TS - view.y) * view.z, z: view.z }; } };
    return () => { };
  });
  onDestroy(() => { cancelAnimationFrame(raf); off(); clearTimeout(saveTimer); window.__editor = undefined; });

  $effect(() => { void prefs.grid; void prefs.dim; void prefs.paths; void prefs.backdrop; void layer; void tool; void showLayers.bg; void showLayers.main; void showLayers.fg; void showLayers.ents; needDraw = true; });

  const menus = $derived([
    { label: 'File', items: [
      { label: 'New level…', shortcut: 'Alt+N', action: actions.newLevel },
      { label: 'Open level or pack…', shortcut: 'Ctrl+O', action: actions.open },
      { label: 'Save level', shortcut: 'Ctrl+S', action: actions.save },
      { label: 'Save level as…', shortcut: 'Ctrl+Shift+S', action: actions.saveAs },
      { sep: true },
      { label: 'My levels (browser)…', action: actions.library },
      { label: 'Level pack manager…', action: actions.pack },
      { sep: true },
      { label: 'Back to title screen', action: actions.home },
    ] },
    { label: 'Edit', items: [
      { label: 'Undo', shortcut: 'Ctrl+Z', action: doUndo, disabled: !canUndo },
      { label: 'Redo', shortcut: 'Ctrl+Y', action: doRedo, disabled: !canRedo },
      { sep: true },
      { label: 'Cut', shortcut: 'Ctrl+X', action: doCut, disabled: !hasSel },
      { label: 'Copy', shortcut: 'Ctrl+C', action: doCopy, disabled: !hasSel },
      { label: 'Paste', shortcut: 'Ctrl+V', action: doPaste },
      { label: 'Delete selection', shortcut: 'Del', action: doDelete, disabled: !hasSel },
      { label: 'Select all', shortcut: 'Ctrl+A', action: () => { setTool('select'); editor.selectRect(0, 0, editor.level.w - 1, editor.level.h - 1); } },
      { sep: true },
      { label: 'Clear active layer', action: () => { editor.clearLayer(layer); toast('Cleared layer'); } },
      { label: 'Level settings…', action: actions.settings },
    ] },
    { label: 'View', items: [
      { label: 'Grid', shortcut: 'G', check: prefs.grid, action: () => { prefs.grid = !prefs.grid; savePrefs(); } },
      { label: 'Minimap', shortcut: 'M', check: prefs.minimap, action: () => { prefs.minimap = !prefs.minimap; savePrefs(); } },
      { label: 'Dim inactive layers', check: prefs.dim, action: () => { prefs.dim = !prefs.dim; savePrefs(); } },
      { label: 'Show background art', check: prefs.backdrop, action: () => { prefs.backdrop = !prefs.backdrop; savePrefs(); } },
      { label: 'Show moving-object paths', check: prefs.paths, action: () => { prefs.paths = !prefs.paths; savePrefs(); } },
      { sep: true },
      { label: 'Zoom in', shortcut: '+', action: () => setZoom(view.z * 1.25) },
      { label: 'Zoom out', shortcut: '-', action: () => setZoom(view.z / 1.25) },
      { label: 'Reset zoom', shortcut: '0', action: () => setZoom(2) },
      { label: 'Fit whole level', shortcut: 'Home', action: fitView },
    ] },
    { label: 'Demos', items: actions.demos.map((d) => ({ label: `${d.id.slice(1)}. ${d.title}`, action: () => actions.loadDemo(d.id) })) },
    { label: 'Play', items: [
      { label: 'Play-test from start', shortcut: 'P', action: () => actions.play(null) },
      { label: 'Play-test from cursor', shortcut: 'Shift+P', action: () => actions.play(lastHover) },
      { sep: true },
      { label: 'Play the whole campaign', action: actions.campaign },
    ] },
    { label: 'Help', items: [
      { label: 'Controls & shortcuts', shortcut: '?', action: actions.help },
      { label: 'About', action: actions.about },
    ] },
  ]);
  const problems = $derived((void rev, validateLevel(editor.level)));
</script>

<svelte:window onkeydown={key} onkeyup={keyUp} />
<div class="ed" data-testid="editor-screen">
  <header class="top">
    <button class="logo title-font" onclick={actions.home} title="Title screen"><img class="pg" src={logoURL} alt="" width="26" height="26" /> <span class="txt">Penguin <i>Platformer</i></span></button>
    <MenuBar {menus} />
    <div class="grow"></div>
    <button class="lvname" onclick={actions.settings} title="Level settings" data-testid="level-name">{level.name}{#if dirty} <i class="dirty" title="Unsaved changes">●</i>{/if}</button>
    <button class="btn small" onclick={() => actions.settings()} title="Level settings" data-testid="open-settings"><Ico name="gear" size={16} /> <span class="lbl">Settings</span></button>
    <button class="btn green" onclick={() => actions.play(null)} data-testid="play-btn" title="Play-test from start (P)"><Ico name="play" size={16} /> <span class="lbl2">Play</span></button>
    <button class="btn" onclick={() => actions.play(lastHover)} data-testid="play-here-btn" title="Play-test from the last cell you pointed at (Shift+P)"><span class="lbl">▶ From cursor</span><span class="short">▶ Here</span></button>
    <button class="btn small" onclick={actions.save} title="Save (Ctrl+S)" data-testid="save-btn"><Ico name="save" size={16} /> <span class="lbl">Save</span></button>
    <a class="suite" href="../../" data-testid="suite-link" title="Penguin Suite (all apps)" aria-label="Penguin Suite"><Ico name="link" size={15} /> <span class="slbl">Penguin Suite</span></a>
  </header>

  <aside class="tools" aria-label="Tools">
    {#each TOOLS as [id, label, sc, ic]}
      <button class={['tool', tool === id && 'on']} onclick={() => setTool(id)} title="{label} ({sc})" aria-label={label} aria-pressed={tool === id} data-testid={'tool-' + id}><Ico name={ic} size={21} /><small>{sc}</small></button>
    {/each}
    {#if tool === 'rect'}
      <button class={['tool sub', rectFilled && 'on']} onclick={() => { rectFilled = !rectFilled; editor.rectFilled = rectFilled; }} title="Toggle filled rectangle" aria-label="Filled rectangle"><Ico name={rectFilled ? 'rectfill' : 'rect'} size={18} /></button>
    {/if}
    <hr />
    <button class="tool" disabled={!canUndo} onclick={doUndo} title="Undo (Ctrl+Z)" aria-label="Undo" data-testid="undo-btn"><Ico name="undo" size={20} /></button>
    <button class="tool" disabled={!canRedo} onclick={doRedo} title="Redo (Ctrl+Y)" aria-label="Redo" data-testid="redo-btn"><Ico name="redo" size={20} /></button>
    <hr />
    <button class="tool" onclick={() => setZoom(view.z * 1.25)} title="Zoom in (+)" aria-label="Zoom in" data-testid="zoom-in"><Ico name="zin" size={20} /></button>
    <button class="tool" onclick={() => setZoom(view.z / 1.25)} title="Zoom out (-)" aria-label="Zoom out" data-testid="zoom-out"><Ico name="zout" size={20} /></button>
    <button class="tool" onclick={fitView} title="Fit level (Home)" aria-label="Fit level"><Ico name="fit" size={20} /></button>
    <button class={['tool', prefs.grid && 'on']} onclick={() => { prefs.grid = !prefs.grid; savePrefs(); }} title="Grid (G)" aria-label="Toggle grid" data-testid="grid-btn"><Ico name="grid" size={20} /></button>
  </aside>

  <main class="stage" bind:this={wrap}>
    <canvas bind:this={canvas} tabindex="0" data-testid="editor-canvas"
      onpointerdown={ptrDown} onpointermove={ptrMove} onpointerup={ptrUp} onpointercancel={ptrUp}
      onpointerleave={() => { hover = { x: -1, y: -1 }; needDraw = true; }}
      onwheel={wheel} oncontextmenu={(e) => e.preventDefault()}></canvas>
    {#if problems.length}<div class="warnbar" role="status"><Ico name="warn" size={15} /> {problems.join(' ')}</div>{/if}
  </main>

  <aside class="side">
    <section>
      <h3>Layers</h3>
      <div class="layers">
        {#each LAYERS as L}
          <div class={['lay', layer === L && 'on']}>
            <button class="eye" onclick={() => (showLayers[L] = !showLayers[L])} aria-label="Toggle {LAYER_NAMES[L]} visibility" title="Show / hide"><Ico name={showLayers[L] ? 'eye' : 'eyeoff'} size={16} /></button>
            <button class="ln" onclick={() => setLayer(L)} aria-pressed={layer === L} data-testid={'layer-' + L}>{LAYER_NAMES[L]} <kbd>{L === 'bg' ? 1 : L === 'main' ? 2 : 3}</kbd></button>
          </div>
        {/each}
        <div class="lay"><button class="eye" onclick={() => (showLayers.ents = !showLayers.ents)} aria-label="Toggle objects visibility"><Ico name={showLayers.ents ? 'eye' : 'eyeoff'} size={16} /></button><span class="ln static">Objects (enemies, items…)</span></div>
      </div>
      <label class="chk"><input type="checkbox" bind:checked={prefs.dim} onchange={savePrefs} /> Dim inactive layers</label>
      <label class="chk"><input type="checkbox" bind:checked={prefs.paths} onchange={savePrefs} /> Show moving-object paths</label>
    </section>
    <section class="grow insp">
      <h3>Object settings</h3>
      <Inspector {editor} ent={selEnt} {rev} ondelete={() => { editor.removeEntities([selEnt]); }} />
    </section>
    {#if prefs.minimap}
      <section>
        <h3>Minimap <span class="dim">{level.w}×{level.h}</span></h3>
        <canvas class="mini" bind:this={mini} width="240" height="110" onpointerdown={(e) => { mini.setPointerCapture(e.pointerId); miniNav(e); }} onpointermove={miniNav} data-testid="minimap"></canvas>
      </section>
    {/if}
  </aside>

  <section class="dock">
    <Palette {brush} {theme} onpick={setBrush} />
  </section>

  <footer class="status" data-testid="statusbar">
    <span>{THEMES[level.theme].name}</span>
    <span>Tile <b data-testid="status-cell">{hover.x >= 0 ? hover.x + ', ' + hover.y : '—'}</b></span>
    <span>Zoom <b>{zoomPct}%</b></span>
    <span>Tool <b>{tool}</b> · Layer <b>{layer}</b></span>
    <span class="grow"></span>
    <span>{stats.coin || 0} coins · {(stats.crab || 0) + (stats.urchin || 0) + (stats.bat || 0) + (stats.hopper || 0) + (stats.cannon || 0) + (stats.drone || 0) + (stats.slammer || 0) + (stats.walrus || 0)} enemies · {level.ents.length} objects</span>
    <span class="dim">Wheel = zoom · Space+drag = pan · Right-click = erase · <kbd>?</kbd> help</span>
  </footer>
</div>

<style>
  .ed { position: fixed; inset: 0; display: grid; grid-template-columns: 52px 1fr 248px; grid-template-rows: 46px 1fr 132px 26px; grid-template-areas: 'top top top' 'tools stage side' 'dock dock dock' 'status status status'; background: var(--bg1); }
  .top { grid-area: top; display: flex; align-items: center; gap: 6px; padding: 0 10px; background: linear-gradient(#17244f, #101a3a); border-bottom: 1px solid var(--line2); z-index: 20; }
  .logo { background: none; border: none; font-size: 17px; color: #fff; display: flex; align-items: center; gap: 6px; padding: 4px 8px; margin-right: 4px; text-shadow: 0 2px 0 #06102a; }
  .logo i { font-style: normal; color: var(--accent); } .pg { image-rendering: pixelated; }
  .lvname { background: var(--bg0); border: 1px solid var(--line); border-radius: 8px; padding: 5px 12px; max-width: 230px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
  .dirty { color: var(--accent2); font-style: normal; }
  .top :global(.btn) { white-space: nowrap; padding: 5px 11px; }
  .suite { margin-left: 6px; display: flex; align-items: center; gap: 5px; color: var(--accent); text-decoration: none; font-weight: 700; font-size: 13px; padding: 6px 10px; border: 1px solid var(--line2); border-radius: 8px; white-space: nowrap; }
  .suite:hover { background: var(--bg3); }
  .tools { grid-area: tools; background: var(--bg2); border-right: 1px solid var(--line); display: flex; flex-direction: column; align-items: center; padding: 6px 0; gap: 3px; overflow-y: auto; }
  .tool { width: 40px; min-height: 40px; border-radius: 9px; background: var(--bg1); border: 1px solid var(--line); display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 2px 0; gap: 0; color: var(--text); }
  .tool small { font-size: 9px; color: var(--dim); line-height: 9px; margin-top: 1px; }
  .tool:hover:not(:disabled) { border-color: var(--accent); background: var(--bg3); }
  .tool.on { background: #3a2d0e; border-color: var(--accent2); color: var(--accent2); box-shadow: 0 0 0 2px rgba(255,179,71,.2); }
  .tool.sub { min-height: 30px; }
  .tool:disabled { opacity: .35; }
  hr { width: 30px; border: none; border-top: 1px solid var(--line2); margin: 4px 0; }
  .stage { grid-area: stage; position: relative; overflow: hidden; background: #070b18; min-width: 0; min-height: 0; }
  .stage canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; cursor: crosshair; outline: none; }
  .warnbar { display: flex; align-items: center; gap: 6px; position: absolute; top: 8px; left: 50%; transform: translateX(-50%); background: rgba(90, 40, 10, .92); border: 1px solid var(--accent2); padding: 5px 14px; border-radius: 8px; font-size: 13px; pointer-events: none; }
  .side { grid-area: side; background: var(--bg2); border-left: 1px solid var(--line); display: flex; flex-direction: column; overflow-y: auto; min-height: 0; }
  .side section { padding: 8px 10px 10px; border-bottom: 1px solid var(--line); }
  .side section.grow { flex: 1; min-height: 120px; overflow: auto; }
  h3 { margin: 0 0 6px; font-size: 11px; text-transform: uppercase; letter-spacing: .12em; color: var(--dim); display: flex; justify-content: space-between; }
  .layers { display: flex; flex-direction: column; gap: 3px; }
  .lay { display: flex; gap: 4px; align-items: stretch; }
  .eye { background: var(--bg1); border: 1px solid var(--line); border-radius: 6px; width: 30px; display: grid; place-items: center; color: var(--dim); }
  .eye:hover { color: var(--text); }
  .ln { flex: 1; text-align: left; background: var(--bg1); border: 1px solid var(--line); border-radius: 6px; padding: 5px 8px; font-size: 12.5px; display: flex; justify-content: space-between; align-items: center; }
  .ln.static { color: var(--dim); display: flex; align-items: center; }
  .lay.on .ln { border-color: var(--accent2); background: #2a2210; color: var(--accent2); }
  .chk { display: flex; align-items: center; gap: 7px; font-size: 12.5px; color: var(--dim); margin-top: 6px; }
  .mini { width: 100%; height: auto; border: 1px solid var(--line2); border-radius: 6px; cursor: pointer; background: #000; image-rendering: auto; }
  .dock { grid-area: dock; background: var(--bg2); border-top: 1px solid var(--line2); min-height: 0; }
  .status { grid-area: status; display: flex; gap: 18px; align-items: center; padding: 0 12px; background: #0a1128; border-top: 1px solid var(--line); font-size: 12px; color: var(--dim); white-space: nowrap; overflow: hidden; }
  .status b { color: var(--text); }
  .short { display: none; }
  @media (max-width: 1260px) { .top .lbl { display: none; } .top .short { display: inline; } .logo .txt { display: none; } .lvname { max-width: 140px; } }
  @media (max-width: 960px) { .suite .slbl { display: none; } }
  @media (max-width: 900px) { .ed { grid-template-columns: 48px 1fr 190px; } .status .dim { display: none; } }
</style>
