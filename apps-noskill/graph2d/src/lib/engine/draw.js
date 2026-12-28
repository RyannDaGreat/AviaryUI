// Canvas and SVG renderers for primitives, plus grid/axes generation.

import { toPx, toPy, toWx, toWy } from './plot.js';

export const THEMES = {
  light: {
    name: 'light', bg: '#ffffff', grid: '#d9e2ec', gridMinor: '#eef2f6', axis: '#3b4a5c', text: '#4a5a6c', halo: 'rgba(255,255,255,0.92)', ring: '#ffffff',
  },
  dark: {
    name: 'dark', bg: '#101a27', grid: '#2b3a4e', gridMinor: '#1a2638', axis: '#9fb3c8', text: '#aebfd1', halo: 'rgba(16,26,39,0.92)', ring: '#101a27',
  },
};

const FONT = '12px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

function stepFor(pxPerUnit, targetPx) {
  const raw = targetPx / pxPerUnit;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const m = raw / p;
  const mant = m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10;
  const step = mant * p;
  const minor = mant === 2 ? step / 4 : step / 5;
  return { step, minor };
}

const PI_STEPS = [1 / 12, 1 / 6, 1 / 4, 1 / 3, 1 / 2, 1, 2, 3, 4, 6, 12, 24, 60, 120];
function piStepFor(pxPerUnit, targetPx) {
  for (const c of PI_STEPS) if (c * Math.PI * pxPerUnit >= targetPx) return { step: c * Math.PI, minor: (c * Math.PI) / 2 };
  const s = Math.pow(10, Math.ceil(Math.log10(targetPx / pxPerUnit)));
  return { step: s, minor: s / 5 };
}

function fmtTick(v, step) {
  if (Math.abs(v) < step * 1e-9) return '0';
  const a = Math.abs(v);
  let s;
  if (a >= 1e6 || a < 1e-4) s = v.toExponential(1).replace('.0e', 'e').replace('e+', 'e');
  else {
    const dec = Math.min(8, Math.max(0, -Math.floor(Math.log10(step) + 1e-9)));
    s = v.toFixed(dec);
  }
  return s.replace('-', '−');
}

function fmtPiTick(v) {
  const u = v / Math.PI;
  if (Math.abs(u) < 1e-9) return '0';
  for (const d of [1, 2, 3, 4, 6, 12]) {
    const k = u * d;
    if (Math.abs(k - Math.round(k)) < 1e-6) {
      const kk = Math.round(k);
      const sign = kk < 0 ? '−' : '';
      const ak = Math.abs(kk);
      const num = ak === 1 ? 'π' : `${ak}π`;
      return d === 1 ? `${sign}${num}` : `${sign}${num}/${d}`;
    }
  }
  return fmtTick(v, Math.PI / 12);
}

export function gridInfo(view, settings) {
  const gx = settings.piX ? piStepFor(view.sx, 90) : stepFor(view.sx, 90);
  const gy = stepFor(view.sy, 70);
  return { gx, gy };
}

export function buildGrid(view, settings, theme) {
  const { w, h } = view;
  const prims = [];
  const xmin = toWx(view, 0), xmax = toWx(view, w), ymin = toWy(view, h), ymax = toWy(view, 0);
  const { gx, gy } = gridInfo(view, settings);
  const lines = (min, max, step, horizontal, skipEvery) => {
    const segs = [];
    const k0 = Math.ceil(min / step - 1e-9), k1 = Math.floor(max / step + 1e-9);
    if (k1 - k0 > 600) return segs;
    for (let k = k0; k <= k1; k++) {
      if (skipEvery && Math.abs(k * step / skipEvery - Math.round(k * step / skipEvery)) < 1e-6) continue;
      const v = k * step;
      if (horizontal) { const py = Math.round(toPy(view, v)) + 0.5; segs.push(0, py, w, py); }
      else { const px = Math.round(toPx(view, v)) + 0.5; segs.push(px, 0, px, h); }
    }
    return segs;
  };
  if (settings.showGrid !== false) {
    if (settings.showMinor !== false) {
      const mx = lines(xmin, xmax, gx.minor, false, gx.step);
      const my = lines(ymin, ymax, gy.minor, true, gy.step);
      if (mx.length || my.length) prims.push({ k: 'lines', segs: [...mx, ...my], color: theme.gridMinor, w: 1 });
    }
    const Mx = lines(xmin, xmax, gx.step, false);
    const My = lines(ymin, ymax, gy.step, true);
    if (Mx.length || My.length) prims.push({ k: 'lines', segs: [...Mx, ...My], color: theme.grid, w: 1 });
  }
  if (settings.showAxes !== false) {
    const ax = [];
    const x0 = toPx(view, 0), y0 = toPy(view, 0);
    if (y0 >= -1 && y0 <= h + 1) ax.push(0, Math.round(y0) + 0.5, w, Math.round(y0) + 0.5);
    if (x0 >= -1 && x0 <= w + 1) ax.push(Math.round(x0) + 0.5, 0, Math.round(x0) + 0.5, h);
    if (ax.length) prims.push({ k: 'lines', segs: ax, color: theme.axis, w: 1.6 });
    if (settings.showNumbers !== false) {
      const yAxisPx = Math.min(w - 8, Math.max(8, x0));
      const xAxisPy = Math.min(h - 6, Math.max(6, y0));
      const kx0 = Math.ceil(xmin / gx.step - 1e-9), kx1 = Math.floor(xmax / gx.step + 1e-9);
      if (kx1 - kx0 < 200) {
        for (let k = kx0; k <= kx1; k++) {
          const v = k * gx.step;
          if (Math.abs(v) < gx.step * 1e-9) continue;
          const px = toPx(view, v);
          const above = y0 > h - 22;
          prims.push({ k: 'text', x: px, y: above ? xAxisPy - 6 : xAxisPy + 5, s: settings.piX ? fmtPiTick(v) : fmtTick(v, gx.step), color: theme.text, align: 'center', baseline: above ? 'bottom' : 'top', font: FONT, halo: true });
        }
      }
      const ky0 = Math.ceil(ymin / gy.step - 1e-9), ky1 = Math.floor(ymax / gy.step + 1e-9);
      if (ky1 - ky0 < 200) {
        const right = x0 > w - 44;
        for (let k = ky0; k <= ky1; k++) {
          const v = k * gy.step;
          if (Math.abs(v) < gy.step * 1e-9) continue;
          const py = toPy(view, v);
          prims.push({ k: 'text', x: right ? yAxisPx + 6 : yAxisPx - 6, y: py, s: fmtTick(v, gy.step), color: theme.text, align: right ? 'left' : 'right', baseline: 'middle', font: FONT, halo: true });
        }
      }
      if (x0 > 0 && x0 < w && y0 > 0 && y0 < h) {
        prims.push({ k: 'text', x: x0 - 6, y: y0 + 5, s: '0', color: theme.text, align: 'right', baseline: 'top', font: FONT, halo: true });
      }
    }
  }
  return prims;
}

function fontOf(p) {
  const f = p.font || FONT;
  return f.includes('px') && !f.includes('system-ui') ? `${f} system-ui, -apple-system, "Segoe UI", Roboto, sans-serif` : f;
}

export function drawPrims(ctx, prims, theme, view) {
  const S = view.s || 1;
  const pass = (p) => (p.k === 'raster' || p.k === 'fillpoly' ? 0 : p.k === 'text' ? 3 : p.k === 'dots' ? 2 : p.k === 'lines' ? -1 : 1);
  const sorted = prims.map((p, i) => [p, i]).sort((a, b) => pass(a[0]) - pass(b[0]) || a[1] - b[1]).map((x) => x[0]);
  for (const p of sorted) {
    switch (p.k) {
      case 'lines': {
        ctx.save();
        ctx.setLineDash([]);
        ctx.strokeStyle = p.color; ctx.lineWidth = p.w;
        ctx.beginPath();
        for (let i = 0; i < p.segs.length; i += 4) { ctx.moveTo(p.segs[i], p.segs[i + 1]); ctx.lineTo(p.segs[i + 2], p.segs[i + 3]); }
        ctx.stroke();
        ctx.restore();
        break;
      }
      case 'poly': {
        ctx.save();
        ctx.lineJoin = 'round'; ctx.lineCap = p.dash && p.dash.length ? 'butt' : 'round';
        ctx.strokeStyle = p.color; ctx.lineWidth = p.w;
        ctx.setLineDash(p.dash || []);
        if (p.alpha !== undefined) ctx.globalAlpha = p.alpha;
        ctx.beginPath();
        for (const l of p.lines) {
          ctx.moveTo(l[0], l[1]);
          for (let i = 2; i < l.length; i += 2) ctx.lineTo(l[i], l[i + 1]);
        }
        ctx.stroke();
        ctx.restore();
        break;
      }
      case 'raster': {
        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(p.canvas, p.rx, p.ry, p.rw, p.rh);
        ctx.restore();
        break;
      }
      case 'fillpoly': {
        ctx.save();
        ctx.globalAlpha = p.alpha; ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(p.pts[0], p.pts[1]);
        for (let i = 2; i < p.pts.length; i += 2) ctx.lineTo(p.pts[i], p.pts[i + 1]);
        ctx.closePath(); ctx.fill();
        ctx.restore();
        break;
      }
      case 'dots': {
        ctx.save();
        ctx.fillStyle = p.color; ctx.strokeStyle = theme.ring; ctx.lineWidth = 1.5 * S;
        for (let i = 0; i < p.pts.length; i += 2) {
          ctx.beginPath();
          ctx.arc(p.pts[i], p.pts[i + 1], p.r, 0, Math.PI * 2);
          ctx.fill(); ctx.stroke();
        }
        ctx.restore();
        break;
      }
      case 'text': {
        ctx.save();
        ctx.font = fontOf(p);
        ctx.textAlign = p.align || 'left';
        ctx.textBaseline = p.baseline || 'alphabetic';
        if (p.halo) { ctx.lineWidth = 3.5 * S; ctx.lineJoin = 'round'; ctx.strokeStyle = theme.halo; ctx.strokeText(p.s, p.x, p.y); }
        ctx.fillStyle = p.color;
        ctx.fillText(p.s, p.x, p.y);
        ctx.restore();
        break;
      }
      default: break;
    }
  }
}

// ---------- SVG ----------
const escXml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const r2 = (n) => Math.round(n * 100) / 100;

export function toSVG(prims, view, theme, { background = true } = {}) {
  const { w, h } = view;
  const S = view.s || 2;
  const out = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="system-ui, -apple-system, Segoe UI, Roboto, sans-serif">`);
  out.push('<title>Penguin Graph export</title>');
  out.push(`<defs><clipPath id="vp"><rect x="0" y="0" width="${w}" height="${h}"/></clipPath></defs>`);
  if (background) out.push(`<rect width="${w}" height="${h}" fill="${theme.bg}"/>`);
  out.push('<g clip-path="url(#vp)">');
  const pass = (p) => (p.k === 'raster' || p.k === 'fillpoly' ? 0 : p.k === 'text' ? 3 : p.k === 'dots' ? 2 : p.k === 'lines' ? -1 : 1);
  const sorted = prims.map((p, i) => [p, i]).sort((a, b) => pass(a[0]) - pass(b[0]) || a[1] - b[1]).map((x) => x[0]);
  for (const p of sorted) {
    switch (p.k) {
      case 'lines': {
        let d = '';
        for (let i = 0; i < p.segs.length; i += 4) d += `M${r2(p.segs[i])} ${r2(p.segs[i + 1])}L${r2(p.segs[i + 2])} ${r2(p.segs[i + 3])}`;
        out.push(`<path d="${d}" fill="none" stroke="${p.color}" stroke-width="${p.w}"/>`);
        break;
      }
      case 'poly': {
        let d = '';
        for (const l of p.lines) {
          d += `M${r2(l[0])} ${r2(l[1])}`;
          for (let i = 2; i < l.length; i += 2) d += `L${r2(l[i])} ${r2(l[i + 1])}`;
        }
        const dash = p.dash && p.dash.length ? ` stroke-dasharray="${p.dash.join(' ')}"` : '';
        out.push(`<path d="${d}" fill="none" stroke="${p.color}" stroke-width="${p.w}" stroke-linecap="round" stroke-linejoin="round"${dash}/>`);
        break;
      }
      case 'raster': {
        let url = '';
        try { url = p.canvas.toDataURL('image/png'); } catch (e) { url = ''; }
        if (url) out.push(`<image x="${p.rx}" y="${p.ry}" width="${p.rw}" height="${p.rh}" preserveAspectRatio="none" opacity="${p.alpha}" href="${url}"/>`);
        break;
      }
      case 'fillpoly': {
        const pts = [];
        for (let i = 0; i < p.pts.length; i += 2) pts.push(`${r2(p.pts[i])},${r2(p.pts[i + 1])}`);
        out.push(`<polygon points="${pts.join(' ')}" fill="${p.color}" fill-opacity="${p.alpha}"/>`);
        break;
      }
      case 'dots': {
        for (let i = 0; i < p.pts.length; i += 2) out.push(`<circle cx="${r2(p.pts[i])}" cy="${r2(p.pts[i + 1])}" r="${p.r}" fill="${p.color}" stroke="${theme.ring}" stroke-width="${1.5 * S}"/>`);
        break;
      }
      case 'text': {
        const anchor = p.align === 'center' ? 'middle' : p.align === 'right' ? 'end' : 'start';
        const base = p.baseline === 'middle' ? 'middle' : p.baseline === 'top' ? 'hanging' : p.baseline === 'bottom' ? 'text-after-edge' : 'alphabetic';
        const size = /(\d+)px/.exec(p.font || FONT)[1];
        const weight = /^(\d{3}|bold)/.exec(p.font || '') ? /^(\d{3}|bold)/.exec(p.font)[1] : 'normal';
        const halo = p.halo ? ` stroke="${theme.bg}" stroke-width="${3.5 * S}" stroke-linejoin="round" paint-order="stroke"` : '';
        out.push(`<text x="${r2(p.x)}" y="${r2(p.y)}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" dominant-baseline="${base}" fill="${p.color}"${halo}>${escXml(p.s)}</text>`);
        break;
      }
      default: break;
    }
  }
  out.push('</g></svg>');
  return out.join('\n');
}
