<script>
  import { onMount } from 'svelte';
  import { app, touch, setSel, selectTrack, commit, beginLive, endLive, zoomAt, zoomToRange, clampView, fmtTime, toast,
    updateLabel, addLabel, cursorTo, setTrackProp, hasSel, projectEnd } from '../lib/state.svelte.js';
  import * as AE from '../lib/audio.js';
  import { drawStatic, drawOverlay, layoutTracks, totalTracksHeight, TOP, RULER_H, LABEL_ROW, CLIP_HDR, labelRects, envY, yEnv } from '../lib/draw.js';
  import { SRC, clipEnd, addSource, envAt, TRACK_COLORS, Source, registerSource, sortClips } from '../lib/project.js';
  import { invalidatePeaks } from '../lib/peaks.js';
  import TrackHeader from './TrackHeader.svelte';
  import { runCommand } from '../lib/commands.js';

  let wrap, cStatic, cOver, hbar;
  let dpr = 1;
  let needStatic = true, needOver = true, raf = 0;
  let live = { snapX: null };
  let labelHover = null;
  let editText = $state('');
  let editBox = $state(null);
  let zoomBox = $state(null);

  const getLanes = () => layoutTracks(app.project);

  function schedule() { if (!raf) raf = requestAnimationFrame(frame); }
  function frame() {
    raf = 0;
    if (!cStatic) return;
    const w = app.viewW, h = wrapH;
    if (needStatic) {
      drawStatic(cStatic.getContext('2d'), app, w, h, dpr, { labelHover });
      needStatic = false;
      needOver = true;
    }
    if (needOver) {
      drawOverlay(cOver.getContext('2d'), app, w, h, dpr, live);
      needOver = false;
    }
  }

  let wrapH = $state(400);
  function resize() {
    if (!wrap) return;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = wrap.clientWidth, h = wrap.clientHeight;
    app.viewW = w;
    wrapH = h;
    app.viewH = Math.max(0, h - TOP);
    for (const c of [cStatic, cOver]) {
      c.width = Math.max(1, Math.round(w * dpr));
      c.height = Math.max(1, Math.round(h * dpr));
      c.style.width = w + 'px';
      c.style.height = h + 'px';
    }
    clampScrollY();
    needStatic = true; schedule();
  }

  function maxScrollY() {
    return Math.max(0, totalTracksHeight(app.project) - (wrapH - TOP) + 24);
  }
  function clampScrollY() {
    const m = maxScrollY();
    if (app.scrollY > m) app.scrollY = m;
    if (app.scrollY < 0) app.scrollY = 0;
  }

  onMount(() => {
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    resize();
    return () => { ro.disconnect(); cancelAnimationFrame(raf); };
  });

  $effect(() => {
    app.rev; app.view.spp; app.view.x0; app.scrollY; app.viewW; wrapH; app.dbWave;
    app.spectro.scale; app.spectro.maxFreq; app.spectro.range; app.tool; app.timeFormat;
    needStatic = true; schedule();
  });
  $effect(() => {
    app.sel.s; app.sel.e; app.selTracks.length; app.playPos; app.playing; app.recording; app.rev; app.view.x0; app.view.spp; app.scrollY;
    needOver = true; schedule();
  });

  // -------------------------------------------------------------- hit testing
  function localXY(e) {
    const r = wrap.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  }

  function laneAt(y) {
    const ly = y - TOP + app.scrollY;
    for (const L of getLanes()) if (ly >= L.y && ly < L.y + L.h + 3) return L;
    return null;
  }

  function hitClip(L, x, y) {
    const spp = app.view.spp;
    const rel = y - TOP + app.scrollY - L.y;
    for (let i = L.t.clips.length - 1; i >= 0; i--) {
      const c = L.t.clips[i];
      const px0 = (c.start - app.view.x0) / spp, px1 = (clipEnd(c) - app.view.x0) / spp;
      if (x < px0 - 1 || x > px1 + 1) continue;
      const out = { clip: c, px0, px1, part: rel < CLIP_HDR ? 'hdr' : 'body', relY: rel };
      if (rel < CLIP_HDR) {
        const mid = CLIP_HDR / 2;
        const fiX = px0 + 7 + c.fadeIn / spp, foX = px1 - 7 - c.fadeOut / spp;
        if (Math.abs(x - fiX) <= 6 && Math.abs(rel - mid) <= 8) out.part = 'fadein';
        else if (Math.abs(x - foX) <= 6 && Math.abs(rel - mid) <= 8) out.part = 'fadeout';
      }
      return out;
    }
    return null;
  }

  function envPointAt(hit, L, x, y) {
    const c = hit.clip;
    if (!c.env) return -1;
    const spp = app.view.spp;
    const top = TOP + L.y - app.scrollY + CLIP_HDR, h = L.h - CLIP_HDR - 1;
    for (let i = 0; i < c.env.length; i++) {
      const px = hit.px0 + c.env[i].t / spp, py = envY(c.env[i].g, top, h);
      if (Math.abs(px - x) <= 7 && Math.abs(py - y) <= 7) return i;
    }
    return -1;
  }

  function snapSample(s, excludeClip = null, excludeSel = false) {
    if (!app.snap) { live.snapX = null; return s; }
    const spp = app.view.spp;
    const thr = 7 * spp;
    let best = null, bd = thr;
    const test = (v) => { const d = Math.abs(v - s); if (d < bd) { bd = d; best = v; } };
    test(0);
    for (const t of app.project.tracks) for (const c of t.clips) {
      if (c === excludeClip) continue;
      test(c.start); test(clipEnd(c));
    }
    for (const l of app.project.labels) { test(l.start); test(l.end); }
    if (!excludeSel && hasSel()) { test(app.sel.s); test(app.sel.e); }
    if (best != null) { live.snapX = (best - app.view.x0) / spp; return best; }
    live.snapX = null;
    return s;
  }

  const px2s = (x) => app.view.x0 + x * app.view.spp;

  // -------------------------------------------------------------- pointer handling
  let drag = null;
  let autoScroll = 0;

  function selEdgeHit(x) {
    if (!hasSel()) return null;
    const spp = app.view.spp;
    const xs = (app.sel.s - app.view.x0) / spp, xe = (app.sel.e - app.view.x0) / spp;
    if (Math.abs(x - xs) <= 5) return 's';
    if (Math.abs(x - xe) <= 5) return 'e';
    return null;
  }

  function onPointerDown(e) {
    if (e.button === 2) return;
    wrap.focus({ preventScroll: true });
    const [x, y] = localXY(e);
    if (editBox) commitLabelEdit();
    if (y < RULER_H) return rulerDown(e, x);
    if (y < TOP) return labelDown(e, x, y);
    const L = laneAt(y);
    const tool = app.tool;
    app.selLabel = null;

    if (tool === 'zoom') return zoomDown(e, x);

    if (!L) {
      // empty area under tracks
      app.selTracks = [];
      return beginSelect(e, x, null);
    }
    const hit = hitClip(L, x, y);

    if (tool === 'envelope' && hit && hit.part === 'body') return envelopeDown(e, L, hit, x, y);
    if (tool === 'draw' && hit && hit.part === 'body') return drawDown(e, L, hit, x, y);
    if (hit && hit.part === 'fadein') return fadeDown(e, L, hit, 'in');
    if (hit && hit.part === 'fadeout') return fadeDown(e, L, hit, 'out');
    if ((tool === 'shift' && hit) || (hit && hit.part === 'hdr' && tool !== 'envelope')) return shiftDown(e, L, hit, x, y);

    // selection
    if (e.shiftKey) { selectTrackFor(L, e); } else if (e.ctrlKey || e.metaKey) { selectTrack(L.t.id, true); } else if (!app.selTracks.includes(L.t.id) || app.selTracks.length > 1) { selectTrack(L.t.id); }
    const edge = !e.shiftKey ? selEdgeHit(x) : null;
    beginSelect(e, x, L, edge);
  }

  function selectTrackFor(L, e) {
    // shift-click: extend track selection range from first selected
    const idx = app.project.tracks.indexOf(L.t);
    const first = app.project.tracks.findIndex((t) => app.selTracks.includes(t.id));
    if (first < 0) { selectTrack(L.t.id); return; }
    const a = Math.min(first, idx), b = Math.max(first, idx);
    app.selTracks = app.project.tracks.slice(a, b + 1).map((t) => t.id);
  }

  function beginSelect(e, x, L, edge = null) {
    let anchor;
    if (edge) anchor = edge === 's' ? app.sel.e : app.sel.s;
    else if (e.shiftKey && (app.sel.e > app.sel.s || app.sel.s > 0)) {
      // extend from the farther edge
      const s = px2s(x);
      anchor = Math.abs(s - app.sel.s) < Math.abs(s - app.sel.e) ? app.sel.e : app.sel.s;
      if (app.sel.e === app.sel.s) anchor = app.sel.s;
    } else anchor = snapSample(px2s(x), null, true);
    drag = { type: 'select', anchor, startX: x, moved: false, lane: L, edge };
    if (!edge && !e.shiftKey) setSel(anchor, anchor);
    else setSel(Math.min(anchor, snapSample(px2s(x))), Math.max(anchor, snapSample(px2s(x))));
    wrap.setPointerCapture(e.pointerId);
    startAutoScroll();
    needOver = true; schedule();
    if (e.detail === 2 && L) {
      // double click: select the clip
      const hit = hitClip(L, x, localXYy(e));
      if (hit) { setSel(hit.clip.start, clipEnd(hit.clip)); drag = null; }
    }
  }
  const localXYy = (e) => localXY(e)[1];

  function rulerDown(e, x) {
    const s = Math.max(0, snapSample(px2s(x), null, true));
    drag = { type: 'select', anchor: s, startX: x, moved: false, lane: null, ruler: true };
    setSel(s, s);
    if (app.playing) seekPlay(s);
    wrap.setPointerCapture(e.pointerId);
    startAutoScroll();
  }

  function seekPlay(s) {
    app.playPos = s;
    // restart playback from s
    const wasLoop = AE.engine.session ? AE.engine.session.loop : false;
    const to = hasSel() ? app.sel.e : projectEnd();
    if (to > s) { try { AE.play(app.project, s, to, wasLoop && hasSel()); } catch { /* ignore */ } }
  }

  function startAutoScroll() {
    clearInterval(autoScroll);
    autoScroll = setInterval(() => {
      if (!drag || drag.type !== 'select' || drag.lastX == null) return;
      const w = app.viewW;
      let dir = 0;
      if (drag.lastX < 24) dir = -(24 - drag.lastX) / 24;
      else if (drag.lastX > w - 24) dir = (drag.lastX - (w - 24)) / 24;
      if (!dir) return;
      app.view.x0 = Math.max(0, app.view.x0 + dir * 22 * app.view.spp);
      updateSelectDrag(drag.lastX, drag.lastY);
      touch();
    }, 30);
  }
  function stopAutoScroll() { clearInterval(autoScroll); autoScroll = 0; }

  function updateSelectDrag(x, y) {
    const s = Math.max(0, snapSample(px2s(x), null, true));
    if (Math.abs(x - drag.startX) > 2) drag.moved = true;
    if (drag.moved || drag.edge) {
      setSel(Math.min(drag.anchor, s), Math.max(drag.anchor, s));
      // vertical drag selects track range
      if (drag.lane && !drag.ruler) {
        const L2 = laneAt(Math.max(TOP, y)) || getLanes()[getLanes().length - 1];
        if (L2 && Math.abs(y - (drag.startY ?? y)) > 0) {
          const ia = app.project.tracks.indexOf(drag.lane.t), ib = app.project.tracks.indexOf(L2.t);
          if (ia >= 0 && ib >= 0) {
            const a = Math.min(ia, ib), b = Math.max(ia, ib);
            if (a !== b || app.selTracks.length !== 1) app.selTracks = app.project.tracks.slice(a, b + 1).map((t) => t.id);
          }
        }
      }
    }
  }

  function onPointerMove(e) {
    const [x, y] = localXY(e);
    app.hoverTime = px2s(x) >= 0 ? Math.round(px2s(x)) : null;
    if (drag) {
      drag.lastX = x; drag.lastY = y;
      if (drag.startY == null) drag.startY = y;
      switch (drag.type) {
        case 'select': updateSelectDrag(x, y); break;
        case 'shift': shiftMove(x, y); break;
        case 'fade': fadeMove(x); break;
        case 'env': envMove(x, y); break;
        case 'draw': drawMove(x, y); break;
        case 'zoom': drag.curX = x; zoomBox = { a: drag.startX, b: x }; break;
        case 'labelmove': labelMove(x); break;
      }
      return;
    }
    // hover cursor
    let cur = 'default';
    if (y < RULER_H) cur = 'text';
    else if (y < TOP) {
      cur = 'pointer';
      const hit = hitLabel(x, y);
      cur = hit ? (hit.part === 'body' ? 'grab' : 'ew-resize') : 'cell';
      const id = hit ? hit.l.id : null;
      if (id !== labelHover) { labelHover = id; needStatic = true; schedule(); }
    } else {
      const L = laneAt(y);
      if (app.tool === 'zoom') cur = e.shiftKey ? 'zoom-out' : 'zoom-in';
      else if (L) {
        const hit = hitClip(L, x, y);
        if (hit && (hit.part === 'fadein' || hit.part === 'fadeout')) cur = 'ew-resize';
        else if (hit && (hit.part === 'hdr' || app.tool === 'shift')) cur = 'grab';
        else if (app.tool === 'envelope' && hit) cur = 'crosshair';
        else if (app.tool === 'draw' && hit) cur = 'crosshair';
        else if (selEdgeHit(x)) cur = 'col-resize';
        else cur = 'text';
      }
    }
    wrap.style.cursor = cur;
  }

  function onPointerUp(e) {
    stopAutoScroll();
    if (!drag) return;
    const d = drag;
    drag = null;
    live.snapX = null;
    try { wrap.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
    switch (d.type) {
      case 'select':
        if (!d.moved && !d.edge && !d.ruler && !hasSel()) { cursorToFromClick(); }
        break;
      case 'shift': if (d.changed) endLive('Time shift', d.snap); break;
      case 'fade': if (d.changed) endLive('Fade ' + d.which, d.snap); break;
      case 'env': if (d.changed) endLive('Edit envelope', d.snap); break;
      case 'draw': if (d.changed) { endLive('Draw samples', d.snap); } break;
      case 'zoom': zoomUp(d, e); break;
      case 'labelmove': if (d.changed) endLive('Edit label', d.snap); break;
    }
    touch();
  }
  function cursorToFromClick() { /* cursor already set at pointer down */ }

  // -------------------------------------------------------------- shift tool
  function shiftDown(e, L, hit, x, y) {
    const c = hit.clip;
    if (!app.selTracks.includes(L.t.id)) selectTrack(L.t.id);
    drag = { type: 'shift', clip: c, track: L.t, origStart: c.start, startX: x, startY: y, snap: beginLive(), changed: false };
    wrap.setPointerCapture(e.pointerId);
  }
  function shiftMove(x, y) {
    const d = drag;
    const dx = (x - d.startX) * app.view.spp;
    if (!d.changed && Math.abs(x - d.startX) < 3 && Math.abs(y - d.startY) < 3) return;
    d.changed = true;
    let ns = Math.max(0, Math.round(d.origStart + dx));
    // snap clip start/end to other edges
    if (app.snap) {
      const spp = app.view.spp, thr = 8 * spp;
      let best = null, bd = thr;
      const consider = (target, offset) => { const dd = Math.abs(ns + offset - target); if (dd < bd) { bd = dd; best = target - offset; } };
      const cands = [0, ...app.project.labels.flatMap((l) => [l.start, l.end]), app.sel.s];
      for (const t of app.project.tracks) for (const c of t.clips) if (c !== d.clip) cands.push(c.start, clipEnd(c));
      for (const cd of cands) { consider(cd, 0); consider(cd, d.clip.len); }
      if (best != null) { ns = Math.max(0, best); live.snapX = (best - app.view.x0) / spp; } else live.snapX = null;
    }
    d.clip.start = ns;
    // move between tracks
    const L2 = laneAt(Math.max(TOP, y));
    if (L2 && L2.t !== d.track) {
      d.track.clips = d.track.clips.filter((c) => c !== d.clip);
      const moved = d.clip;
      L2.t.clips.push(moved);
      d.track = L2.t;
      d.clip = L2.t.clips[L2.t.clips.length - 1];
      app.selTracks = [L2.t.id];
    }
    touch();
  }

  // -------------------------------------------------------------- fades
  function fadeDown(e, L, hit, which) {
    drag = { type: 'fade', which, clip: hit.clip, px0: hit.px0, px1: hit.px1, snap: beginLive(), changed: false };
    wrap.setPointerCapture(e.pointerId);
  }
  function fadeMove(x) {
    const d = drag, c = d.clip, spp = app.view.spp;
    d.changed = true;
    if (d.which === 'in') {
      const v = Math.round((x - d.px0 - 7) * spp);
      c.fadeIn = Math.max(0, Math.min(v, c.len - c.fadeOut));
    } else {
      const v = Math.round((d.px1 - 7 - x) * spp);
      c.fadeOut = Math.max(0, Math.min(v, c.len - c.fadeIn));
    }
    touch();
  }

  // -------------------------------------------------------------- envelope
  function envelopeDown(e, L, hit, x, y) {
    const c = hit.clip;
    const top = TOP + L.y - app.scrollY + CLIP_HDR, h = L.h - CLIP_HDR - 1;
    const snap = beginLive();
    let idx = envPointAt(hit, L, x, y);
    if (e.altKey && idx >= 0 || (e.detail === 2 && idx >= 0)) {
      c.env.splice(idx, 1);
      if (c.env.length <= 1) c.env = null;
      endLive('Remove envelope point', snap); return;
    }
    if (idx < 0) {
      const t = Math.max(0, Math.min(c.len, Math.round((x - hit.px0) * app.view.spp)));
      const g = yEnv(y, top, h);
      if (!c.env || !c.env.length) c.env = [{ t: 0, g: 1 }, { t: c.len, g: 1 }];
      c.env.push({ t, g });
      c.env.sort((a, b) => a.t - b.t);
      idx = c.env.findIndex((p) => p.t === t && p.g === g);
    }
    drag = { type: 'env', clip: c, idx, top, h, px0: hit.px0, snap, changed: true };
    wrap.setPointerCapture(e.pointerId);
    touch();
  }
  function envMove(x, y) {
    const d = drag, c = d.clip;
    const p = c.env[d.idx];
    if (!p) return;
    const lo = d.idx > 0 ? c.env[d.idx - 1].t + 1 : 0;
    const hi = d.idx < c.env.length - 1 ? c.env[d.idx + 1].t - 1 : c.len;
    if (d.idx === 0) p.t = 0; else if (d.idx === c.env.length - 1) p.t = c.len;
    else p.t = Math.max(lo, Math.min(hi, Math.round((x - d.px0) * app.view.spp)));
    p.g = Math.round(yEnv(y, d.top, d.h) * 100) / 100;
    touch();
  }

  // -------------------------------------------------------------- draw tool
  function drawDown(e, L, hit, x, y) {
    if (app.view.spp > 2.5) { toast('Zoom in until individual samples are visible (e.g. press 1) to draw waveforms.', 'info'); return; }
    const c = hit.clip;
    const src = SRC.get(c.srcId);
    if (!src || src.live) return;
    const snap = beginLive();
    // give this clip its own copy of the audio so other clips are unaffected
    const copy = src.ch.map((ch) => ch.slice(c.off, c.off + c.len));
    const ns = addSource(copy);
    c.srcId = ns.id; c.off = 0;
    const nch = ns.ch.length;
    const trackNch = Math.max(nch, L.t.clips.some((k) => (SRC.get(k.srcId)?.ch.length || 1) > 1) ? 2 : 1);
    drag = { type: 'draw', clip: c, src: ns, L, snap, changed: false, last: null, nch, trackNch };
    wrap.setPointerCapture(e.pointerId);
    drawMove(x, y);
  }
  function drawMove(x, y) {
    const d = drag, c = d.clip, src = d.src;
    const bodyTop = TOP + d.L.y - app.scrollY + CLIP_HDR, bodyH = d.L.h - CLIP_HDR - 1;
    const chCount = d.trackNch;
    const mode = d.L.t.view;
    const waveH = mode === 'multi' ? Math.floor(bodyH * 0.5) : bodyH;
    const chH = waveH / chCount;
    let ch = Math.max(0, Math.min(chCount - 1, Math.floor((y - bodyTop) / chH)));
    if (d.ch == null) d.ch = ch; else ch = d.ch;
    const sc = Math.min(ch, src.ch.length - 1);
    const centre = bodyTop + ch * chH + chH / 2, half = chH / 2 - 1.5;
    let v = -(y - centre) / half;
    v = Math.max(-1, Math.min(1, v));
    const g = c.gain || 1;
    v = v / (g || 1);
    const pos = (x * app.view.spp + app.view.x0) - c.start;
    const idx = Math.round(pos);
    if (idx < 0 || idx >= c.len) return;
    const data = src.ch[sc];
    if (d.last) {
      const [li, lv] = d.last;
      const a = Math.min(li, idx), b = Math.max(li, idx);
      for (let i = a; i <= b; i++) {
        const t = b === a ? 1 : (i - li) / (idx - li);
        if (i >= 0 && i < c.len) data[i] = lv + (v - lv) * t;
      }
    } else data[idx] = v;
    d.last = [idx, v];
    d.changed = true;
    invalidatePeaks(src);
    touch();
  }

  // -------------------------------------------------------------- zoom tool
  function zoomDown(e, x) {
    drag = { type: 'zoom', startX: x, curX: x, shift: e.shiftKey };
    zoomBox = { a: x, b: x };
    wrap.setPointerCapture(e.pointerId);
  }
  function zoomUp(d, e) {
    zoomBox = null;
    const [x] = localXY(e);
    if (Math.abs(x - d.startX) > 6 && !d.shift) {
      const a = px2s(Math.min(x, d.startX)), b = px2s(Math.max(x, d.startX));
      zoomToRange(a, b, 0);
    } else zoomAt(d.shift || e.button === 2 ? 2 : 0.5, px2s(d.startX));
  }

  // -------------------------------------------------------------- labels
  function hitLabel(x, y) {
    if (y < RULER_H || y >= TOP) return null;
    const rects = labelRects(app, app.viewW);
    const row = y < RULER_H + LABEL_ROW + 1 ? 0 : 1;
    for (let i = rects.length - 1; i >= 0; i--) {
      const { l, x0, x1, row: r, tw } = rects[i];
      if (r !== row) continue;
      if (l.end > l.start) {
        if (Math.abs(x - x0) <= 4) return { l, part: 'l' };
        if (Math.abs(x - x1) <= 4) return { l, part: 'r' };
        if (x > x0 && x < x1) return { l, part: 'body' };
      } else if (x >= x0 - 3 && x <= x0 + tw) return { l, part: 'body', point: true };
    }
    return null;
  }

  function labelDown(e, x, y) {
    const h = hitLabel(x, y);
    if (!h) {
      app.selLabel = null;
      if (e.detail === 2) {
        const s = Math.max(0, snapSample(px2s(x), null, true));
        const at = hasSel() ? { s: app.sel.s, e: app.sel.e } : { s, e: s };
        const id = addLabel('', at);
        app.selLabel = id; startLabelEdit(id);
      } else beginSelect(e, x, null);
      return;
    }
    app.selLabel = h.l.id;
    if (e.detail === 2) { startLabelEdit(h.l.id); return; }
    setSel(h.l.start, h.l.end);
    drag = { type: 'labelmove', l: h.l, part: h.part, startX: x, o0: h.l.start, o1: h.l.end, snap: beginLive(), changed: false };
    wrap.setPointerCapture(e.pointerId);
    touch();
  }
  function labelMove(x) {
    const d = drag, l = d.l;
    if (!d.changed && Math.abs(x - d.startX) < 3) return;
    d.changed = true;
    const dx = (x - d.startX) * app.view.spp;
    if (d.part === 'body') {
      const ln = d.o1 - d.o0;
      l.start = Math.max(0, snapSample(Math.round(d.o0 + dx), null, true)); l.end = l.start + ln;
    } else if (d.part === 'l') l.start = Math.max(0, Math.min(d.o1, snapSample(Math.round(d.o0 + dx), null, true)));
    else l.end = Math.max(d.o0, snapSample(Math.round(d.o1 + dx), null, true));
    touch();
  }

  function focusSel(node) { node.focus(); node.select(); }
  function startLabelEdit(id) {
    const l = app.project.labels.find((x) => x.id === id);
    if (!l) return;
    editText = l.text;
    const spp = app.view.spp;
    const x = (l.start - app.view.x0) / spp;
    editBox = { id, x: Math.max(4, Math.min(app.viewW - 190, x)), y: RULER_H + 1 };
    app.editLabel = null;
  }
  function commitLabelEdit() {
    if (!editBox) return;
    const id = editBox.id;
    const text = editText;
    editBox = null;
    updateLabel(id, { text }, 'Edit label text');
    wrap && wrap.focus({ preventScroll: true });
  }
  $effect(() => {
    if (app.editLabel) startLabelEdit(app.editLabel);
  });

  function onDblClick() {}

  // -------------------------------------------------------------- wheel / scrollbars / context menu
  function onWheel(e) {
    e.preventDefault();
    const [x] = localXY(e);
    if (e.ctrlKey || e.metaKey) {
      zoomAt(e.deltaY > 0 ? 1.25 : 0.8, px2s(x));
    } else if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
      const d = (e.shiftKey ? e.deltaY : e.deltaX) || 0;
      app.view.x0 = Math.max(0, app.view.x0 + d * app.view.spp);
      clampView(); touch();
    } else {
      app.scrollY += e.deltaY;
      clampScrollY();
    }
  }

  function onContext(e) {
    e.preventDefault();
    const [x, y] = localXY(e);
    if (y < TOP) return;
    const L = laneAt(y);
    const items = [];
    const hit = L ? hitClip(L, x, y) : null;
    items.push({ label: 'Cut', cmd: 'edit.cut' }, { label: 'Copy', cmd: 'edit.copy' }, { label: 'Paste', cmd: 'edit.paste' }, { label: 'Delete', cmd: 'edit.delete' }, { sep: true });
    items.push({ label: 'Split here', cmd: 'edit.split' }, { label: 'Trim to selection', cmd: 'edit.trim' }, { label: 'Silence', cmd: 'edit.silence' });
    if (hit) {
      items.push({ sep: true }, { label: 'Select this clip', run: () => { setSel(hit.clip.start, clipEnd(hit.clip)); selectTrack(L.t.id); touch(); } });
      items.push({ label: 'Clear fades & envelope', run: () => commit('Clear clip shaping', () => { hit.clip.fadeIn = 0; hit.clip.fadeOut = 0; hit.clip.env = null; hit.clip.gain = 1; }) });
      items.push({ label: 'Delete this clip', run: () => commit('Delete clip', () => { L.t.clips = L.t.clips.filter((c) => c !== hit.clip); }) });
    }
    app.ctxMenu = { x: e.clientX, y: e.clientY, items };
  }

  // horizontal scrollbar
  let barDrag = null;
  const hb = $derived.by(() => {
    app.rev; app.view.x0; app.view.spp; app.viewW;
    const sr = app.project.sampleRate;
    const total = Math.max(projectEnd() * 1.08, app.view.x0 + app.viewW * app.view.spp, sr * 10);
    const vis = app.viewW * app.view.spp;
    return { total, left: Math.max(0, app.view.x0) / total, width: Math.min(1, vis / total) };
  });
  function barDown(e) {
    const r = hbar.getBoundingClientRect();
    const thumbL = hb.left * r.width, thumbW = Math.max(28, hb.width * r.width);
    const x = e.clientX - r.left;
    if (x >= thumbL && x <= thumbL + thumbW) barDrag = { off: x - thumbL };
    else { barDrag = { off: thumbW / 2 }; barMove(e); }
    hbar.setPointerCapture(e.pointerId);
  }
  function barMove(e) {
    if (!barDrag) return;
    const r = hbar.getBoundingClientRect();
    const x = e.clientX - r.left - barDrag.off;
    app.view.x0 = Math.max(0, (x / r.width) * hb.total);
    touch();
  }
  function barUp(e) { barDrag = null; try { hbar.releasePointerCapture(e.pointerId); } catch { /* ignore */ } }

  function onKey(e) { void e; }

  // vertical scrolling of headers
  const headerOffset = $derived(-app.scrollY);
  const totalH = $derived.by(() => { app.rev; return totalTracksHeight(app.project); });

  function onDrop(e) { void e; }
</script>

<div class="timeline">
  <div class="headers" style="width: 214px">
    <div class="hdr-top" style="height:{TOP}px">
      <div class="hdr-ruler">
        <span class="muted">Tracks</span>
        <button class="btn small" title="Add an empty track" onclick={() => runCommand('trk.add')}>+ Track</button>
      </div>
      <div class="hdr-labels"><span>Labels</span><span class="hint">double-click to add</span></div>
    </div>
    <div class="hdr-body">
      <div style="transform: translateY({headerOffset}px)">
        {#each app.project.tracks as t, i (t.id)}
          <TrackHeader track={t} index={i} selected={app.selTracks.includes(t.id)} />
        {/each}
      </div>
    </div>
  </div>
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <div class="canvas-wrap" bind:this={wrap} tabindex="-1" role="application" aria-label="Waveform timeline"
    onpointerdown={onPointerDown} onpointermove={onPointerMove} onpointerup={onPointerUp} onpointercancel={onPointerUp}
    onwheel={onWheel} oncontextmenu={onContext} ondblclick={onDblClick} onkeydown={onKey}>
    <canvas bind:this={cStatic} class="layer"></canvas>
    <canvas bind:this={cOver} class="layer over"></canvas>
    {#if zoomBox}
      <div class="zoombox" style="left:{Math.min(zoomBox.a, zoomBox.b)}px; width:{Math.abs(zoomBox.b - zoomBox.a)}px; top:{TOP}px; bottom:0"></div>
    {/if}
    {#if editBox}
      <input class="label-edit" type="text" bind:value={editText} {@attach focusSel} style="left:{editBox.x}px; top:{editBox.y}px"
        onkeydown={(e) => { e.stopPropagation(); if (e.key === 'Enter') commitLabelEdit(); else if (e.key === 'Escape') { editBox = null; } }}
        onblur={commitLabelEdit} placeholder="Label text" />
    {/if}
    {#if app.project.tracks.length === 0}
      <div class="empty-hint">
        <div class="big">No tracks yet</div>
        <div>Press <kbd>R</kbd> to record, drop an audio file here, or open a demo from the <b>Demos</b> menu.</div>
      </div>
    {/if}
  </div>
  <div class="vtrack" title="Scroll tracks" style="display:{totalH > wrapH - TOP ? 'block' : 'none'}">
    <div class="vthumb" style="top:{(app.scrollY / Math.max(1, totalH + 24)) * (wrapH - TOP)}px; height:{Math.max(24, ((wrapH - TOP) / Math.max(1, totalH + 24)) * (wrapH - TOP))}px"></div>
  </div>
</div>
<div class="hscroll" role="scrollbar" aria-controls="timeline" aria-valuenow="0" tabindex="-1" bind:this={hbar}
  onpointerdown={barDown} onpointermove={barMove} onpointerup={barUp}>
  <div class="hthumb" style="left:{hb.left * 100}%; width:max({hb.width * 100}%, 28px)"></div>
</div>

<style>
  .timeline { display: flex; flex: 1; min-height: 0; position: relative; background: var(--bg); }
  .headers { flex: none; display: flex; flex-direction: column; background: var(--bg2); border-right: 1px solid var(--line); z-index: 2; }
  .hdr-top { flex: none; border-bottom: 1px solid var(--line); background: #0b1424; display: flex; flex-direction: column; }
  .hdr-ruler { height: 30px; display: flex; align-items: center; justify-content: space-between; padding: 0 8px; }
  .hdr-labels { flex: 1; display: flex; align-items: center; justify-content: space-between; padding: 0 8px; color: #7cf5c0; font-size: 11px; font-weight: 600; border-top: 1px solid var(--line); }
  .hdr-labels .hint { color: var(--dim); font-weight: 400; font-size: 10px; }
  .muted { color: var(--muted); font-size: 11px; letter-spacing: 0.08em; text-transform: uppercase; }
  .hdr-body { flex: 1; overflow: hidden; position: relative; }
  .canvas-wrap { flex: 1; position: relative; overflow: hidden; min-width: 0; outline: none; touch-action: none; }
  .layer { position: absolute; left: 0; top: 0; }
  .over { pointer-events: none; }
  .zoombox { position: absolute; border: 1px dashed var(--accent); background: rgba(90, 209, 255, 0.12); pointer-events: none; }
  .label-edit { position: absolute; width: 180px; z-index: 5; background: #0a1a1a; border-color: var(--mint); height: 22px; padding: 1px 6px; }
  .empty-hint { position: absolute; left: 0; right: 0; top: 90px; text-align: center; color: var(--muted); pointer-events: none; }
  .empty-hint .big { font-size: 20px; color: var(--text); margin-bottom: 6px; }
  kbd { background: #1b2b4a; border: 1px solid var(--line2); border-radius: 4px; padding: 0 5px; font-family: var(--mono); font-size: 11px; }
  .vtrack { width: 8px; position: relative; margin-top: 54px; background: #0a1325; }
  .vthumb { position: absolute; left: 1px; right: 1px; background: #2a4170; border-radius: 4px; }
  .hscroll { height: 14px; background: #0a1325; border-top: 1px solid var(--line); position: relative; margin-left: 214px; cursor: pointer; }
  .hthumb { position: absolute; top: 2px; bottom: 2px; background: #2a4170; border-radius: 5px; }
  .hthumb:hover { background: #3a5a99; }
</style>
