/**
 * Canvas painters for panel displays. Each takes a 2D context already scaled so 1 unit = 1 CSS pixel of the display,
 * its width and height, the module's ui() payload field, and the theme colours {bg, grid, trace, trace2, text, dim}.
 */

const GRID_DIVISIONS = 4;  // scope graticule: quarters each way

/**
 * Pure function. Polar point on a ring of n steps (step 0 at the top, clockwise).
 *
 * @example ringPoint(0, 4, 10, 10, 5) // {x: 10, y: 5}
 * @example ringPoint(1, 4, 10, 10, 5) // {x: 15, y: 10}
 */
export function ringPoint(i, n, cx, cy, r) {
  const a = (i / n) * 2 * Math.PI;
  return {x: Math.round((cx + r * Math.sin(a)) * 1000) / 1000, y: Math.round((cy - r * Math.cos(a)) * 1000) / 1000};
}

/** Command (paints). Background and graticule. */
function grid(ctx, w, h, c) {
  ctx.fillStyle = c.bg; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = c.grid; ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 1; i < GRID_DIVISIONS; i++) {
    const x = Math.round(w * i / GRID_DIVISIONS) + 0.5, y = Math.round(h * i / GRID_DIVISIONS) + 0.5;
    ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.moveTo(0, y); ctx.lineTo(w, y);
  }
  ctx.stroke();
}

/** Command (paints). Oscilloscope: up to two traces of ±1 samples. */
export function drawScope(ctx, w, h, traces, c) {
  grid(ctx, w, h, c);
  (traces ?? []).forEach((trace, k) => {
    if (!trace?.length) return;
    ctx.strokeStyle = k ? c.trace2 : c.trace; ctx.lineWidth = 1.5; ctx.lineJoin = "round";
    ctx.beginPath();
    for (let i = 0; i < trace.length; i++) {
      const x = i / (trace.length - 1) * w, y = h / 2 - Math.max(-1.1, Math.min(1.1, trace[i])) * (h / 2 - 2);
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.stroke();
  });
}

/** Command (paints). Spectrum bars, low to high, heights 0..1. */
export function drawSpectrum(ctx, w, h, bars, c) {
  grid(ctx, w, h, c);
  if (!bars?.length) return;
  const bw = w / bars.length;
  const gradient = ctx.createLinearGradient(0, h, 0, 0);
  gradient.addColorStop(0, c.trace2); gradient.addColorStop(1, c.trace);
  ctx.fillStyle = gradient;
  for (let i = 0; i < bars.length; i++) {
    const bh = bars[i] * h;
    ctx.fillRect(i * bw, h - bh, Math.max(1, bw - 1), bh);
  }
}

/** Command (paints). Euclidean ring: n steps, hits filled, the current step outlined. */
export function drawRing(ctx, w, h, ring, c) {
  ctx.fillStyle = c.bg; ctx.fillRect(0, 0, w, h);
  if (!ring?.n) return;
  const cx = w / 2, cy = h / 2, r = Math.min(w, h) / 2 - Math.min(w, h) * 0.12, dot = Math.max(2, Math.min(r * Math.PI / ring.n * 0.6, r * 0.18));
  ctx.strokeStyle = c.grid; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 2 * Math.PI); ctx.stroke();
  for (let i = 0; i < ring.n; i++) {
    const p = ringPoint(i, ring.n, cx, cy, r);
    ctx.beginPath(); ctx.arc(p.x, p.y, dot, 0, 2 * Math.PI);
    ctx.fillStyle = ring.hits[i] ? (i === ring.pos ? c.text : c.trace) : c.bg;
    ctx.fill();
    ctx.strokeStyle = i === ring.pos ? c.text : c.dim; ctx.lineWidth = i === ring.pos ? 2 : 1; ctx.stroke();
  }
}

/** Command (paints). A 0..1 curve (an envelope shape) with an optional cursor at 0..1. */
export function drawCurve(ctx, w, h, curve, c) {
  grid(ctx, w, h, c);
  const pts = curve?.points;
  if (!pts?.length) return;
  const pad = 3;
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const x = i / (pts.length - 1) * w, y = h - pad - pts[i] * (h - 2 * pad);
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  }
  ctx.strokeStyle = c.trace; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath();
  ctx.fillStyle = c.fill; ctx.fill();
  if (curve.cursor >= 0) {
    const x = Math.round(curve.cursor * w) + 0.5;
    ctx.strokeStyle = c.text; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
  }
}

/** Command (paints). Level meters, one vertical bar per channel (0..1), with a hot zone at the top. */
export function drawMeter(ctx, w, h, levels, c) {
  ctx.fillStyle = c.bg; ctx.fillRect(0, 0, w, h);
  const n = levels?.length ?? 0;
  if (!n) return;
  const gap = Math.max(2, w * 0.08), bw = (w - gap * (n + 1)) / n;
  const gradient = ctx.createLinearGradient(0, h, 0, 0);
  gradient.addColorStop(0, c.trace); gradient.addColorStop(0.8, c.trace); gradient.addColorStop(0.95, c.hot);
  levels.forEach((level, i) => {
    const x = gap + i * (bw + gap);
    ctx.fillStyle = c.grid; ctx.fillRect(x, gap, bw, h - 2 * gap);
    const lh = Math.min(1, level) * (h - 2 * gap);
    ctx.fillStyle = gradient; ctx.fillRect(x, h - gap - lh, bw, lh);
  });
}

export const PAINTERS = {scope: drawScope, spectrum: drawSpectrum, ring: drawRing, curve: drawCurve, meter: drawMeter};
