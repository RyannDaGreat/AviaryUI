// Canvas rendering for the multitrack timeline (static layer + overlay layer).
import { SRC, clipEnd, clipGainAt, clipHasShaping, TRACK_COLORS, fadeCurve, trackChannels } from './project.js';
import { columnStats, stat } from './peaks.js';
import { drawSpectrogram, freqToFrac } from './spectro.js';

export const RULER_H = 30;
export const LABEL_H = 42;
export const LABEL_ROW = 20;
export const TOP = RULER_H + LABEL_H;
export const CLIP_HDR = 16;
export const LANE_GAP = 3;
export const GMAX = 1.5;

export const C = {
  bg: '#0a1020',
  lane: '#0e1729',
  laneAlt: '#0f192d',
  grid: 'rgba(120,160,210,0.10)',
  gridMajor: 'rgba(120,160,210,0.20)',
  text: '#9fb3cf',
  ruler: '#0c1527',
  playhead: '#ffa63d',
  selFill: 'rgba(104,190,255,0.20)',
  selFillDim: 'rgba(104,190,255,0.07)',
  selEdge: 'rgba(140,210,255,0.95)',
};

export function hexToRgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const rgba = (hex, a) => { const [r, g, b] = hexToRgb(hex); return `rgba(${r},${g},${b},${a})`; };

export function layoutTracks(project) {
  const out = [];
  let y = 0;
  for (const t of project.tracks) {
    out.push({ t, y, h: t.height });
    y += t.height + LANE_GAP;
  }
  return out;
}
export function totalTracksHeight(project) {
  let y = 0;
  for (const t of project.tracks) y += t.height + LANE_GAP;
  return y;
}

// ---- nice ruler steps
const SEC_STEPS = [0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600];
export function rulerStep(spp, sr, minPx = 80) {
  const minSamples = spp * minPx;
  // sample-level steps for deep zoom
  const smp = [1, 2, 5, 10, 20, 50, 100, 200, 500];
  for (const s of smp) if (s >= minSamples && s < 0.001 * sr) return { step: s, unit: 'smp' };
  for (const s of SEC_STEPS) if (s * sr >= minSamples) return { step: s * sr, unit: 'sec' };
  return { step: 3600 * sr, unit: 'sec' };
}

export function fmtRuler(samples, step, sr, unit, fmt) {
  if (fmt === 'samples' || unit === 'smp') return String(Math.round(samples));
  const sec = samples / sr;
  const stepSec = step / sr;
  const dec = stepSec >= 1 ? 0 : Math.min(3, Math.ceil(-Math.log10(stepSec) - 1e-9));
  if (fmt === 'seconds') return sec.toFixed(dec) + 's';
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  const h = Math.floor(m / 60);
  const sStr = dec ? s.toFixed(dec).padStart(3 + dec, '0') : String(Math.floor(s + 1e-6)).padStart(2, '0');
  if (h > 0) return h + ':' + String(m % 60).padStart(2, '0') + ':' + sStr;
  return m + ':' + sStr;
}

function ampY(a, db, centre, half) {
  if (a > 1) a = 1; else if (a < -1) a = -1;
  if (db) {
    const m = Math.abs(a);
    const l = m < 0.001 ? 0 : (20 * Math.log10(m) + 60) / 60;
    return centre - Math.sign(a) * Math.max(0, l) * half;
  }
  return centre - a * half;
}

export function clipBodyRect(layout, clip) {
  const y0 = TOP + layout.y; // caller subtracts scroll
  return { top: y0 + CLIP_HDR, h: layout.h - CLIP_HDR - 1 };
}

export function envY(g, top, h) {
  return top + h - (Math.min(GMAX, Math.max(0, g)) / GMAX) * h;
}
export function yEnv(y, top, h) {
  return Math.min(GMAX, Math.max(0, ((top + h - y) / h) * GMAX));
}

// ============================================================ static layer
export function drawStatic(ctx, app, w, h, dpr, opts) {
  const { project, view } = app;
  const sr = project.sampleRate;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, w, h);

  const lanes = layoutTracks(project);
  const scrollY = app.scrollY;
  const spp = view.spp;
  const x0s = view.x0;
  const ruler = rulerStep(spp, sr);

  // ---------- track area
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, TOP, w, h - TOP);
  ctx.clip();
  ctx.fillStyle = '#080e1b';
  ctx.fillRect(0, TOP, w, h - TOP);

  const firstTick = Math.floor(x0s / ruler.step) * ruler.step;
  const lastTick = x0s + w * spp;

  for (const L of lanes) {
    const y = TOP + L.y - scrollY;
    if (y > h || y + L.h < TOP) continue;
    ctx.fillStyle = C.lane;
    ctx.fillRect(0, y, w, L.h);
  }
  // grid
  ctx.lineWidth = 1;
  for (let t = firstTick; t <= lastTick; t += ruler.step) {
    const x = Math.round((t - x0s) / spp) + 0.5;
    ctx.strokeStyle = C.grid;
    ctx.beginPath(); ctx.moveTo(x, TOP); ctx.lineTo(x, h); ctx.stroke();
  }

  for (const L of lanes) {
    const y = TOP + L.y - scrollY;
    if (y > h || y + L.h < TOP) continue;
    const track = L.t;
    const colour = TRACK_COLORS[track.color % TRACK_COLORS.length];
    const dim = project.tracks.some((t) => t.solo) ? !track.solo : track.mute;
    ctx.globalAlpha = dim ? 0.45 : 1;
    // center line(s) for waveform
    const nch = trackChannels(track);
    for (const clip of track.clips) {
      drawClip(ctx, app, track, clip, y, L.h, colour, nch, w, opts);
    }
    ctx.globalAlpha = 1;
    if (!track.clips.length) {
      ctx.fillStyle = 'rgba(150,175,210,0.25)';
      ctx.font = '12px system-ui, sans-serif';
      ctx.fillText('Empty track — record, import or paste audio here', 14, y + L.h / 2 + 4);
    }
    // lane bottom line
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(0, y + L.h, w, LANE_GAP);
  }
  ctx.restore();

  drawRuler(ctx, app, w, ruler);
  drawLabels(ctx, app, w, h, opts);
}

function drawClip(ctx, app, track, clip, laneY, laneH, colour, nch, w, opts) {
  const { view, project } = app;
  const spp = view.spp, x0s = view.x0, sr = project.sampleRate;
  const px0 = (clip.start - x0s) / spp;
  const px1 = (clipEnd(clip) - x0s) / spp;
  if (px1 < 0 || px0 > w) return;
  const src = SRC.get(clip.srcId);
  const bx0 = Math.max(0, Math.floor(px0)), bx1 = Math.min(w, Math.ceil(px1));
  const bodyTop = laneY + CLIP_HDR, bodyH = laneH - CLIP_HDR - 1;
  // body bg
  ctx.fillStyle = rgba(colour, 0.10);
  ctx.fillRect(px0, bodyTop, px1 - px0, bodyH);

  if (src && bodyH > 8) {
    const mode = track.view;
    const waveH = mode === 'multi' ? Math.floor(bodyH * 0.5) : bodyH;
    const showWave = mode !== 'spec';
    const showSpec = mode !== 'wave';
    ctx.save();
    ctx.beginPath();
    ctx.rect(bx0, bodyTop, bx1 - bx0, bodyH);
    ctx.clip();
    if (showWave) drawWave(ctx, app, clip, src, track, colour, bx0, bx1, bodyTop, waveH, nch);
    if (showSpec) {
      const sy = mode === 'multi' ? bodyTop + waveH + 1 : bodyTop;
      const sh = mode === 'multi' ? bodyH - waveH - 1 : bodyH;
      drawSpectrogram(ctx, src, clip, view, bx0, bx1, sy, sh, {
        sr, scale: app.spectro.scale, maxFreq: app.spectro.maxFreq, range: app.spectro.range,
      });
    }
    if (showSpec) {
      const sy = mode === 'multi' ? bodyTop + waveH + 1 : bodyTop;
      const sh = mode === 'multi' ? bodyH - waveH - 1 : bodyH;
      drawFreqTicks(ctx, bx0, sy, sh, app.spectro.scale, Math.min(app.spectro.maxFreq, sr / 2), Math.max(px0, 0));
    }
    // env / fade lines
    drawGainLines(ctx, app, clip, px0, px1, bodyTop, bodyH, colour, opts);
    ctx.restore();
  }

  // header
  ctx.fillStyle = rgba(colour, 0.88);
  ctx.fillRect(px0, laneY, Math.max(1, px1 - px0), CLIP_HDR - 1);
  ctx.save();
  ctx.beginPath();
  ctx.rect(Math.max(px0, 0), laneY, Math.min(px1, w) - Math.max(px0, 0), CLIP_HDR);
  ctx.clip();
  ctx.fillStyle = '#06101e';
  ctx.font = '600 10.5px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  const label = clip.name || track.name;
  const tx = Math.max(px0, 0) + 16;
  ctx.fillText(label, tx, laneY + CLIP_HDR / 2);
  // fade handles
  const fi = clip.fadeIn / spp, fo = clip.fadeOut / spp;
  drawHandle(ctx, px0 + 7 + fi, laneY + CLIP_HDR / 2, clip.fadeIn > 0);
  drawHandle(ctx, px1 - 7 - fo, laneY + CLIP_HDR / 2, clip.fadeOut > 0);
  ctx.restore();
  ctx.textBaseline = 'alphabetic';
  // clip border
  ctx.strokeStyle = rgba(colour, 0.9);
  ctx.lineWidth = 1;
  ctx.strokeRect(Math.round(px0) + 0.5, laneY + 0.5, Math.max(1, Math.round(px1 - px0) - 1), laneH - 1);
}

function drawFreqTicks(ctx, bx0, sy, sh, scale, maxF, x0) {
  ctx.font = '9px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  const x = Math.max(x0, 0) + 3;
  let lastY = 1e9;
  for (const f of [100, 250, 500, 1000, 2000, 4000, 8000, 12000, 16000]) {
    if (f >= maxF * 0.97) continue;
    const y = sy + (1 - freqToFrac(f, scale, maxF)) * sh;
    if (y < sy + 5 || y > sy + sh - 5 || Math.abs(y - lastY) < 12) continue;
    lastY = y;
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(x - 3, Math.round(y), 5, 1);
    ctx.fillStyle = 'rgba(220,235,255,0.75)';
    ctx.fillText(f >= 1000 ? f / 1000 + 'k' : String(f), x + 4, y);
  }
  ctx.textBaseline = 'alphabetic';
  void bx0;
}

function drawHandle(ctx, x, y, active) {
  ctx.beginPath();
  ctx.arc(x, y, 3.6, 0, Math.PI * 2);
  ctx.fillStyle = active ? '#fff' : 'rgba(6,16,30,0.9)';
  ctx.fill();
  ctx.strokeStyle = active ? '#06101e' : 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawGainLines(ctx, app, clip, px0, px1, top, h, colour, opts) {
  const spp = app.view.spp;
  const showEnv = app.tool === 'envelope' || (clip.env && clip.env.length);
  const hasFade = clip.fadeIn > 0 || clip.fadeOut > 0;
  if (!showEnv && !hasFade) return;
  ctx.lineWidth = 1.5;
  const active = app.tool === 'envelope';
  ctx.strokeStyle = active ? '#ffd166' : 'rgba(255,230,160,0.75)';
  ctx.beginPath();
  const step = Math.max(2, Math.min(8, Math.round(6)));
  const a = Math.max(px0, -4), b = Math.min(px1, app.viewW + 4);
  let first = true;
  for (let x = a; x <= b + step; x += step) {
    const xx = Math.min(x, b);
    const rel = Math.round((xx - px0) * spp);
    const g = clipGainAt(clip, Math.min(clip.len - 1, Math.max(0, rel)));
    const y = envY(g, top, h);
    if (first) { ctx.moveTo(xx, y); first = false; } else ctx.lineTo(xx, y);
    if (xx >= b) break;
  }
  ctx.stroke();
  if (active && clip.env) {
    for (const p of clip.env) {
      const x = px0 + p.t / spp;
      if (x < -6 || x > app.viewW + 6) continue;
      const y = envY(p.g, top, h);
      ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#ffd166'; ctx.fill();
      ctx.strokeStyle = '#1a1200'; ctx.lineWidth = 1; ctx.stroke();
    }
  }
  void colour; void opts;
}

function drawWave(ctx, app, clip, src, track, colour, bx0, bx1, top, h, nch) {
  const { view } = app;
  const spp = view.spp;
  const x0s = view.x0;
  const db = app.dbWave;
  const chCount = Math.min(nch, src.ch.length === 1 && nch === 2 ? 2 : src.ch.length);
  const chH = h / chCount;
  const shaped = clipHasShaping(clip);
  const hasDyn = clip.fadeIn > 0 || clip.fadeOut > 0 || (clip.env && clip.env.length);
  const peakCol = rgba(colour, 0.50), rmsCol = rgba(colour, 0.95);
  for (let c = 0; c < chCount; c++) {
    const cy0 = top + c * chH;
    const centre = cy0 + chH / 2;
    const half = chH / 2 - 1.5;
    const sc = Math.min(c, src.ch.length - 1);
    // zero line
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.fillRect(bx0, Math.round(centre), bx1 - bx0, 1);
    if (c > 0) { ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(bx0, cy0, bx1 - bx0, 1); }
    const baseG = clip.gain;
    if (spp < 1.0) {
      // sample-level: draw interpolated line with dots/stems
      const sA = Math.floor(clip.off + (x0s + bx0 * spp - clip.start)) - 1;
      const sB = Math.ceil(clip.off + (x0s + bx1 * spp - clip.start)) + 1;
      const ppx = 1 / spp;
      ctx.beginPath();
      let started = false;
      const data = src.ch[sc];
      const pts = [];
      for (let i = Math.max(clip.off, sA); i <= Math.min(clip.off + clip.len - 1, sB, src.length - 1); i++) {
        const rel = i - clip.off;
        const g = shaped ? (hasDyn ? clipGainAt(clip, rel) : baseG) : 1;
        const x = (clip.start + rel - x0s) / spp;
        const y = ampY(data[i] * g, db, centre, half);
        pts.push(x, y);
        if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = rmsCol;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      if (ppx >= 6) {
        ctx.strokeStyle = rgba(colour, 0.45);
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let k = 0; k < pts.length; k += 2) { ctx.moveTo(pts[k], centre); ctx.lineTo(pts[k], pts[k + 1]); }
        ctx.stroke();
        ctx.fillStyle = '#fff';
        for (let k = 0; k < pts.length; k += 2) { ctx.beginPath(); ctx.arc(pts[k], pts[k + 1], 2.4, 0, 6.2832); ctx.fill(); }
      }
      continue;
    }
    for (let x = bx0; x < bx1; x++) {
      const a = clip.off + (x0s + x * spp - clip.start);
      const b = clip.off + (x0s + (x + 1) * spp - clip.start);
      if (b <= clip.off || a >= clip.off + clip.len) continue;
      const st = columnStats(src, sc, Math.max(a, clip.off), Math.min(b, clip.off + clip.len));
      let mn = st.min, mx = st.max, rm = st.rms;
      if (shaped) {
        const g = hasDyn ? clipGainAt(clip, Math.max(0, Math.min(clip.len - 1, (a + b) / 2 - clip.off))) : baseG;
        mn *= g; mx *= g; rm *= g;
      }
      const yMax = ampY(mx, db, centre, half), yMin = ampY(mn, db, centre, half);
      ctx.fillStyle = peakCol;
      ctx.fillRect(x, yMax, 1, Math.max(1, yMin - yMax));
      const r = db ? ampY(rm, true, centre, half) : null;
      const yr0 = db ? r : centre - Math.min(rm, 1) * half;
      const yr1 = db ? 2 * centre - r : centre + Math.min(rm, 1) * half;
      const lo = Math.max(yr0, yMax), hi = Math.min(yr1, yMin);
      ctx.fillStyle = rmsCol;
      ctx.fillRect(x, lo, 1, Math.max(1, hi - lo));
    }
  }
  void track;
}

// ============================================================ ruler + labels
function drawRuler(ctx, app, w, ruler) {
  const { view, project } = app;
  const sr = project.sampleRate;
  const spp = view.spp;
  ctx.fillStyle = C.ruler;
  ctx.fillRect(0, 0, w, RULER_H);
  ctx.fillStyle = '#243656';
  ctx.fillRect(0, RULER_H - 1, w, 1);
  ctx.font = '10.5px system-ui, sans-serif';
  ctx.textBaseline = 'alphabetic';
  const minor = ruler.step / (ruler.step >= 5 ? 5 : ruler.step >= 2 ? 2 : 1);
  const first = Math.floor(view.x0 / minor) * minor;
  const last = view.x0 + w * spp;
  ctx.fillStyle = '#6f87ad';
  for (let t = first; t <= last; t += minor) {
    const x = Math.round((t - view.x0) / spp) + 0.5;
    const major = Math.abs(t / ruler.step - Math.round(t / ruler.step)) < 1e-6;
    ctx.fillRect(x - 0.5, major ? RULER_H - 11 : RULER_H - 6, 1, major ? 10 : 5);
    if (major && t >= 0) {
      ctx.fillStyle = C.text;
      ctx.fillText(fmtRuler(t, ruler.step, sr, ruler.unit, app.timeFormat), x + 4, RULER_H - 12);
      ctx.fillStyle = '#6f87ad';
    }
  }
  if (ruler.unit === 'smp') {
    ctx.fillStyle = '#5ad1ff';
    ctx.font = '9px system-ui, sans-serif';
    ctx.fillText('SAMPLES', 6, 9);
  }
}

let measureCtx = null;
function textWidth(t) {
  if (!measureCtx) { measureCtx = document.createElement('canvas').getContext('2d'); measureCtx.font = '600 11px system-ui, sans-serif'; }
  return measureCtx.measureText(t).width;
}

export function labelRects(app, w) {
  const out = [];
  const spp = app.view.spp;
  const sorted = [...app.project.labels].sort((a, b) => a.start - b.start);
  const rowEnd = [-1e9, -1e9];
  for (const l of sorted) {
    const x0 = (l.start - app.view.x0) / spp, x1 = (l.end - app.view.x0) / spp;
    const tw = textWidth(l.text || '(label)') + 16;
    const right = l.end > l.start ? Math.max(x1, x0 + Math.min(tw, 60)) : x0 + tw;
    let row = rowEnd[0] <= x0 - 3 ? 0 : rowEnd[1] <= x0 - 3 ? 1 : (rowEnd[0] <= rowEnd[1] ? 0 : 1);
    rowEnd[row] = right;
    out.push({ l, x0, x1, row, tw });
  }
  return out;
}

function drawLabels(ctx, app, w, h, opts) {
  ctx.fillStyle = '#0b1424';
  ctx.fillRect(0, RULER_H, w, LABEL_H);
  ctx.fillStyle = '#1a2a47';
  ctx.fillRect(0, TOP - 1, w, 1);
  ctx.fillRect(0, RULER_H + LABEL_ROW + 1, w, 1);
  ctx.font = '600 11px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  const col = '#7cf5c0';
  for (const { l, x0, x1, row, tw } of labelRects(app, w)) {
    if (x1 < -300 || x0 > w + 10) continue;
    const point = l.end <= l.start;
    const active = (opts && opts.labelHover === l.id) || app.selLabel === l.id;
    const ry = RULER_H + 2 + row * (LABEL_ROW + 1);
    const rh = LABEL_ROW - 3;
    if (!point) {
      const bw = Math.max(3, x1 - x0);
      ctx.fillStyle = active ? 'rgba(124,245,192,0.30)' : 'rgba(124,245,192,0.16)';
      ctx.fillRect(x0, ry, bw, rh);
      ctx.strokeStyle = 'rgba(124,245,192,0.65)';
      ctx.strokeRect(x0 + 0.5, ry + 0.5, bw - 1, rh - 1);
      ctx.fillStyle = active ? '#fff' : col;
      ctx.save();
      ctx.beginPath(); ctx.rect(x0 + 1, ry, Math.max(0, bw - 2), rh); ctx.clip();
      ctx.fillText(l.text || '(label)', x0 + 6, ry + rh / 2 + 0.5);
      ctx.restore();
      ctx.fillStyle = 'rgba(124,245,192,0.30)';
      ctx.fillRect(Math.round(x0), TOP, 1, h - TOP);
      ctx.fillRect(Math.round(x1), TOP, 1, h - TOP);
    } else {
      ctx.fillStyle = col;
      ctx.fillRect(Math.round(x0), ry, 1.5, rh);
      ctx.fillStyle = active ? 'rgba(124,245,192,0.30)' : 'rgba(124,245,192,0.16)';
      ctx.fillRect(x0 + 2, ry, tw - 2, rh);
      ctx.fillStyle = active ? '#fff' : col;
      ctx.fillText(l.text || '(label)', x0 + 8, ry + rh / 2 + 0.5);
      ctx.fillStyle = 'rgba(124,245,192,0.30)';
      ctx.fillRect(Math.round(x0), TOP, 1, h - TOP);
    }
  }
  ctx.textBaseline = 'alphabetic';
}

// ============================================================ overlay layer
export function drawOverlay(ctx, app, w, h, dpr, live) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const { view, sel, project } = app;
  const spp = view.spp;
  const lanes = layoutTracks(project);
  const xs = (sel.s - view.x0) / spp, xe = (sel.e - view.x0) / spp;
  const range = sel.e > sel.s;

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, TOP, w, h - TOP);
  ctx.clip();
  if (range) {
    const a = Math.max(-2, xs), b = Math.min(w + 2, xe);
    // dim band across whole track area, brighter on selected tracks
    ctx.fillStyle = C.selFillDim;
    ctx.fillRect(a, TOP, b - a, h - TOP);
    ctx.fillStyle = C.selFill;
    for (const L of lanes) {
      if (!app.selTracks.includes(L.t.id)) continue;
      const y = TOP + L.y - app.scrollY;
      ctx.fillRect(a, y, b - a, L.h);
    }
    ctx.fillStyle = C.selEdge;
    if (xs >= 0 && xs <= w) ctx.fillRect(Math.round(xs), TOP, 1, h - TOP);
    if (xe >= 0 && xe <= w) ctx.fillRect(Math.round(xe) - 1, TOP, 1, h - TOP);
  } else if (xs >= 0 && xs <= w) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(Math.round(xs), TOP, 1, h - TOP);
  }
  // snap guide
  if (live && live.snapX != null) {
    ctx.fillStyle = 'rgba(255,209,102,0.8)';
    ctx.fillRect(Math.round(live.snapX), TOP, 1, h - TOP);
  }
  // playhead
  if (app.playing || app.recording) {
    const px = (app.playPos - view.x0) / spp;
    if (px >= -2 && px <= w + 2) {
      ctx.fillStyle = C.playhead;
      ctx.fillRect(Math.round(px) - 0.5, TOP, 1.5, h - TOP);
    }
  }
  ctx.restore();

  // ruler: selection span + playhead marker + cursor
  if (range) {
    ctx.fillStyle = 'rgba(104,190,255,0.28)';
    ctx.fillRect(Math.max(0, xs), 0, Math.min(w, xe) - Math.max(0, xs), RULER_H - 1);
  }
  const marker = (px, col) => {
    if (px < -6 || px > w + 6) return;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(px - 6, RULER_H - 12); ctx.lineTo(px + 6, RULER_H - 12); ctx.lineTo(px, RULER_H - 1);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(px - 0.5, RULER_H, 1, 0);
  };
  if (!range && xs >= 0 && xs <= w) marker(xs, '#e9f3ff');
  if (app.playing || app.recording) marker((app.playPos - view.x0) / spp, C.playhead);
}
