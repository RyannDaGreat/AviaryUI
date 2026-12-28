// Document -> SVG string. Pure (no DOM) so it can be used by canvas, export and Node tests.
import { esc, fmt } from './util.js';
import {
  nodeSubs, nodeLocalSubs, subsToD, segBez, bezTangent, subLength, sliceSub, subsBounds,
} from './geom.js';
import { fontStack } from './fontlist.js';
import { getBounds } from './model.js';

/* ---------- paints ---------- */
function stopsSvg(stops) {
  return stops
    .map((s) => `<stop offset="${fmt(s.o)}" stop-color="${s.c}"${s.a != null && s.a < 1 ? ` stop-opacity="${fmt(s.a)}"` : ''}/>`)
    .join('');
}
// returns {attr, op, defs}
export function paintSvg(paint, id) {
  if (!paint) return { attr: 'none', op: 1, defs: '' };
  if (paint.t === 'solid') return { attr: paint.c, op: paint.a ?? 1, defs: '' };
  if (paint.t === 'linear') {
    return {
      attr: `url(#${id})`, op: 1,
      defs: `<linearGradient id="${id}" gradientUnits="objectBoundingBox" x1="${fmt(paint.x1)}" y1="${fmt(paint.y1)}" x2="${fmt(paint.x2)}" y2="${fmt(paint.y2)}">${stopsSvg(paint.stops)}</linearGradient>`,
    };
  }
  return {
    attr: `url(#${id})`, op: 1,
    defs: `<radialGradient id="${id}" gradientUnits="objectBoundingBox" cx="${fmt(paint.cx)}" cy="${fmt(paint.cy)}" r="${fmt(paint.r)}" fx="${fmt(paint.fx ?? paint.cx)}" fy="${fmt(paint.fy ?? paint.cy)}">${stopsSvg(paint.stops)}</radialGradient>`,
  };
}
export function paintFirstColor(paint) {
  if (!paint) return '#000000';
  if (paint.t === 'solid') return paint.c;
  return paint.stops[0]?.c || '#000000';
}

/* ---------- arrowheads ---------- */
export const ARROWS = ['none', 'arrow', 'open', 'circle', 'square', 'diamond', 'bar'];
function headSubs(kind, tx, ty, ux, uy, L, hw, tk) {
  // tip at (tx,ty); (ux,uy) unit vector pointing toward the tip along the line
  const nx = -uy, ny = ux;
  const T = (a, b) => ({ x: tx + ux * a + nx * b, y: ty + uy * a + ny * b, ix: 0, iy: 0, ox: 0, oy: 0 });
  const poly = (arr) => [{ closed: true, pts: arr.map(([a, b]) => T(a, b)) }];
  switch (kind) {
    case 'arrow': return poly([[0, 0], [-L, -hw], [-L * 0.78, 0], [-L, hw]]);
    case 'open': {
      const phi = Math.atan2(hw, L);
      const ix = -tk / Math.sin(phi);
      const ay = -hw * ((L - Math.abs(ix)) / L);
      return poly([[0, 0], [-L, -hw], [-L, ay], [ix, 0], [-L, -ay], [-L, hw]]);
    }
    case 'circle': {
      const r = L * 0.4, k = r * 0.5523;
      const centre = [-r, 0];
      const mk = (a, b, ia, ib, oa, ob) => {
        const p = T(centre[0] + a, centre[1] + b);
        const iv = [ux * ia + nx * ib, uy * ia + ny * ib], ov = [ux * oa + nx * ob, uy * oa + ny * ob];
        p.ix = iv[0]; p.iy = iv[1]; p.ox = ov[0]; p.oy = ov[1];
        return p;
      };
      return [{ closed: true, pts: [mk(r, 0, 0, -k, 0, k), mk(0, r, k, 0, -k, 0), mk(-r, 0, 0, k, 0, -k), mk(0, -r, -k, 0, k, 0)] }];
    }
    case 'square': { const r = L * 0.36; return poly([[0, -r], [-2 * r, -r], [-2 * r, r], [0, r]]); }
    case 'diamond': { const r = L * 0.5; return poly([[0, 0], [-r, -r * 0.7], [-2 * r, 0], [-r, r * 0.7]]); }
    case 'bar': { const r = hw * 1.1, t = Math.max(tk, 1) * 0.6; return poly([[t, -r], [-t, -r], [-t, r], [t, r]]); }
    default: return [];
  }
}
const TRIM = { arrow: 0.7, open: 0.2, circle: 0.8, square: 0.72, diamond: 1, bar: 0 };
const TRIM_BASE = { arrow: 1, open: 1, circle: 0.8, square: 0.72, diamond: 1, bar: 0 };

// Returns {subs: trimmed geometry for stroking, heads: [subs...]}
export function strokeGeometry(subs, stroke) {
  const out = { subs, heads: [] };
  if (!stroke || ((!stroke.start || stroke.start === 'none') && (!stroke.end || stroke.end === 'none'))) return out;
  const as = stroke.as || 1;
  const L = (stroke.w * 3 + 6) * as, hw = L * 0.42, tk = Math.max(stroke.w * 0.9, 1.5 * as);
  const newSubs = [];
  for (const s of subs) {
    if (s.closed || s.pts.length < 2) { newSubs.push(s); continue; }
    const total = subLength(s);
    let t0 = 0, t1 = total;
    const nseg = s.pts.length - 1;
    if (stroke.end && stroke.end !== 'none') {
      const b = segBez(s, nseg - 1);
      const [dx, dy] = bezTangent(b, 1);
      const d = Math.hypot(dx, dy) || 1;
      out.heads.push(...headSubs(stroke.end, b[6], b[7], dx / d, dy / d, L, hw, tk));
      t1 = total - L * (TRIM[stroke.end] ?? 0.7) * (stroke.end === 'circle' || stroke.end === 'square' || stroke.end === 'diamond' ? TRIM_BASE[stroke.end] : 1);
      if (stroke.end === 'circle') t1 = total - L * 0.8;
    }
    if (stroke.start && stroke.start !== 'none') {
      const b = segBez(s, 0);
      const [dx, dy] = bezTangent(b, 0);
      const d = Math.hypot(dx, dy) || 1;
      out.heads.push(...headSubs(stroke.start, b[0], b[1], -dx / d, -dy / d, L, hw, tk));
      t0 = L * (TRIM[stroke.start] ?? 0.7) * (stroke.start === 'circle' ? 1.14 : 1);
      if (stroke.start === 'circle') t0 = L * 0.8;
    }
    if (t1 - t0 < 0.5 || total < L * 0.9) newSubs.push(s);
    else newSubs.push(sliceSub(s, t0, t1));
  }
  out.subs = newSubs;
  return out;
}

/* ---------- node rendering ---------- */
function rotAttr(n) {
  if (!n.rot) return '';
  const cx = n.x + n.w / 2, cy = n.y + n.h / 2;
  return ` transform="rotate(${fmt(n.rot)} ${fmt(cx)} ${fmt(cy)})"`;
}
function commonAttrs(n, opts) {
  let a = '';
  if (n.opacity != null && n.opacity < 1) a += ` opacity="${fmt(n.opacity)}"`;
  let style = '';
  if (n.blend && n.blend !== 'normal') style += `mix-blend-mode:${n.blend};`;
  if (!opts.exp && (n.locked || opts.locked)) style += 'pointer-events:none;';
  if (style) a += ` style="${style}"`;
  return a;
}
function filterDefs(n) {
  const parts = [];
  const sh = n.shadow, bl = n.blur;
  if (!sh && !(bl > 0)) return { defs: '', attr: '' };
  const id = `f${n.id}`;
  let inner = '';
  if (sh && bl > 0) {
    inner = `<feGaussianBlur in="SourceGraphic" stdDeviation="${fmt(bl)}" result="bl"/><feGaussianBlur in="bl" stdDeviation="${fmt((sh.b || 0) / 2)}" result="sb"/><feOffset in="sb" dx="${fmt(sh.dx || 0)}" dy="${fmt(sh.dy || 0)}" result="so"/><feFlood flood-color="${sh.c || '#000'}" flood-opacity="${fmt(sh.a ?? 0.4)}"/><feComposite in2="so" operator="in" result="sc"/><feMerge><feMergeNode in="sc"/><feMergeNode in="bl"/></feMerge>`;
  } else if (sh) {
    inner = `<feGaussianBlur in="SourceAlpha" stdDeviation="${fmt((sh.b || 0) / 2)}" result="sb"/><feOffset in="sb" dx="${fmt(sh.dx || 0)}" dy="${fmt(sh.dy || 0)}" result="so"/><feFlood flood-color="${sh.c || '#000'}" flood-opacity="${fmt(sh.a ?? 0.4)}"/><feComposite in2="so" operator="in" result="sc"/><feMerge><feMergeNode in="sc"/><feMergeNode in="SourceGraphic"/></feMerge>`;
  } else {
    inner = `<feGaussianBlur stdDeviation="${fmt(bl)}"/>`;
  }
  parts.push(`<filter id="${id}" x="-60%" y="-60%" width="220%" height="220%" color-interpolation-filters="sRGB">${inner}</filter>`);
  return { defs: parts.join(''), attr: ` filter="url(#${id})"` };
}
function strokeAttrs(n, defsOut) {
  const s = n.stroke;
  if (!s || !s.paint || !(s.w > 0)) return ' stroke="none"';
  const p = paintSvg(s.paint, `s${n.id}`);
  defsOut.push(p.defs);
  let a = ` stroke="${p.attr}" stroke-width="${fmt(s.w)}"`;
  if (p.op < 1) a += ` stroke-opacity="${fmt(p.op)}"`;
  if (s.cap && s.cap !== 'butt') a += ` stroke-linecap="${s.cap}"`;
  if (s.join && s.join !== 'miter') a += ` stroke-linejoin="${s.join}"`;
  if (s.join === 'miter' && s.miter && s.miter !== 4) a += ` stroke-miterlimit="${fmt(s.miter)}"`;
  if (s.dash && s.dash.length && s.dash.some((d) => d > 0)) {
    a += ` stroke-dasharray="${s.dash.map(fmt).join(' ')}"`;
    if (s.dashOffset) a += ` stroke-dashoffset="${fmt(s.dashOffset)}"`;
  }
  return a;
}
function fillAttrs(n, defsOut) {
  const p = paintSvg(n.fill, `p${n.id}`);
  defsOut.push(p.defs);
  let a = ` fill="${p.attr}"`;
  if (p.op < 1) a += ` fill-opacity="${fmt(p.op)}"`;
  if (n.rule === 'evenodd') a += ' fill-rule="evenodd"';
  return a;
}

function textSvg(n, opts) {
  const defs = [];
  const fa = fillAttrs(n, defs);
  const sa = strokeAttrs(n, defs);
  const fx = filterDefs(n);
  const lines = String(n.text).split('\n');
  const anchor = n.align === 'center' ? 'middle' : n.align === 'right' ? 'end' : 'start';
  let attrs = ` font-family="${esc(fontStack(n.font))}" font-size="${fmt(n.size)}"`;
  if (n.weight && n.weight !== 400) attrs += ` font-weight="${n.weight}"`;
  if (n.italic) attrs += ' font-style="italic"';
  if (anchor !== 'start') attrs += ` text-anchor="${anchor}"`;
  if (n.ls) attrs += ` letter-spacing="${fmt(n.ls)}"`;
  attrs += ' xml:space="preserve"';
  let body, pre = '';
  if (n.tpath && n.tpath.length) {
    const pid = `tp${n.id}`;
    pre = `<path id="${pid}" d="${subsToD(n.tpath)}" fill="none" stroke="none"/>`;
    const off = Math.round((n.offset || 0) * 10000) / 100;
    body = `<text${attrs}${fa}${sa}><textPath href="#${pid}" xlink:href="#${pid}" startOffset="${off}%">${esc(lines.join(' '))}</textPath></text>`;
  } else {
    const tspans = lines
      .map((l, i) => `<tspan x="${fmt(n.x)}" dy="${i === 0 ? 0 : fmt(n.size * n.lh)}">${esc(l) || ' '}</tspan>`)
      .join('');
    const rot = n.rot ? ` transform="rotate(${fmt(n.rot)} ${fmt(n.x)} ${fmt(n.y)})"` : '';
    body = `<text x="${fmt(n.x)}" y="${fmt(n.y)}"${attrs}${fa}${sa}${rot}>${tspans}</text>`;
  }
  const d = defs.join('') + fx.defs + (pre ? '' : '');
  const wrapper = `${fx.attr}${commonAttrs(n, opts)}`;
  const idAttr = opts.exp ? ` id="${n.id}"` : '';
  return `${d ? `<defs>${d}</defs>` : ''}<g${idAttr}${wrapper}>${pre ? `<defs>${pre}</defs>` : ''}${body}</g>`;
}

export function renderNode(n, opts = {}) {
  if (n.visible === false) return '';
  if (opts.hideId && opts.hideId === n.id) return '';
  if (n.type === 'group') {
    const fx = filterDefs(n);
    const idAttr = opts.exp ? ` id="${n.id}"` : '';
    const attrs = `${fx.attr}${commonAttrs(n, opts)}`;
    const o2 = n.locked ? { ...opts, locked: true } : opts;
    if (n.clip && n.children.length > 1) {
      const clipper = n.children[n.children.length - 1];
      const rest = n.children.slice(0, -1);
      const cs = nodeSubs(clipper);
      const cid = `c${n.id}`;
      const cp = cs ? `<clipPath id="${cid}"><path d="${subsToD(cs)}"/></clipPath>` : '';
      return `<defs>${fx.defs}${cp}</defs><g${idAttr}${attrs}><g clip-path="url(#${cid})">${rest.map((c) => renderNode(c, o2)).join('')}</g></g>`;
    }
    return `${fx.defs ? `<defs>${fx.defs}</defs>` : ''}<g${idAttr}${attrs}>${n.children.map((c) => renderNode(c, o2)).join('')}</g>`;
  }
  if (n.type === 'text') return textSvg(n, opts);
  const defs = [];
  const fa = fillAttrs(n, defs);
  const sa = strokeAttrs(n, defs);
  const fx = filterDefs(n);
  const idAttr = opts.exp ? ` id="${n.id}"` : '';
  const common = `${idAttr}${fx.attr}${commonAttrs(n, opts)}`;
  const hasArrows = n.stroke && ((n.stroke.start && n.stroke.start !== 'none') || (n.stroke.end && n.stroke.end !== 'none'));
  let shape;
  if (n.type === 'rect' && !hasArrows) {
    const rr = Math.min(n.r || 0, Math.abs(n.w) / 2, Math.abs(n.h) / 2);
    shape = `<rect x="${fmt(n.x)}" y="${fmt(n.y)}" width="${fmt(n.w)}" height="${fmt(n.h)}"${rr > 0 ? ` rx="${fmt(rr)}"` : ''}${fa}${sa}${rotAttr(n)}${common}/>`;
  } else if (n.type === 'ellipse') {
    shape = `<ellipse cx="${fmt(n.x + n.w / 2)}" cy="${fmt(n.y + n.h / 2)}" rx="${fmt(n.w / 2)}" ry="${fmt(n.h / 2)}"${fa}${sa}${rotAttr(n)}${common}/>`;
  } else {
    const local = nodeLocalSubs(n);
    let geo = local;
    let heads = [];
    if (hasArrows && n.type === 'path') {
      const g = strokeGeometry(local, n.stroke);
      geo = g.subs; heads = g.heads;
    }
    const rot = n.type === 'path' ? '' : rotAttr(n);
    shape = `<path d="${subsToD(geo)}"${fa}${sa}${rot}${common}/>`;
    if (heads.length) {
      const col = paintFirstColor(n.stroke.paint);
      shape = `<g${fx.attr}${commonAttrs(n, opts)}>${shape.replace(common, idAttr)}<path d="${subsToD(heads)}" fill="${col}" stroke="none"/></g>`;
    }
  }
  const d = defs.join('') + fx.defs;
  return `${d ? `<defs>${d}</defs>` : ''}${shape}`;
}

export function renderLayer(layer, opts = {}) {
  if (layer.visible === false) return '';
  const o = layer.locked ? { ...opts, locked: true } : opts;
  return layer.children.map((c) => renderNode(c, o)).join('');
}

/* ---------- export ---------- */
export function collectFonts(doc) {
  const set = new Map();
  const visit = (n) => {
    if (n.type === 'text') set.set(`${n.font}|${n.weight || 400}|${n.italic ? 1 : 0}`, { family: n.font, weight: n.weight || 400, italic: !!n.italic });
    if (n.type === 'group') n.children.forEach(visit);
  };
  for (const l of doc.layers) l.children.forEach(visit);
  return [...set.values()];
}

// Keep only the objects that can touch the artboard (with a margin for strokes and effects)
export function visibleOn(n, ab) {
  if (n.visible === false) return null;
  const b = getBounds(n);
  const m = 40 + (n.stroke ? (n.stroke.w || 0) * 2 : 0) + (n.blur || 0) * 3 + (n.shadow ? Math.abs(n.shadow.dx || 0) + Math.abs(n.shadow.dy || 0) + (n.shadow.b || 0) * 2 : 0);
  if (b.x > ab.x + ab.w + m || b.x + b.w < ab.x - m || b.y > ab.y + ab.h + m || b.y + b.h < ab.y - m) return null;
  if (n.type === 'group' && !n.clip) {
    const kids = n.children.map((c) => visibleOn(c, ab)).filter(Boolean);
    if (kids.length === n.children.length) return n;
    return { ...n, children: kids };
  }
  return n;
}
export function cullDoc(doc, ab) {
  return { ...doc, layers: doc.layers.map((l) => ({ ...l, children: l.children.map((c) => visibleOn(c, ab)).filter(Boolean) })) };
}

export function svgForArtboard(doc, ab, opts = {}) {
  const { fontCss = '', background = true, title } = opts;
  const culled = cullDoc(doc, ab);
  const body = culled.layers.map((l) => renderLayer(l, { exp: true })).join('\n');
  const bg = background && ab.bg ? `<rect x="${fmt(ab.x)}" y="${fmt(ab.y)}" width="${fmt(ab.w)}" height="${fmt(ab.h)}" fill="${ab.bg}"/>` : '';
  const style = fontCss ? `<style>${fontCss}</style>` : '';
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${fmt(ab.w)}" height="${fmt(ab.h)}" viewBox="${fmt(ab.x)} ${fmt(ab.y)} ${fmt(ab.w)} ${fmt(ab.h)}">\n<title>${esc(title || ab.name)}</title>${style}\n${bg}\n${body}\n</svg>\n`;
}
export function boundsOfSubs(subs) { return subsBounds(subs); }
