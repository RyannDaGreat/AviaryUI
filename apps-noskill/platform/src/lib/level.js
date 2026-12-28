// Level data model, serialization and validation.
import { ENT_DEFS, THEMES, BACKDROPS, MUSIC, TILE_DEFS, entDefaults } from './defs.js';

export const LIMITS = { minW: 16, maxW: 300, minH: 12, maxH: 80 };
export const LAYERS = ['bg', 'main', 'fg'];
export const LAYER_NAMES = { bg: 'Background decor', main: 'Main (collides)', fg: 'Foreground decor' };

export function createLevel(opts = {}) {
  const w = clamp(opts.w || 80, LIMITS.minW, LIMITS.maxW);
  const h = clamp(opts.h || 20, LIMITS.minH, LIMITS.maxH);
  const theme = THEMES[opts.theme] ? opts.theme : 'ice';
  const lv = {
    format: 'penguin-level', version: 1,
    name: opts.name || 'Untitled level', author: opts.author || '',
    w, h, theme, backdrop: opts.backdrop || THEMES[theme].backdrop,
    parallax: opts.parallax ?? 1, timeLimit: opts.timeLimit ?? 0,
    music: opts.music || THEMES[theme].music, gravity: opts.gravity ?? 1,
    layers: { bg: new Uint8Array(w * h), main: new Uint8Array(w * h), fg: new Uint8Array(w * h) },
    ents: [], nextId: 1,
  };
  if (opts.blank !== false) {
    // a little starter floor + start + goal so a new level is immediately playable
    for (let x = 0; x < w; x++) { lv.layers.main[(h - 2) * w + x] = 1; lv.layers.main[(h - 1) * w + x] = 1; }
    addEnt(lv, 'start', 3, h - 3);
    addEnt(lv, 'goal', w - 5, h - 3);
  }
  return lv;
}

export function addEnt(lv, type, x, y, props) {
  const e = { id: lv.nextId++, type, x, y, props: { ...entDefaults(type), ...(props || {}) } };
  lv.ents.push(e);
  return e;
}

export function cloneLevel(lv) {
  return {
    ...lv,
    layers: { bg: lv.layers.bg.slice(), main: lv.layers.main.slice(), fg: lv.layers.fg.slice() },
    ents: lv.ents.map((e) => ({ ...e, props: { ...e.props } })),
  };
}

function clamp(v, a, b) { v = Number(v); if (!isFinite(v)) v = a; return Math.max(a, Math.min(b, Math.round(v))); }

function rle(arr) {
  const out = []; let i = 0;
  while (i < arr.length) { let j = i + 1; while (j < arr.length && arr[j] === arr[i]) j++; out.push(arr[i], j - i); i = j; }
  return out;
}
function unrle(data, n) {
  const arr = new Uint8Array(n); let p = 0;
  if (!Array.isArray(data)) return arr;
  for (let i = 0; i + 1 < data.length && p < n; i += 2) {
    const v = data[i] | 0, c = data[i + 1] | 0;
    if (c <= 0) continue;
    const ok = v === 0 || !!TILE_DEFS[v];
    for (let k = 0; k < c && p < n; k++) arr[p++] = ok ? v : 0;
  }
  return arr;
}

export function serializeLevel(lv) {
  return {
    format: 'penguin-level', version: 1,
    name: lv.name, author: lv.author, w: lv.w, h: lv.h, theme: lv.theme, backdrop: lv.backdrop,
    parallax: lv.parallax, timeLimit: lv.timeLimit, music: lv.music, gravity: lv.gravity,
    layers: { bg: rle(lv.layers.bg), main: rle(lv.layers.main), fg: rle(lv.layers.fg) },
    entities: lv.ents.map((e) => ({ type: e.type, x: e.x, y: e.y, props: e.props })),
  };
}

export function deserializeLevel(o) {
  if (!o || typeof o !== 'object') throw new Error('That file is not a Penguin Platformer level.');
  if (o.format !== 'penguin-level') throw new Error('Unrecognised file format (expected a Penguin Platformer level).');
  const w = clamp(o.w, LIMITS.minW, LIMITS.maxW), h = clamp(o.h, LIMITS.minH, LIMITS.maxH);
  const theme = THEMES[o.theme] ? o.theme : 'ice';
  const lv = {
    format: 'penguin-level', version: 1,
    name: String(o.name ?? 'Untitled').slice(0, 60), author: String(o.author ?? '').slice(0, 40),
    w, h, theme,
    backdrop: BACKDROPS[o.backdrop] ? o.backdrop : THEMES[theme].backdrop,
    parallax: Math.max(0, Math.min(1.5, Number(o.parallax ?? 1) || 0)),
    timeLimit: Math.max(0, Math.min(3600, Math.round(Number(o.timeLimit) || 0))),
    music: MUSIC[o.music] ? o.music : THEMES[theme].music,
    gravity: [0.7, 1, 1.25].includes(Number(o.gravity)) ? Number(o.gravity) : 1,
    layers: {
      bg: unrle(o.layers && o.layers.bg, w * h), main: unrle(o.layers && o.layers.main, w * h), fg: unrle(o.layers && o.layers.fg, w * h),
    },
    ents: [], nextId: 1,
  };
  let hasStart = false;
  for (const e of Array.isArray(o.entities) ? o.entities : []) {
    const d = ENT_DEFS[e && e.type];
    if (!d) continue;
    const x = Math.round(Number(e.x)), y = Math.round(Number(e.y));
    if (!isFinite(x) || !isFinite(y) || x < 0 || y < 0 || x >= w || y >= h) continue;
    if (e.type === 'start') { if (hasStart) continue; hasStart = true; }
    const props = entDefaults(e.type);
    if (e.props && typeof e.props === 'object') {
      for (const k in d.props) {
        const pd = d.props[k], v = e.props[k];
        if (v === undefined) continue;
        if (pd.type === 'num') { const n = Number(v); if (isFinite(n)) props[k] = Math.max(pd.min, Math.min(pd.max, n)); }
        else if (pd.type === 'bool') props[k] = !!v;
        else if (pd.type === 'text') props[k] = String(v).slice(0, 140);
        else if (pd.type === 'sel' && pd.options.some((op) => op[0] === v)) props[k] = v;
      }
    }
    addEnt(lv, e.type, x, y, props);
  }
  if (!hasStart) addEnt(lv, 'start', 2, h - 3);
  return lv;
}

export function serializePack(pack) {
  return { format: 'penguin-pack', version: 1, name: pack.name, author: pack.author || '', levels: pack.levels.map(serializeLevel) };
}
export function deserializePack(o) {
  if (!o || o.format !== 'penguin-pack' || !Array.isArray(o.levels)) throw new Error('That file is not a Penguin Platformer level pack.');
  return { name: String(o.name || 'Level pack').slice(0, 60), author: String(o.author || '').slice(0, 40), levels: o.levels.slice(0, 60).map(deserializeLevel) };
}

// Accept either a level or a pack file; returns {kind:'level'|'pack', level?, pack?}
export function parseAnyFile(text) {
  let o;
  try { o = JSON.parse(text); } catch (e) { throw new Error('The file is not valid JSON, so it cannot be a level or pack.'); }
  if (o && o.format === 'penguin-pack') return { kind: 'pack', pack: deserializePack(o) };
  return { kind: 'level', level: deserializeLevel(o) };
}

export function resizeLevel(lv, nw, nh, anchorX = 'left', anchorY = 'bottom') {
  nw = clamp(nw, LIMITS.minW, LIMITS.maxW); nh = clamp(nh, LIMITS.minH, LIMITS.maxH);
  const ox = anchorX === 'left' ? 0 : anchorX === 'right' ? nw - lv.w : Math.floor((nw - lv.w) / 2);
  const oy = anchorY === 'top' ? 0 : anchorY === 'bottom' ? nh - lv.h : Math.floor((nh - lv.h) / 2);
  const out = {};
  for (const L of LAYERS) {
    const a = new Uint8Array(nw * nh);
    for (let y = 0; y < lv.h; y++) for (let x = 0; x < lv.w; x++) {
      const nx = x + ox, ny = y + oy;
      if (nx >= 0 && ny >= 0 && nx < nw && ny < nh) a[ny * nw + nx] = lv.layers[L][y * lv.w + x];
    }
    out[L] = a;
  }
  lv.layers = out;
  lv.ents = lv.ents.map((e) => ({ ...e, x: e.x + ox, y: e.y + oy })).filter((e) => e.x >= 0 && e.y >= 0 && e.x < nw && e.y < nh);
  lv.w = nw; lv.h = nh;
  if (!lv.ents.some((e) => e.type === 'start')) addEnt(lv, 'start', 2, Math.min(nh - 3, 5));
  return lv;
}

export function levelStats(lv) {
  const c = {};
  for (const e of lv.ents) c[e.type] = (c[e.type] || 0) + 1;
  return c;
}

export function validateLevel(lv) {
  const msgs = [];
  if (!lv.ents.some((e) => e.type === 'start')) msgs.push('No start position.');
  if (!lv.ents.some((e) => e.type === 'goal')) msgs.push('No igloo goal — the level cannot be finished.');
  return msgs;
}
