// SVG -> model importer.
//
//   importSvg(text, opts?) -> { nodes, width, height, name?, skipped:[names], skippedCount }
//   svgSizeOf(text, opts?) -> { width, height }
//
// Browser-only dependency is DOMParser (globalThis.DOMParser, or opts.DOMParser for tests).
// The model has no per-node transform, so every element's accumulated transform is baked into its geometry.
// Result coordinates are SVG user space translated so the viewBox origin is (0,0).
import { mkNode, solid, linear, radial, mkStroke, applyMatrix, getBoundsOf, textBounds } from './model.js';
import {
  subsFromD, transformSubs, subsBounds, rectSubs, ellipseSubs, subLength, mMul, mApply, mTranslate, mRotate, M_ID,
} from './geom.js';
import { parseColor } from './util.js';

/* ------------------------------------------------------------------ constants */
const COLORS_SRC =
  'aliceblue:f0f8ff,antiquewhite:faebd7,aqua:00ffff,aquamarine:7fffd4,azure:f0ffff,beige:f5f5dc,bisque:ffe4c4,bla'
  + 'ck:000000,blanchedalmond:ffebcd,blue:0000ff,blueviolet:8a2be2,brown:a52a2a,burlywood:deb887,cadetblue:5f9ea0,c'
  + 'hartreuse:7fff00,chocolate:d2691e,coral:ff7f50,cornflowerblue:6495ed,cornsilk:fff8dc,crimson:dc143c,cyan:00fff'
  + 'f,darkblue:00008b,darkcyan:008b8b,darkgoldenrod:b8860b,darkgray:a9a9a9,darkgreen:006400,darkgrey:a9a9a9,darkkh'
  + 'aki:bdb76b,darkmagenta:8b008b,darkolivegreen:556b2f,darkorange:ff8c00,darkorchid:9932cc,darkred:8b0000,darksal'
  + 'mon:e9967a,darkseagreen:8fbc8f,darkslateblue:483d8b,darkslategray:2f4f4f,darkslategrey:2f4f4f,darkturquoise:00'
  + 'ced1,darkviolet:9400d3,deeppink:ff1493,deepskyblue:00bfff,dimgray:696969,dimgrey:696969,dodgerblue:1e90ff,fire'
  + 'brick:b22222,floralwhite:fffaf0,forestgreen:228b22,fuchsia:ff00ff,gainsboro:dcdcdc,ghostwhite:f8f8ff,gold:ffd7'
  + '00,goldenrod:daa520,gray:808080,green:008000,greenyellow:adff2f,grey:808080,honeydew:f0fff0,hotpink:ff69b4,ind'
  + 'ianred:cd5c5c,indigo:4b0082,ivory:fffff0,khaki:f0e68c,lavender:e6e6fa,lavenderblush:fff0f5,lawngreen:7cfc00,le'
  + 'monchiffon:fffacd,lightblue:add8e6,lightcoral:f08080,lightcyan:e0ffff,lightgoldenrodyellow:fafad2,lightgray:d3'
  + 'd3d3,lightgreen:90ee90,lightgrey:d3d3d3,lightpink:ffb6c1,lightsalmon:ffa07a,lightseagreen:20b2aa,lightskyblue:'
  + '87cefa,lightslategray:778899,lightslategrey:778899,lightsteelblue:b0c4de,lightyellow:ffffe0,lime:00ff00,limegr'
  + 'een:32cd32,linen:faf0e6,magenta:ff00ff,maroon:800000,mediumaquamarine:66cdaa,mediumblue:0000cd,mediumorchid:ba'
  + '55d3,mediumpurple:9370db,mediumseagreen:3cb371,mediumslateblue:7b68ee,mediumspringgreen:00fa9a,mediumturquoise'
  + ':48d1cc,mediumvioletred:c71585,midnightblue:191970,mintcream:f5fffa,mistyrose:ffe4e1,moccasin:ffe4b5,navajowhi'
  + 'te:ffdead,navy:000080,oldlace:fdf5e6,olive:808000,olivedrab:6b8e23,orange:ffa500,orangered:ff4500,orchid:da70d'
  + '6,palegoldenrod:eee8aa,palegreen:98fb98,paleturquoise:afeeee,palevioletred:db7093,papayawhip:ffefd5,peachpuff:'
  + 'ffdab9,peru:cd853f,pink:ffc0cb,plum:dda0dd,powderblue:b0e0e6,purple:800080,rebeccapurple:663399,red:ff0000,ros'
  + 'ybrown:bc8f8f,royalblue:4169e1,saddlebrown:8b4513,salmon:fa8072,sandybrown:f4a460,seagreen:2e8b57,seashell:fff'
  + '5ee,sienna:a0522d,silver:c0c0c0,skyblue:87ceeb,slateblue:6a5acd,slategray:708090,slategrey:708090,snow:fffafa,'
  + 'springgreen:00ff7f,steelblue:4682b4,tan:d2b48c,teal:008080,thistle:d8bfd8,tomato:ff6347,turquoise:40e0d0,viole'
  + 't:ee82ee,wheat:f5deb3,white:ffffff,whitesmoke:f5f5f5,yellow:ffff00,yellowgreen:9acd32';
let COLOR_TABLE = null;

const INH = [
  'fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-linecap', 'stroke-linejoin',
  'stroke-miterlimit', 'stroke-dasharray', 'stroke-dashoffset', 'color', 'font-family', 'font-weight', 'font-style',
  'text-anchor', 'visibility', 'clip-rule', 'white-space',
];
const NONINH = [
  'opacity', 'display', 'clip-path', 'mask', 'filter', 'mix-blend-mode', 'stop-color', 'stop-opacity', 'flood-color',
  'flood-opacity', 'marker-start', 'marker-mid', 'marker-end',
];
const PROP_ATTRS = new Set([...INH, ...NONINH, 'font-size', 'letter-spacing']);
const DEFAULTS = {
  fill: '#000000', 'fill-opacity': '1', 'fill-rule': 'nonzero', stroke: 'none', 'stroke-width': '1', 'stroke-opacity': '1',
  'stroke-linecap': 'butt', 'stroke-linejoin': 'miter', 'stroke-miterlimit': '4', 'stroke-dasharray': 'none',
  'stroke-dashoffset': '0', color: '#000000', 'font-family': 'sans-serif', 'font-weight': '400', 'font-style': 'normal',
  'text-anchor': 'start', visibility: 'visible', 'clip-rule': 'nonzero', 'white-space': 'normal',
  'font-size': 16, 'letter-spacing': 0,
};
// elements that are never rendered directly (or are pure metadata) - ignored silently
const QUIET = new Set([
  'defs', 'symbol', 'clippath', 'lineargradient', 'radialgradient', 'stop', 'style', 'title', 'desc', 'metadata', 'script',
  'filter', 'marker', 'mask', 'pattern', 'view', 'namedview', 'font', 'font-face', 'cursor', 'fedropshadow',
  'rdf', 'work', 'license', 'format', 'type', 'agent', 'title', 'sodipodi', 'inkscape', 'perspective', 'color-profile',
]);
const SHAPES = new Set(['path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon']);
const NICE = { circle: 'Circle', line: 'Line', polyline: 'Polyline', polygon: 'Polygon', use: 'Use', path: null, rect: null, ellipse: null };
const NAMED_FONT_SIZES = { 'xx-small': 9, 'x-small': 10, small: 13, medium: 16, large: 18, 'x-large': 24, 'xx-large': 32 };

/* ------------------------------------------------------------------ small helpers */
const NUM_RE = /[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g;
const nums = (s) => (String(s == null ? '' : s).match(NUM_RE) || []).map(parseFloat);
const rnd = (v, p = 4) => { const k = 10 ** p; return Math.round(v * k) / k; };
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const UNIT = { px: 1, pt: 96 / 72, pc: 16, mm: 96 / 25.4, cm: 96 / 2.54, in: 96, q: 96 / 101.6 };

// length -> px number (NaN when invalid). ref = value for 100%, fs = font size for em/ex
function parseLen(v, ref = 0, fs = 16) {
  if (v == null) return NaN;
  const m = String(v).trim().match(/^([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)\s*([a-z%]*)$/i);
  if (!m) return NaN;
  const n = parseFloat(m[1]);
  const u = m[2].toLowerCase();
  if (!u) return n;
  if (u === '%') return (n / 100) * ref;
  if (u === 'em' || u === 'rem') return n * fs;
  if (u === 'ex') return n * fs * 0.5;
  if (UNIT[u]) return n * UNIT[u];
  return NaN;
}
function parseOpacity(v, dflt = 1) {
  if (v == null) return dflt;
  const s = String(v).trim();
  const n = parseFloat(s);
  if (isNaN(n)) return dflt;
  return clamp01(s.endsWith('%') ? n / 100 : n);
}
const det = (m) => m[0] * m[3] - m[1] * m[2];
const scaleOf = (m) => Math.sqrt(Math.abs(det(m))) || 1;

function parseTransform(s) {
  let m = M_ID;
  if (!s) return m;
  const re = /(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)/g;
  let r;
  while ((r = re.exec(s))) {
    const a = nums(r[2]);
    let t = null;
    switch (r[1]) {
      case 'matrix': if (a.length >= 6) t = a.slice(0, 6); break;
      case 'translate': t = mTranslate(a[0] || 0, a[1] || 0); break;
      case 'scale': t = [a[0] ?? 1, 0, 0, a[1] ?? a[0] ?? 1, 0, 0]; break;
      case 'rotate': t = mRotate(a[0] || 0, a[1] || 0, a[2] || 0); break;
      case 'skewX': t = [1, 0, Math.tan(((a[0] || 0) * Math.PI) / 180), 1, 0, 0]; break;
      case 'skewY': t = [1, Math.tan(((a[0] || 0) * Math.PI) / 180), 0, 1, 0, 0]; break;
      default: break;
    }
    if (t && t.every(Number.isFinite)) m = mMul(m, t);
  }
  return m;
}

function cssColor(s) {
  s = String(s).trim().toLowerCase();
  if (!COLOR_TABLE) {
    COLOR_TABLE = {};
    for (const kv of COLORS_SRC.split(',')) { const [k, v] = kv.split(':'); COLOR_TABLE[k] = '#' + v; }
  }
  if (COLOR_TABLE[s]) return { c: COLOR_TABLE[s], a: 1 };
  const m = s.match(/^hsla?\(([^)]+)\)/);
  if (m) {
    const p = m[1].split(/[\s,\/]+/).filter(Boolean);
    const h = ((parseFloat(p[0]) % 360) + 360) % 360, sat = parseFloat(p[1]) / 100, l = parseFloat(p[2]) / 100;
    let a = p[3] != null ? parseFloat(p[3]) : 1;
    if (p[3] && p[3].endsWith('%')) a /= 100;
    const k = (n) => (n + h / 30) % 12;
    const f = (n) => l - sat * Math.min(l, 1 - l) * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
    const hx = (v) => Math.round(v * 255).toString(16).padStart(2, '0');
    if ([h, sat, l].some(isNaN)) return { c: '#000000', a: 1 };
    return { c: '#' + hx(f(0)) + hx(f(8)) + hx(f(4)), a: isNaN(a) ? 1 : a };
  }
  if (/^(#|rgb|none|transparent)/.test(s)) return parseColor(s);
  return parseColor(s);
}

// split "a:b; c:d" respecting () and quotes
function parseDecls(str) {
  const out = [];
  let depth = 0, q = '', cur = '';
  const flush = () => {
    const i = cur.indexOf(':');
    if (i > 0) {
      const prop = cur.slice(0, i).trim().toLowerCase();
      const val = cur.slice(i + 1).replace(/\s*!important\s*$/i, '').trim();
      if (prop && val) out.push([prop, val]);
    }
    cur = '';
  };
  for (const ch of String(str || '')) {
    if (q) { if (ch === q) q = ''; cur += ch; continue; }
    if (ch === '"' || ch === "'") { q = ch; cur += ch; continue; }
    if (ch === '(') depth++;
    if (ch === ')') depth = Math.max(0, depth - 1);
    if (ch === ';' && !depth) { flush(); continue; }
    cur += ch;
  }
  flush();
  return out;
}
function expandDecl(prop, val, target) {
  if (prop === 'font') {
    const m = val.match(/(?:^|\s)(\d*\.?\d+(?:px|pt|pc|em|rem|%|ex|cm|mm|in)|xx-small|x-small|small|medium|large|x-large|xx-large)(?:\/\S+)?\s+(.+)$/i);
    if (m) {
      const pre = val.slice(0, m.index).toLowerCase();
      target['font-size'] = m[1];
      target['font-family'] = m[2];
      target['font-style'] = /\b(italic|oblique)\b/.test(pre) ? 'italic' : 'normal';
      const w = pre.match(/\b(bold|bolder|lighter|[1-9]00)\b/);
      target['font-weight'] = w ? w[1] : 'normal';
    }
    return;
  }
  if (prop === 'marker') { target['marker-start'] = target['marker-mid'] = target['marker-end'] = val; return; }
  target[prop] = val;
}

function parseSimpleSelector(sel) {
  const m = sel.trim().match(/^(\*|[a-zA-Z][\w-]*)?((?:[.#][\w-]+)*)$/);
  if (!m || (!m[1] && !m[2])) return null;
  const s = { tag: m[1] && m[1] !== '*' ? m[1] : null, id: null, classes: [], spec: m[1] && m[1] !== '*' ? 1 : 0 };
  for (const part of m[2].match(/[.#][\w-]+/g) || []) {
    if (part[0] === '#') { s.id = part.slice(1); s.spec += 100; } else { s.classes.push(part.slice(1)); s.spec += 10; }
  }
  return s;
}
function parseSheet(css, rules) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let i = 0;
  const skipBlock = (j) => {
    let d = 0;
    for (; j < css.length; j++) {
      if (css[j] === '{') d++;
      else if (css[j] === '}') { d--; if (d <= 0) return j + 1; }
    }
    return css.length;
  };
  while (i < css.length) {
    while (i < css.length && /\s/.test(css[i])) i++;
    if (i >= css.length) break;
    const brace = css.indexOf('{', i);
    if (css[i] === '@') {
      const semi = css.indexOf(';', i);
      if (semi >= 0 && (brace < 0 || semi < brace)) { i = semi + 1; continue; }
      if (brace < 0) break;
      i = skipBlock(brace);
      continue;
    }
    if (brace < 0) break;
    const end = skipBlock(brace);
    const selText = css.slice(i, brace);
    const body = css.slice(brace + 1, Math.max(brace + 1, end - 1));
    const decls = {};
    for (const [p, v] of parseDecls(body)) expandDecl(p, v, decls);
    for (const sel of selText.split(',')) {
      const s = parseSimpleSelector(sel);
      if (s) rules.push({ ...s, decls, order: rules.length });
    }
    i = end;
  }
}

const hrefOf = (el) => {
  for (const a of Array.from(el.attributes || [])) {
    if (a.name === 'href' || a.name.endsWith(':href')) {
      const v = a.value.trim();
      return v.startsWith('#') ? v.slice(1) : null;
    }
  }
  return null;
};
const childEls = (el) => Array.from(el.childNodes || []).filter((n) => n.nodeType === 1);
const lname = (el) => (el.localName || el.nodeName || '').toLowerCase();

/* ------------------------------------------------------------------ font mapping */
function mapSingleFamily(f) {
  f = f.trim().replace(/^['"]|['"]$/g, '').toLowerCase();
  const exact = { inter: 'Inter', 'playfair display': 'Playfair Display', 'bebas neue': 'Bebas Neue', pacifico: 'Pacifico', 'space mono': 'Space Mono', caveat: 'Caveat' };
  if (exact[f]) return exact[f];
  if (/sans/.test(f)) return 'Inter';
  if (/mono|courier|consolas|menlo|monaco|typewriter/.test(f)) return 'Space Mono';
  if (/serif|times|georgia|garamond|palatino|cambria|bookman|didot|baskerville|playfair/.test(f)) return 'Playfair Display';
  if (/cursive|script|comic|brush|hand|marker|chalk|pacifico/.test(f)) return 'Pacifico';
  if (/impact|condensed|bebas|oswald|anton|narrow/.test(f)) return 'Bebas Neue';
  return null;
}
export function mapFontFamily(list) {
  const fams = String(list || '').split(',');
  for (const f of fams) { const r = mapSingleFamily(f); if (r) return r; }
  return 'Inter';
}

/* ------------------------------------------------------------------ geometry helpers */
function classify(M) {
  const [a, b, c, d] = M;
  const la = Math.hypot(a, b), lb = Math.hypot(c, d);
  const eps = 1e-6 * Math.max(la, lb, 1e-9);
  return {
    la, lb,
    axis: Math.abs(b) < eps && Math.abs(c) < eps,
    ortho: Math.abs(a * c + b * d) < 1e-5 * la * lb,
    det: a * d - b * c,
    rot: (Math.atan2(b, a) * 180) / Math.PI,
    uniform: Math.abs(la - lb) < 1e-4 * Math.max(la, lb),
  };
}
const bboxOf = (subs) => subsBounds(subs);

/* ------------------------------------------------------------------ importer */
function parseXml(text, opts) {
  const Parser = opts.DOMParser || globalThis.DOMParser;
  if (!Parser) throw new Error('Not a valid SVG file: no DOMParser available');
  if (typeof text !== 'string') text = String(text ?? '');
  text = text.replace(/^\uFEFF/, '');
  const attempt = (t) => {
    let d;
    try { d = new Parser().parseFromString(t, 'image/svg+xml'); } catch (e) { return { err: String(e && e.message || e).split('\n')[0] }; }
    const pe = d.getElementsByTagName('parsererror')[0];
    if (pe) return { err: (pe.textContent || 'parse error').trim().split('\n')[0].slice(0, 160) };
    return { doc: d };
  };
  let r = attempt(text);
  if (r.err) {
    // retry once with undefined HTML entities (&nbsp; ...) replaced
    const fixed = text.replace(/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);)[a-z][a-z0-9]*;/gi, ' ');
    if (fixed !== text) { const r2 = attempt(fixed); if (r2.doc) r = r2; }
  }
  if (r.err) throw new Error('Not a valid SVG file: ' + r.err);
  const root = r.doc.documentElement;
  if (!root || lname(root) !== 'svg') throw new Error(`Not a valid SVG file: root element is <${root ? lname(root) : 'none'}>, expected <svg>`);
  return root;
}

function rootSize(root) {
  const vb = nums(root.getAttribute('viewBox'));
  let minX = 0, minY = 0, width = NaN, height = NaN;
  if (vb.length === 4 && vb[2] > 0 && vb[3] > 0) { [minX, minY, width, height] = vb; }
  else {
    width = parseLen(root.getAttribute('width'), 0);
    height = parseLen(root.getAttribute('height'), 0);
    // percentages resolve to 0 here -> treat as unknown
    if (!(width > 0)) width = 800;
    if (!(height > 0)) height = 600;
  }
  return { minX, minY, width, height };
}

export function svgSizeOf(text, opts = {}) {
  const root = parseXml(text, opts);
  const { width, height } = rootSize(root);
  return { width, height };
}

export function importSvg(text, opts = {}) {
  const root = parseXml(text, opts);
  const size = rootSize(root);
  const S = {
    ids: new Map(), rules: [], skipped: new Set(), skippedCount: 0,
    vw: size.width, vh: size.height, named: new WeakSet(),
  };
  S.diag = Math.sqrt((S.vw * S.vw + S.vh * S.vh) / 2);
  const skip = (n) => { S.skipped.add(n); S.skippedCount++; };

  // collect ids + stylesheets
  (function collect(el) {
    const id = el.getAttribute && el.getAttribute('id');
    if (id && !S.ids.has(id)) S.ids.set(id, el);
    if (lname(el) === 'style') {
      const t = (el.getAttribute('type') || 'text/css');
      if (/css/i.test(t)) { try { parseSheet(el.textContent || '', S.rules); } catch (e) { /* ignore */ } }
    }
    for (const c of childEls(el)) collect(c);
  })(root);
  S.rules.sort((a, b) => a.spec - b.spec || a.order - b.order);

  /* ---------- style resolution ---------- */
  function declared(el) {
    const d = {};
    for (const a of Array.from(el.attributes || [])) {
      if (PROP_ATTRS.has(a.name)) d[a.name] = a.value.trim();
    }
    if (S.rules.length) {
      const tag = lname(el), id = el.getAttribute('id');
      const cls = (el.getAttribute('class') || '').split(/\s+/).filter(Boolean);
      for (const r of S.rules) {
        if (r.tag && r.tag.toLowerCase() !== tag) continue;
        if (r.id && r.id !== id) continue;
        if (r.classes.length && !r.classes.every((c) => cls.includes(c))) continue;
        for (const k in r.decls) expandDecl(k, r.decls[k], d);
      }
    }
    const st = el.getAttribute('style');
    if (st) for (const [p, v] of parseDecls(st)) expandDecl(p, v, d);
    return d;
  }
  function computeProps(el, inh) {
    const d = declared(el);
    const out = {};
    for (const k of INH) out[k] = d[k] === undefined || d[k] === 'inherit' ? inh[k] : d[k];
    // font-size / letter-spacing become px numbers
    let fs = inh['font-size'];
    const dfs = d['font-size'];
    if (dfs !== undefined && dfs !== 'inherit') {
      const kw = dfs.toLowerCase();
      if (NAMED_FONT_SIZES[kw]) fs = NAMED_FONT_SIZES[kw];
      else if (kw === 'larger') fs = inh['font-size'] * 1.2;
      else if (kw === 'smaller') fs = inh['font-size'] / 1.2;
      else { const v = parseLen(dfs, inh['font-size'], inh['font-size']); if (v > 0) fs = v; }
    }
    out['font-size'] = fs;
    let ls = inh['letter-spacing'];
    if (d['letter-spacing'] !== undefined && d['letter-spacing'] !== 'inherit') {
      ls = d['letter-spacing'] === 'normal' ? 0 : parseLen(d['letter-spacing'], 0, fs);
      if (isNaN(ls)) ls = inh['letter-spacing'];
    }
    out['letter-spacing'] = ls;
    for (const k of NONINH) out[k] = d[k];
    out.__tf = d.transform;
    return out;
  }
  const lenX = (v, fs = 16) => parseLen(v, S.vw, fs);
  const lenY = (v, fs = 16) => parseLen(v, S.vh, fs);
  const lenD = (v, fs = 16) => parseLen(v, S.diag, fs);
  const lengthOf = (el, name, axis, dflt = 0, fs = 16) => {
    const v = el.getAttribute(name);
    if (v == null) return dflt;
    const n = axis === 'x' ? lenX(v, fs) : axis === 'y' ? lenY(v, fs) : lenD(v, fs);
    return isNaN(n) ? dflt : n;
  };
  function transformOf(el, props) {
    const a = el.getAttribute('transform');
    if (a) return parseTransform(a);
    const d = props && props.__tf;
    return d ? parseTransform(d) : M_ID;
  }

  /* ---------- gradients & paints ---------- */
  function resolveGradient(el) {
    const chain = [];
    const seen = new Set();
    let cur = el;
    while (cur && !seen.has(cur) && /^(linear|radial)gradient$/.test(lname(cur))) {
      seen.add(cur); chain.push(cur);
      const id = hrefOf(cur);
      cur = id ? S.ids.get(id) : null;
    }
    const kind = lname(el);
    const attr = (n, geom) => {
      for (const c of chain) {
        if (geom && lname(c) !== kind) continue;
        if (c.hasAttribute(n)) return c.getAttribute(n);
      }
      return null;
    };
    let stopsEl = null;
    for (const c of chain) { const st = childEls(c).filter((x) => lname(x) === 'stop'); if (st.length) { stopsEl = st; break; } }
    const stops = [];
    let prev = 0;
    for (const s of stopsEl || []) {
      const d = declared(s);
      const os = (s.getAttribute('offset') || '0').trim();
      let o = parseFloat(os);
      if (isNaN(o)) o = 0;
      if (os.endsWith('%')) o /= 100;
      o = Math.max(prev, clamp01(o));
      prev = o;
      let cs = d['stop-color'] ?? 'black';
      if (/^currentcolor$/i.test(cs)) cs = d.color ?? '#000000';
      const col = cssColor(cs) || { c: '#000000', a: 0 };
      stops.push({ o, c: col.c, a: col.a * parseOpacity(d['stop-opacity'], 1) });
    }
    const sm = attr('spreadMethod');
    if (sm && sm !== 'pad') skip('spreadMethod');
    return {
      kind, stops,
      units: attr('gradientUnits') === 'userSpaceOnUse' ? 'user' : 'bbox',
      gt: parseTransform(attr('gradientTransform')),
      attr: (n) => attr(n, true),
    };
  }
  // g = {local:{x,y,w,h} (bbox before M), M, frame:{bbox, inv}}
  function gradientPaint(el, opacity, g) {
    const gr = resolveGradient(el);
    if (!gr.stops.length) return null;
    const stops = gr.stops.map((s) => ({ o: s.o, c: s.c, a: rnd(s.a * opacity) }));
    if (stops.length === 1) return solid(stops[0].c, stops[0].a);
    const bb = gr.units === 'bbox';
    const gv = (name, dflt, ref) => {
      const raw = gr.attr(name);
      const n = parseLen(raw == null ? dflt : raw, bb ? 1 : ref);
      return isNaN(n) ? parseLen(dflt, bb ? 1 : ref) : n;
    };
    const lb = g.local, fb = g.frame.bbox;
    const B = bb ? [lb.w || 1, 0, 0, lb.h || 1, lb.x, lb.y] : M_ID;
    const fw = fb.w || 1, fh = fb.h || 1;
    const N = [1 / fw, 0, 0, 1 / fh, -fb.x / fw, -fb.y / fh];
    const F = mMul(mMul(mMul(N, g.frame.inv), g.M), mMul(B, gr.gt));
    if (gr.kind === 'lineargradient') {
      const [x1, y1] = mApply(F, gv('x1', '0%', S.vw), gv('y1', '0%', S.vh));
      const [x2, y2] = mApply(F, gv('x2', '100%', S.vw), gv('y2', '0%', S.vh));
      if (Math.abs(x1 - x2) < 1e-9 && Math.abs(y1 - y2) < 1e-9) return solid(stops[stops.length - 1].c, stops[stops.length - 1].a);
      return linear(stops, rnd(x1), rnd(y1), rnd(x2), rnd(y2));
    }
    const cx0 = gv('cx', '50%', S.vw), cy0 = gv('cy', '50%', S.vh), r0 = gv('r', '50%', S.diag);
    const fxr = gr.attr('fx'), fyr = gr.attr('fy');
    const fx0 = fxr == null ? cx0 : gv('fx', '50%', S.vw), fy0 = fyr == null ? cy0 : gv('fy', '50%', S.vh);
    const [cx, cy] = mApply(F, cx0, cy0);
    const [fx, fy] = mApply(F, fx0, fy0);
    const la = Math.hypot(F[0], F[1]), lbb = Math.hypot(F[2], F[3]);
    const ortho = Math.abs(F[0] * F[2] + F[1] * F[3]) < 1e-5 * la * lbb;
    let k;
    if (ortho && Math.abs(la - lbb) < 0.02 * Math.max(la, lbb)) k = (la + lbb) / 2;
    else k = Math.sqrt(Math.abs(det(F)));
    if (!(r0 > 0)) return solid(stops[stops.length - 1].c, stops[stops.length - 1].a);
    return radial(stops, rnd(cx), rnd(cy), rnd(r0 * k), rnd(fx), rnd(fy));
  }
  function patternFallback(pat) {
    for (const c of Array.from(pat.getElementsByTagName('*'))) {
      const f = declared(c).fill ?? c.getAttribute('fill');
      const col = f && !/^(none|url)/i.test(f) ? cssColor(f) : null;
      if (col) return col;
    }
    return null;
  }
  function mkPaint(val, props, opacity, g, depth = 0) {
    if (val == null || depth > 3) return null;
    val = String(val).trim();
    if (!val || val.toLowerCase() === 'none') return null;
    const um = val.match(/^url\(\s*(['"]?)#([^)'"]+)\1\s*\)\s*(.*)$/i);
    if (um) {
      const el = S.ids.get(um[2]);
      const fb = um[3].trim();
      if (el && /^(linear|radial)gradient$/.test(lname(el))) return gradientPaint(el, opacity, g);
      if (el && lname(el) === 'pattern') {
        skip('pattern');
        const col = patternFallback(el);
        return col ? solid(col.c, rnd(col.a * opacity)) : null;
      }
      return fb ? mkPaint(fb, props, opacity, g, depth + 1) : null;
    }
    if (val.toLowerCase() === 'currentcolor') val = props.color && props.color.toLowerCase() !== 'currentcolor' ? props.color : '#000000';
    const c = cssColor(val);
    if (!c) return null;
    return solid(c.c, rnd(c.a * opacity));
  }

  function applyStyle(node, props, M, g, opts2 = {}) {
    const sc = scaleOf(M);
    node.fill = opts2.noFill ? null : mkPaint(props.fill, props, parseOpacity(props['fill-opacity']), g);
    if (node.type === 'path') node.rule = props['fill-rule'] === 'evenodd' ? 'evenodd' : 'nonzero';
    const sp = mkPaint(props.stroke, props, parseOpacity(props['stroke-opacity']), g);
    let sw = parseLen(props['stroke-width'], S.diag, props['font-size']);
    if (isNaN(sw)) sw = 1;
    sw *= sc;
    if (sp && sw > 0) {
      const join = ['round', 'bevel'].includes(props['stroke-linejoin']) ? props['stroke-linejoin'] : 'miter';
      const cap = ['round', 'square'].includes(props['stroke-linecap']) ? props['stroke-linecap'] : 'butt';
      let dash = [];
      const da = String(props['stroke-dasharray'] || 'none');
      if (da !== 'none') {
        dash = da.split(/[\s,]+/).filter(Boolean).map((t) => parseLen(t, S.diag, props['font-size']) * sc);
        if (dash.some((v) => isNaN(v) || v < 0) || !dash.some((v) => v > 0)) dash = [];
        else if (dash.length % 2) dash = dash.concat(dash);
        dash = dash.map((v) => rnd(v));
      }
      const ml = parseFloat(props['stroke-miterlimit']);
      node.stroke = mkStroke(sp, rnd(sw), {
        cap, join, miter: ml >= 1 ? ml : 4, dash,
        dashOffset: dash.length ? rnd((parseLen(props['stroke-dashoffset'], S.diag, props['font-size']) || 0) * sc) : 0,
      });
    } else node.stroke = null;
  }

  /* ---------- filters ---------- */
  function filterFor(props, sc) {
    const f = props.filter;
    if (!f || f === 'none') return null;
    const m = f.match(/url\(\s*['"]?#([^)'"]+)/);
    const el = m && S.ids.get(m[1]);
    if (!el || lname(el) !== 'filter') { skip('filter'); return null; }
    const fes = childEls(el);
    const by = (n) => fes.filter((x) => lname(x) === n.toLowerCase());
    const std = (e) => (nums(e.getAttribute('stdDeviation'))[0] || 0) * sc;
    const flood = (e) => {
      const d = declared(e);
      const col = cssColor(d['flood-color'] ?? e.getAttribute('flood-color') ?? 'black') || { c: '#000000', a: 1 };
      return { c: col.c, a: rnd(col.a * parseOpacity(d['flood-opacity'] ?? e.getAttribute('flood-opacity'), 1)) };
    };
    const out = {};
    const ds = by('feDropShadow')[0];
    const offs = by('feOffset')[0], fl = by('feFlood')[0], blurs = by('feGaussianBlur');
    if (ds) {
      const [dx, dy] = nums(ds.getAttribute('dx') ?? '2').length ? [nums(ds.getAttribute('dx') ?? '2')[0], nums(ds.getAttribute('dy') ?? '2')[0] ?? 2] : [2, 2];
      out.shadow = { dx: dx * sc, dy: dy * sc, b: std(ds) * 2, ...flood(ds) };
    } else if (offs && fl) {
      const inName = offs.getAttribute('in');
      const sb = blurs.find((b) => inName && b.getAttribute('result') === inName) || blurs.find((b) => b.getAttribute('in') === 'SourceAlpha');
      const cb = blurs.find((b) => b !== sb && (!b.getAttribute('in') || b.getAttribute('in') === 'SourceGraphic'));
      out.shadow = { dx: (parseFloat(offs.getAttribute('dx')) || 0) * sc, dy: (parseFloat(offs.getAttribute('dy')) || 0) * sc, b: sb ? std(sb) * 2 : 0, ...flood(fl) };
      if (cb) out.blur = std(cb);
    } else if (blurs.length === 1 && fes.length === 1) out.blur = std(blurs[0]);
    else { skip('filter'); return null; }
    if (out.shadow) { out.shadow.dx = rnd(out.shadow.dx); out.shadow.dy = rnd(out.shadow.dy); out.shadow.b = rnd(out.shadow.b); }
    if (out.blur) out.blur = rnd(out.blur);
    return out;
  }

  /* ---------- clip paths ---------- */
  function shapeGeom(el, props) {
    const tag = lname(el);
    const fs = props ? props['font-size'] : 16;
    const L = (n, ax, d = 0) => lengthOf(el, n, ax, d, fs);
    switch (tag) {
      case 'path': {
        const d = el.getAttribute('d');
        if (!d) return null;
        let subs;
        try { subs = subsFromD(d); } catch (e) { return null; }
        subs = subs.filter((s) => s.pts.length > 1 || s.closed);
        return subs.length ? { kind: 'path', subs } : null;
      }
      case 'rect': {
        const x = L('x', 'x'), y = L('y', 'y'), w = L('width', 'x'), h = L('height', 'y');
        if (!(w > 0 && h > 0)) return null;
        let rx = lengthOf(el, 'rx', 'x', NaN, fs), ry = lengthOf(el, 'ry', 'y', NaN, fs);
        if (isNaN(rx) && isNaN(ry)) rx = ry = 0;
        else if (isNaN(rx)) rx = ry; else if (isNaN(ry)) ry = rx;
        rx = Math.min(Math.max(rx, 0), w / 2); ry = Math.min(Math.max(ry, 0), h / 2);
        const r = rx > 0 && ry > 0 ? { rx, ry } : { rx: 0, ry: 0 };
        let subs;
        if (r.rx === 0) subs = rectSubs(x, y, w, h, 0);
        else if (Math.abs(r.rx - r.ry) < 1e-6) subs = rectSubs(x, y, w, h, r.rx);
        else {
          subs = subsFromD(`M${x + rx},${y} H${x + w - rx} A${rx},${ry} 0 0 1 ${x + w},${y + ry} V${y + h - ry} A${rx},${ry} 0 0 1 ${x + w - rx},${y + h} H${x + rx} A${rx},${ry} 0 0 1 ${x},${y + h - ry} V${y + ry} A${rx},${ry} 0 0 1 ${x + rx},${y} Z`);
        }
        return { kind: 'rect', x, y, w, h, r: Math.abs(r.rx - r.ry) < 1e-6 ? r.rx : null, subs };
      }
      case 'circle': case 'ellipse': {
        const cx = L('cx', 'x'), cy = L('cy', 'y');
        let rx, ry;
        if (tag === 'circle') rx = ry = L('r', 'd');
        else {
          rx = lengthOf(el, 'rx', 'x', NaN, fs); ry = lengthOf(el, 'ry', 'y', NaN, fs);
          if (isNaN(rx)) rx = ry; if (isNaN(ry)) ry = rx;
        }
        if (!(rx > 0 && ry > 0)) return null;
        return { kind: 'ellipse', cx, cy, rx, ry, subs: ellipseSubs(cx - rx, cy - ry, rx * 2, ry * 2) };
      }
      case 'line': {
        const pts = [[L('x1', 'x'), L('y1', 'y')], [L('x2', 'x'), L('y2', 'y')]];
        return { kind: 'path', line: true, subs: [{ closed: false, pts: pts.map(([x, y]) => ({ x, y, ix: 0, iy: 0, ox: 0, oy: 0 })) }] };
      }
      case 'polyline': case 'polygon': {
        const n = nums(el.getAttribute('points'));
        const pts = [];
        for (let i = 0; i + 1 < n.length; i += 2) pts.push({ x: n[i], y: n[i + 1], ix: 0, iy: 0, ox: 0, oy: 0 });
        if (pts.length < 2) return null;
        return { kind: 'path', subs: [{ closed: tag === 'polygon', pts }] };
      }
      default: return null;
    }
  }

  // returns node | 'empty' | null (null = no usable clip reference)
  function buildClip(props, M, contentNodes) {
    const cp = props['clip-path'];
    if (!cp || cp === 'none') return null;
    const m = cp.match(/url\(\s*['"]?#([^)'"]+)/);
    if (!m) return null;
    const ce = S.ids.get(m[1]);
    if (!ce || lname(ce) !== 'clippath') return null;
    let base;
    const ct = parseTransform(ce.getAttribute('transform'));
    if (ce.getAttribute('clipPathUnits') === 'objectBoundingBox') {
      const b = getBoundsOf(contentNodes) || { x: 0, y: 0, w: 1, h: 1 };
      base = mMul([b.w || 1, 0, 0, b.h || 1, b.x, b.y], ct);
    } else base = mMul(M, ct);
    const subs = [];
    let rule = 'nonzero';
    const addShape = (el, mat, inh, depth) => {
      const tag = lname(el);
      const props = computeProps(el, inh);
      if (props.display === 'none') return;
      const t = mMul(mat, transformOf(el, props));
      if (tag === 'use' && depth < 4) {
        const r = S.ids.get(hrefOf(el) || '');
        if (r) addShape(r, mMul(t, mTranslate(lengthOf(el, 'x', 'x'), lengthOf(el, 'y', 'y'))), props, depth + 1);
        return;
      }
      const g = shapeGeom(el, props);
      if (!g) return;
      if (!subs.length && props['clip-rule'] === 'evenodd') rule = 'evenodd';
      subs.push(...transformSubs(g.subs, t));
    };
    for (const c of childEls(ce)) addShape(c, base, DEFAULTS, 0);
    if (!subs.length) return 'empty';
    return mkNode('path', { subs, rule, fill: solid('#000000'), stroke: null, name: 'Clip shape' });
  }

  /* ---------- node finishing ---------- */
  function setName(node, el, fallback) {
    const id = el && el.getAttribute && el.getAttribute('id');
    if (id && !/^o[a-z0-9]{6,9}$/.test(id)) { node.name = id; S.named.add(node); } else if (fallback) node.name = fallback;
  }
  // content = [node] ; returns array of resulting nodes. isGroup: node is a plain group created for el.
  function finish(node, el, props, M) {
    let target = node;
    const clip = buildClip(props, M, node.type === 'group' ? node.children : [node]);
    if (clip === 'empty') return [];
    if (clip) {
      if (node.type === 'group') { node.clip = true; node.children.push(clip); }
      else {
        target = mkNode('group', { children: [node, clip], clip: true, name: 'Clip group' });
        if (S.named.has(node)) target.name = 'Clip ' + node.name;
      }
    }
    const op = parseOpacity(props.opacity, 1);
    if (op < 1) target.opacity = rnd(op);
    const bm = props['mix-blend-mode'];
    if (bm && bm !== 'normal' && /^[a-z-]+$/.test(bm)) target.blend = bm;
    if (props.filter && props.filter !== 'none') {
      const fx = filterFor(props, scaleOf(M));
      if (fx) { if (fx.blur) target.blur = fx.blur; if (fx.shadow) target.shadow = fx.shadow; }
    }
    if (props.mask && props.mask !== 'none') skip('mask');
    if (props['marker-start'] || props['marker-mid'] || props['marker-end']) {
      if ([props['marker-start'], props['marker-mid'], props['marker-end']].some((v) => v && v !== 'none')) skip('marker');
    }
    return [target];
  }

  /* ---------- leaf shapes ---------- */
  function buildShape(el, props, M) {
    const tag = lname(el);
    const geom = shapeGeom(el, props);
    if (!geom) return null;
    const cl = classify(M);
    const nice = NICE[tag];
    let node = null, g;
    const local = geom.kind === 'rect' ? { x: geom.x, y: geom.y, w: geom.w, h: geom.h }
      : geom.kind === 'ellipse' ? { x: geom.cx - geom.rx, y: geom.cy - geom.ry, w: geom.rx * 2, h: geom.ry * 2 }
        : bboxOf(geom.subs);
    if (geom.kind === 'rect' && geom.r != null && (geom.r === 0 || cl.uniform || (cl.axis && Math.abs(cl.la - cl.lb) < 1e-3 * cl.la))) {
      if (cl.axis || (cl.ortho && cl.det > 0)) {
        const [ccx, ccy] = mApply(M, geom.x + geom.w / 2, geom.y + geom.h / 2);
        const w = geom.w * cl.la, h = geom.h * cl.lb;
        const rot = cl.axis ? 0 : cl.rot;
        node = mkNode('rect', { x: ccx - w / 2, y: ccy - h / 2, w, h, r: (geom.r || 0) * (cl.la + cl.lb) / 2, rot: rnd(rot, 5) });
        g = { local, M, frame: { bbox: { x: node.x, y: node.y, w, h }, inv: rot ? mRotate(-rot, ccx, ccy) : M_ID } };
      }
    } else if (geom.kind === 'ellipse' && (cl.axis || (cl.ortho && cl.det > 0))) {
      const [ccx, ccy] = mApply(M, geom.cx, geom.cy);
      const w = geom.rx * 2 * cl.la, h = geom.ry * 2 * cl.lb;
      const rot = cl.axis ? 0 : cl.rot;
      node = mkNode('ellipse', { x: ccx - w / 2, y: ccy - h / 2, w, h, rot: rnd(rot, 5) });
      g = { local, M, frame: { bbox: { x: node.x, y: node.y, w, h }, inv: rot ? mRotate(-rot, ccx, ccy) : M_ID } };
    }
    if (!node) {
      const subs = transformSubs(geom.subs, M);
      node = mkNode('path', { subs });
      g = { local, M, frame: { bbox: bboxOf(subs), inv: M_ID } };
    }
    setName(node, el, nice);
    applyStyle(node, props, M, g, { noFill: !!geom.line });
    return node;
  }

  /* ---------- text ---------- */
  function normText(t, preserve) {
    return preserve ? t.replace(/[\r\n\t]/g, ' ') : t.replace(/\s+/g, ' ');
  }
  function buildText(el, props, M) {
    const fs0 = props['font-size'];
    const lists = (n, ax) => {
      const raw = el.getAttribute(n);
      if (raw == null) return null;
      const v = (raw.trim().split(/[\s,]+/)[0]) || '';
      const x = parseLen(v, ax === 'x' ? S.vw : S.vh, fs0);
      return isNaN(x) ? null : x;
    };
    const preserveOf = (e) => {
      for (let c = e; c && c.nodeType === 1; c = c.parentNode) {
        const sp = c.getAttribute('xml:space');
        if (sp) return sp === 'preserve';
      }
      return false;
    };
    const baseX = (lists('x', 'x') ?? 0) + (lists('dx', 'x') ?? 0);
    const baseY = (lists('y', 'y') ?? 0) + (lists('dy', 'y') ?? 0);
    const pen = { x: baseX, y: baseY };
    const lines = [];
    let cur = null;
    let tp = null;
    const newLine = (p, x, y, explicit) => {
      pen.x = x; pen.y = y;
      cur = { x, y, text: '', props: p, explicit, started: false };
      lines.push(cur);
    };
    const preserveAll = preserveOf(el) || props['white-space'] === 'pre';
    newLine(props, baseX, baseY, false);
    const walk = (node, p) => {
      for (const ch of Array.from(node.childNodes)) {
        if (ch.nodeType === 3 || ch.nodeType === 4) {
          cur.text += normText(ch.nodeValue || '', preserveAll);
          continue;
        }
        if (ch.nodeType !== 1) continue;
        const tag = lname(ch);
        if (tag === 'tspan' || tag === 'a') {
          const cp = computeProps(ch, p);
          if (cp.display === 'none') continue;
          const rd = (n, ax) => {
            const raw = ch.getAttribute(n);
            if (raw == null) return null;
            const x = parseLen(raw.trim().split(/[\s,]+/)[0], ax === 'x' ? S.vw : S.vh, cp['font-size']);
            return isNaN(x) ? null : x;
          };
          const x = rd('x', 'x'), y = rd('y', 'y'), dx = rd('dx', 'x') ?? 0, dy = rd('dy', 'y') ?? 0;
          if (x != null || y != null || dy >= 0.6 * cp['font-size']) {
            if (cur && !cur.explicit && !cur.text.trim()) lines.pop();
            newLine(cp, (x ?? (cur ? cur.x : pen.x)) + dx, (y ?? pen.y) + dy, true);
          } else if (!cur.text.trim() && !cur.explicit) { cur.props = cp; }
          walk(ch, cp);
        } else if (tag === 'textpath') {
          const cp = computeProps(ch, p);
          tp = { el: ch, props: cp };
          cur.text += normText(ch.textContent || '', preserveAll);
        } else if (tag === 'title' || tag === 'desc') continue;
        else skip(tag);
      }
    };
    walk(el, props);
    for (const l of lines) {
      l.text = preserveAll ? l.text.replace(/\s+$/, '') : l.text.trim();
    }
    // drop leading/trailing empty lines
    while (lines.length && !lines[0].text) lines.shift();
    while (lines.length && !lines[lines.length - 1].text) lines.pop();
    if (!lines.length) return [];

    const keyOf = (p) => [p['font-family'], p['font-size'], p['font-weight'], p['font-style'], p['text-anchor'], p['letter-spacing'],
      p.fill, p['fill-opacity'], p.stroke, p['stroke-width'], p['stroke-opacity']].join('|');

    const mkTextNode = (run) => {
      const p = run[0].props;
      const w = String(p['font-weight']).toLowerCase();
      const weight = w === 'bold' || w === 'bolder' ? 700 : w === 'lighter' ? 300 : w === 'normal' ? 400 : (parseInt(w, 10) || 400);
      const anchor = p['text-anchor'];
      const step = run.length > 1 ? run[1].y - run[0].y : 0;
      const n = mkNode('text', {
        x: run[0].x, y: run[0].y, text: run.map((l) => l.text).join('\n'),
        font: mapFontFamily(p['font-family']), size: Math.max(0.1, p['font-size']), weight,
        italic: /italic|oblique/.test(p['font-style']), align: anchor === 'middle' ? 'center' : anchor === 'end' ? 'right' : 'left',
        ls: rnd(p['letter-spacing'] || 0), lh: step > 0 ? rnd(step / p['font-size']) : 1.2,
      });
      return n;
    };
    const finalizeText = (n, p, tpathSubs) => {
      if (tpathSubs) n.tpath = tpathSubs;
      const local = textBounds(n);
      applyMatrix(n, M);
      const fin = textBounds(n);
      applyStyle(n, p, M, { local, M, frame: { bbox: fin, inv: M_ID } });
      return n;
    };

    const nodes = [];
    if (tp) {
      const ref = S.ids.get(hrefOf(tp.el) || '');
      const geo = ref && shapeGeom(ref, props);
      if (geo) {
        const subs = transformSubs(geo.subs, parseTransform(ref.getAttribute('transform')));
        const n = mkNode('text', {
          x: subs[0].pts[0].x, y: subs[0].pts[0].y, text: lines.map((l) => l.text).join(' '),
        });
        const p = props;
        const w = String(p['font-weight']).toLowerCase();
        n.weight = w === 'bold' || w === 'bolder' ? 700 : w === 'lighter' ? 300 : w === 'normal' ? 400 : (parseInt(w, 10) || 400);
        n.font = mapFontFamily(p['font-family']); n.size = Math.max(0.1, p['font-size']);
        n.italic = /italic|oblique/.test(p['font-style']);
        n.align = p['text-anchor'] === 'middle' ? 'center' : p['text-anchor'] === 'end' ? 'right' : 'left';
        n.ls = rnd(p['letter-spacing'] || 0);
        const so = (tp.el.getAttribute('startOffset') || '0').trim();
        let off = parseFloat(so) || 0;
        if (so.endsWith('%')) off /= 100; else { const tl = subs.reduce((s, x) => s + subLength(x), 0); off = tl ? off / tl : 0; }
        n.offset = rnd(off, 5);
        setName(n, el, 'Text on path');
        nodes.push(finalizeText(n, tp.props || props, subs));
        return nodes;
      }
      skip('textPath');
    }
    // group consecutive lines into multi-line text nodes
    let i = 0;
    while (i < lines.length) {
      const run = [lines[i]];
      const k = keyOf(lines[i].props);
      let step = null;
      while (i + run.length < lines.length) {
        const a = run[run.length - 1], b = lines[i + run.length];
        const dy = b.y - a.y;
        if (keyOf(b.props) !== k || Math.abs(b.x - a.x) > 1e-6 || !(dy > 0)) break;
        if (step != null && Math.abs(dy - step) > 0.01 * step + 1e-6) break;
        step = dy;
        run.push(b);
      }
      const n = mkTextNode(run);
      setName(n, el, 'Text');
      nodes.push(finalizeText(n, run[0].props, null));
      i += run.length;
    }
    return nodes;
  }

  /* ---------- viewport (nested svg / symbol) ---------- */
  function viewportMatrix(el, w, h) {
    const vb = nums(el.getAttribute('viewBox'));
    if (vb.length !== 4 || !(vb[2] > 0) || !(vb[3] > 0) || !(w > 0) || !(h > 0)) return M_ID;
    const par = (el.getAttribute('preserveAspectRatio') || 'xMidYMid meet').trim().split(/\s+/);
    let sx = w / vb[2], sy = h / vb[3];
    const al = par[0];
    if (al === 'none') return [sx, 0, 0, sy, -vb[0] * sx, -vb[1] * sy];
    const s = par[1] === 'slice' ? Math.max(sx, sy) : Math.min(sx, sy);
    sx = sy = s;
    const ax = /xMin/.test(al) ? 0 : /xMax/.test(al) ? 1 : 0.5;
    const ay = /YMin/.test(al) ? 0 : /YMax/.test(al) ? 1 : 0.5;
    return [s, 0, 0, s, -vb[0] * s + ax * (w - vb[2] * s), -vb[1] * s + ay * (h - vb[3] * s)];
  }

  /* ---------- tree walk ---------- */
  function processChildren(parent, inh, M, ctx) {
    const out = [];
    for (const ch of childEls(parent)) {
      try { out.push(...processElement(ch, inh, M, ctx)); } catch (e) { skip(lname(ch)); }
    }
    return out;
  }
  function makeGroup(el, props, M, kids, label) {
    if (!kids.length) return [];
    const grp = mkNode('group', { children: kids });
    setName(grp, el, label || 'Group');
    const hasClip = props['clip-path'] && props['clip-path'] !== 'none';
    const hasFx = props.filter && props.filter !== 'none';
    // merge a plain wrapper <g> around a single text / clip-group child (e.g. our own exports)
    const bm = props['mix-blend-mode'] && props['mix-blend-mode'] !== 'normal' ? props['mix-blend-mode'] : null;
    if (lname(el) === 'g' && kids.length === 1 && !hasClip && (kids[0].type === 'text' || kids[0].clip) && !(bm && kids[0].blend)) {
      const c = kids[0];
      const fx = hasFx ? filterFor(props, scaleOf(M)) : null;
      if (!(fx && (fx.blur || fx.shadow) && (c.blur || c.shadow))) {
        if (bm && /^[a-z-]+$/.test(bm)) c.blend = bm;
        if (fx) { if (fx.blur) c.blur = fx.blur; if (fx.shadow) c.shadow = fx.shadow; }
        const op = parseOpacity(props.opacity, 1);
        if (op < 1) c.opacity = rnd((c.opacity ?? 1) * op);
        if (S.named.has(grp) && !S.named.has(c)) { c.name = grp.name; S.named.add(c); }
        return [c];
      }
    }
    return finish(grp, el, props, M);
  }
  function processElement(el, inh, M, ctx) {
    const tag = lname(el);
    if (QUIET.has(tag) || (el.prefix && /^(sodipodi|inkscape|rdf|cc|dc|sketch|xlink|i|a|adobe)$/.test(el.prefix))) return [];
    const known = SHAPES.has(tag) || ['g', 'a', 'switch', 'svg', 'use', 'text'].includes(tag);
    if (!known) { skip(tag); return []; }
    const props = computeProps(el, inh);
    if (props.display === 'none') return [];
    const M2 = mMul(M, transformOf(el, props));
    if (!M2.every(Number.isFinite) || Math.abs(det(M2)) < 1e-12) return [];
    const visible = props.visibility !== 'hidden' && props.visibility !== 'collapse';

    if (tag === 'g' || tag === 'a') return makeGroup(el, props, M2, processChildren(el, props, M2, ctx));
    if (tag === 'switch') {
      const first = childEls(el).find((c) => !QUIET.has(lname(c)));
      return makeGroup(el, props, M2, first ? processElement(first, props, M2, ctx) : []);
    }
    if (tag === 'svg') {
      const x = lengthOf(el, 'x', 'x'), y = lengthOf(el, 'y', 'y');
      const w = lengthOf(el, 'width', 'x', S.vw), h = lengthOf(el, 'height', 'y', S.vh);
      const M3 = mMul(mMul(M2, mTranslate(x, y)), viewportMatrix(el, w, h));
      return makeGroup(el, props, M2, processChildren(el, props, M3, ctx), 'Group');
    }
    if (tag === 'use') {
      const id = hrefOf(el);
      const ref = id && S.ids.get(id);
      if (!ref || ctx.stack.has(ref) || ctx.stack.size > 20) { skip('use'); return []; }
      const M3 = mMul(M2, mTranslate(lengthOf(el, 'x', 'x'), lengthOf(el, 'y', 'y')));
      ctx.stack.add(ref);
      let kids;
      try {
        const rt = lname(ref);
        if (rt === 'symbol' || rt === 'svg') {
          const w = lengthOf(el, 'width', 'x', lengthOf(ref, 'width', 'x', S.vw)), h = lengthOf(el, 'height', 'y', lengthOf(ref, 'height', 'y', S.vh));
          const rp = computeProps(ref, props);
          const M4 = mMul(M3, viewportMatrix(ref, w, h));
          kids = processChildren(ref, rp, M4, ctx);
        } else kids = processElement(ref, props, M3, ctx);
      } finally { ctx.stack.delete(ref); }
      return makeGroup(el, props, M2, kids, 'Use');
    }
    if (!visible) return [];
    if (tag === 'text') {
      const kids = buildText(el, props, M2);
      if (!kids.length) return [];
      if (kids.length === 1) return finish(kids[0], el, props, M2);
      const grp = mkNode('group', { children: kids });
      setName(grp, el, 'Text');
      return finish(grp, el, props, M2);
    }
    const node = buildShape(el, props, M2);
    return node ? finish(node, el, props, M2) : [];
  }

  /* ---------- run ---------- */
  const rootProps = computeProps(root, DEFAULTS);
  const M0 = mTranslate(-size.minX, -size.minY);
  const nodes = rootProps.display === 'none' ? [] : processChildren(root, rootProps, M0, { stack: new Set() });
  let name;
  const titleEl = childEls(root).find((c) => lname(c) === 'title');
  if (titleEl && titleEl.textContent.trim()) name = titleEl.textContent.trim();
  else {
    const dn = root.getAttribute('sodipodi:docname');
    if (dn) name = dn.replace(/\.svg$/i, '');
  }
  const res = { nodes, width: size.width, height: size.height, skipped: [...S.skipped], skippedCount: S.skippedCount };
  if (name) res.name = name;
  return res;
}
