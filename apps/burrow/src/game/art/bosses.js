/**
 * Boss art: every boss, boss part, boss projectile and boss effect sprite, drawn in code with PixelArt (style: art/SPRITES.md).
 * `registerBossSprites(atlas)` registers one painter per key (nothing is painted until used); `BOSS_SPRITES` lists every key with its size.
 * All sprites face RIGHT (+x); phase p is 1 calm, 2 stronger, 3 angry. Deterministic: all noise comes from hash2 with fixed seeds.
 */
import {PixelArt, mix, shade, parseColor} from "./pixel.js";
import {hash2} from "../rng.js";

// ---------------------------------------------------------------- sizes and shared constants

/** Sprite sizes [w, h] by painter family; the game expects these exact sizes. */
const SIZES = {
  vigil: [64, 64], vigil_pupil: [16, 16], vigil_lid: [64, 32],
  maw_head: [44, 44], maw_body: [32, 32], maw_tail: [26, 26],
  amberwing: [104, 84], guard: [40, 40], amber_shield: [48, 48],
  rimeheart: [112, 120], rime_wall: [24, 120], ice_spike: [12, 28],
  gear_core: [88, 88], gear_arm: [44, 16], gear_saw: [48, 48], gear_cannon: [48, 26], gear_reticle: [32, 32], steam_vent: [24, 16],
  pyrrhos: [104, 120], pyrrhos_shield: [128, 128], crack: [32, 8], geyser: [20, 64],
  sov_crown: [112, 92], sov_hand: [72, 72], sov_cloak: [88, 72],
  bee: [10, 8], hollow_bolt: [12, 12], hollow_bolt_big: [20, 20], lava_blob: [12, 12], rock_chunk: [12, 12],
  fx_ring: [64, 64], fx_slash: [64, 32], fx_cone: [32, 64],
};
const PHASES = [1, 2, 3];
const DEG = Math.PI / 180;
const WHITE = "#ffffff";
const SHADOW_HUE = "#1a0e2a", LIGHT_HUE = "#fff4d8", OUTLINE_HUE = "#0e0814";  // shadows lean cool violet, lights lean warm
const LIGHT_DIR = [-0.5, -0.62, 0.6].map((v, _, all) => v / Math.hypot(...all));  // top left, a bit toward the viewer
const BANDS = [0.88, 0.66, 0.12];  // lit-sphere thresholds of (normal . light) for highlight, light and mid; below is shadow
const EDGE_LIGHT = [0.3, 0.12], EDGE_DARK = [0.36, 0.16];  // bevel blend toward light / shadow hue for the 1st and 2nd edge pixel
const RIM_BLEND = 0.6;  // how strongly a coloured rim light replaces the 1st shadow-edge pixel
const GRADIENT = 0.16;  // default top-left to bottom-right darkening across a part, for volume beyond the bevel
const DIRS8 = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const CRACK_WOBBLE = [0, 0, 1, 7];  // crack step direction offsets (in DIRS8 steps) around its main direction: mostly straight, sometimes zig or zag
const FLAME_LAYERS = [1, 0.7, 0.46, 0.24];  // nested tongue sizes, outer (dark red) to core (white)

// ---------------------------------------------------------------- shared helpers

/** Pure function. Random number in [0, 1) from coordinates and a seed. @example rnd(3, 4, 1) // same value every run */
const rnd = (x, y, seed) => (hash2(Math.round(x), Math.round(y), seed) % 10000) / 10000;
/** Pure function. Point at distance r and angle ang (radians, 0 = +x, y down) from (cx, cy). @example polar(0, 0, 2, 0) // [2, 0] */
const polar = (cx, cy, r, ang) => [cx + Math.cos(ang) * r, cy + Math.sin(ang) * r];
/** Pure function. Colour with alpha 0..1 as [r, g, b, a]. @example withAlpha("#ff0000", 0.5) // [255, 0, 0, 128] */
const withAlpha = (c, t) => { const [r, g, b] = parseColor(c); return [r, g, b, Math.round(255 * Math.max(0, Math.min(1, t)))]; };
/** Pure function. Mirror points across the vertical centre of a canvas of width w. @example mirror([[2, 5]], 10) // [[8, 5]] */
const mirror = (pts, w) => pts.map(([x, y]) => [w - x, y]);
/** Pure function. Offset points. @example shift([[1, 1]], 2, 3) // [[3, 4]] */
const shift = (pts, dx, dy = 0) => pts.map(([x, y]) => [x + dx, y + dy]);
/** Pure function. One point plus an offset. @example add([1, 2], 3, 4) // [4, 6] */
const add = ([x, y], dx, dy) => [x + dx, y + dy];
/** Query (draws a new image). A blank canvas of a SIZES entry. @example canvas("bee") // 10 x 8 transparent */
const canvas = name => new PixelArt(...SIZES[name]);
const RAMPS = new Map();
/**
 * Near-pure function (memoised in RAMPS). Five tones of one material: o outline, d dark, m main, l light, h highlight.
 * Shadows shift toward violet and lights toward warm white, so materials keep their colour in both.
 * @example ramp("#808080").m // "#808080"; ramp("#808080").o is a dark violet grey
 */
function ramp(c) {
  if (!RAMPS.has(c)) RAMPS.set(c, {o: mix(c, OUTLINE_HUE, 0.7), d: mix(c, SHADOW_HUE, 0.4), m: c, l: mix(c, LIGHT_HUE, 0.24), h: mix(c, LIGHT_HUE, 0.52)});
  return RAMPS.get(c);
}
/** Pure function. n + 1 points of a quadratic Bezier curve. @example curve([0, 0], [5, 0], [10, 0], 2) // [[0, 0], [5, 0], [10, 0]] */
function curve(p0, p1, p2, n) {
  return Array.from({length: n + 1}, (_, i) => { const t = i / n, u = 1 - t; return [0, 1].map(k => u * u * p0[k] + 2 * u * t * p1[k] + t * t * p2[k]); });
}
/** A PixelArt that remembers the box of every pixel drawn on it, so bbox() needs no scan (the box may be loose after clearWhere; loops still check alpha). */
class Layer extends PixelArt {
  constructor(w, h) { super(w, h); this.x0 = w; this.y0 = h; this.x1 = -1; this.y1 = -1; }
  /** Command. Set a pixel (see PixelArt.px) and grow the remembered box. */
  px(x, y, c) {
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) { if (x < this.x0) this.x0 = x; if (x > this.x1) this.x1 = x; if (y < this.y0) this.y0 = y; if (y > this.y1) this.y1 = y; }
    return super.px(x, y, c);
  }
}
/** Query. Box {x0, y0, x1, y1} of everything drawn on a Layer (part layers only), or null when empty. @example bbox(new Layer(4, 4)) // null */
function bbox(l) {
  if (!(l instanceof Layer)) throw new Error("bbox needs a Layer (draw inside part())");
  return l.x1 < 0 ? null : {x0: l.x0, y0: l.y0, x1: l.x1, y1: l.y1};
}
/** Command. Make the pixels where test(x, y) is true transparent. */
function clearWhere(l, test) {
  const b = bbox(l);
  for (let y = b ? b.y0 : 0; b && y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) if (test(x, y)) l.data[(y * l.w + x) * 4 + 3] = 0;
  return l;
}
/** Command. Bevel inside box b: pixels 1-2 px from a transparent edge up-left blend toward the light hue, down-right toward shadow (or a rim colour). */
function bevelEdges(l, b, depth, rim) {
  const {w, h} = l, src = l.data, on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && src[(y * w + x) * 4 + 3] > 0;  // in place: only alpha is read across pixels, and bevel never changes alpha
  const L = parseColor(LIGHT_HUE), S = parseColor(SHADOW_HUE), R = rim ? parseColor(rim) : null;
  for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) {
    let k = 0, lit = true;
    for (let d = 1; d <= depth && !k && on(x, y); d++) if (!on(x - d, y) || !on(x, y - d)) k = d; else if (!on(x + d, y) || !on(x, y + d)) { k = d; lit = false; }
    if (!k) continue;
    const useRim = !lit && R && k === 1, target = lit ? L : useRim ? R : S, t = lit ? EDGE_LIGHT[k - 1] : useRim ? RIM_BLEND : EDGE_DARK[k - 1], i = (y * w + x) * 4;
    for (let ch = 0; ch < 3; ch++) src[i + ch] += (target[ch] - src[i + ch]) * t;
  }
}
/** Command. Surface pass inside box b: per-pixel grain (deterministic from seed) plus a light-to-shadow gradient from top left to bottom right. */
function surface(l, b, seed, grainAmount, gradient) {
  const L = parseColor(LIGHT_HUE), S = parseColor(SHADOW_HUE), bw = b.x1 - b.x0 + 1, bh = b.y1 - b.y0 + 1;
  for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) {
    const i = (y * l.w + x) * 4;
    if (!l.data[i + 3]) continue;
    const g = (((x - b.x0) / bw + (y - b.y0) / bh) / 2 - 0.4) * 2 * gradient, n = (rnd(x, y, seed) - 0.5) * 2 * grainAmount;
    for (let ch = 0, v; ch < 3; ch++) { v = l.data[i + ch] + ((g > 0 ? S[ch] : L[ch]) - l.data[i + ch]) * Math.abs(g) * (g > 0 ? 1 : 0.5); l.data[i + ch] = v + ((n > 0 ? 255 : 0) - v) * Math.abs(n); }
  }
}
/** Command. One-pixel outline (4-neighbourhood) around the shape inside box b (grown by 1), drawn into transparent pixels. */
function outlineLayer(l, b, c) {
  const addList = [];
  for (let y = b.y0 - 1; y <= b.y1 + 1; y++) for (let x = b.x0 - 1; x <= b.x1 + 1; x++) if (!l.solid(x, y) && (l.solid(x - 1, y) || l.solid(x + 1, y) || l.solid(x, y - 1) || l.solid(x, y + 1))) addList.push([x, y]);
  for (const [x, y] of addList) l.px(x, y, c);
}
/** Command. Alpha-blend layer l (same size) onto a, inside box b grown by 1. */
function stamp(a, l, b) {
  const d = l.data, col = [0, 0, 0, 0];  // one reused colour array: px() reads it and keeps no reference
  for (let y = Math.max(0, b.y0 - 1); y <= Math.min(l.h - 1, b.y1 + 1); y++) for (let x = Math.max(0, b.x0 - 1); x <= Math.min(l.w - 1, b.x1 + 1); x++) {
    const i = (y * l.w + x) * 4;
    if (d[i + 3]) { col[0] = d[i]; col[1] = d[i + 1]; col[2] = d[i + 2]; col[3] = d[i + 3]; a.px(x, y, col); }
  }
  return a;
}
/**
 * Command. Paint one outlined part onto a: shape(layer, mainColour, ramp) fills a fresh layer, then bevel, surface (grain + gradient),
 * detail(layer, ramp) and the outline (the ramp's outline tone) apply to that layer alone, so every part gets its own outline.
 */
function part(a, r, shape, {bevel = 2, rim = null, grainAmount = 0.05, gradient = GRADIENT, seed = 1, detail = null, outline = r.o} = {}) {
  const l = new Layer(a.w, a.h);
  shape(l, r.m, r);
  let b = bbox(l);
  if (!b) return a;
  if (bevel) bevelEdges(l, b, bevel, rim);
  if (grainAmount || gradient) surface(l, b, seed, grainAmount, gradient);
  if (detail) { detail(l, r); b = bbox(l); }
  if (outline) outlineLayer(l, b, outline);
  return stamp(a, l, b);
}
/** Command. Ellipse shaded as a lit sphere in four tones; rampAt is a ramp or (x, y) => ramp (for stripes). */
function litEllipse(l, cx, cy, rx, ry, rampAt) {
  const pick = typeof rampAt === "function" ? rampAt : () => rampAt;
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
    const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry, d2 = nx * nx + ny * ny;
    if (d2 > 1) continue;
    const dot = nx * LIGHT_DIR[0] + ny * LIGHT_DIR[1] + Math.sqrt(1 - d2) * LIGHT_DIR[2], r = pick(x, y);
    l.px(x, y, dot > BANDS[0] ? r.h : dot > BANDS[1] ? r.l : dot > BANDS[2] ? r.m : r.d);
  }
  return l;
}
/** Command. Thick line with round ends, radius r0 at (x0, y0) to r1 at (x1, y1). */
function capsule(l, x0, y0, x1, y1, r0, r1, c) {
  const len = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / len, ny = (x1 - x0) / len;
  l.circle(x0, y0, r0, c).circle(x1, y1, r1, c);
  return l.poly([[x0 + nx * r0, y0 + ny * r0], [x1 + nx * r1, y1 + ny * r1], [x1 - nx * r1, y1 - ny * r1], [x0 - nx * r0, y0 - ny * r0]], c);
}
/** Command. Tapered strand through points (radius r0 at the first point to r1 at the last). */
function strand(l, pts, r0, r1, c) {
  const r = i => r0 + ((r1 - r0) * i) / (pts.length - 1);
  for (let i = 0; i + 1 < pts.length; i++) capsule(l, ...pts[i], ...pts[i + 1], r(i), r(i + 1), c);
  return l;
}
/** Command. Filled ellipse rotated by ang radians. */
function rotEllipse(l, cx, cy, rx, ry, ang, c) {
  const R = Math.ceil(Math.max(rx, ry)) + 1, cos = Math.cos(ang), sin = Math.sin(ang);
  for (let y = Math.floor(cy - R); y <= cy + R; y++) for (let x = Math.floor(cx - R); x <= cx + R; x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy, u = (dx * cos + dy * sin) / rx, v = (dy * cos - dx * sin) / ry;
    if (u * u + v * v <= 1) l.px(x, y, c);
  }
  return l;
}
/** Command. Soft radial glow: alpha strength * (1 - d / r)^2 blended over what is there. */
function glow(l, cx, cy, r, c, strength) {
  const col = [...parseColor(c)];  // reused per pixel, only alpha changes
  for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
    const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / r;
    if (d < 1) { col[3] = Math.round(255 * Math.min(1, strength * (1 - d) * (1 - d))); l.px(x, y, col); }
  }
  return l;
}
/** Command. Flame tongue rising from base (x, y): w wide, h tall, nested tones pal [outer, mid, inner, core]; lean bends the tip sideways. */
function flame(l, x, y, w, h, pal, seed, lean = 0) {
  FLAME_LAYERS.forEach((s, k) => {
    const lw = w * s, lh = h * (0.35 + 0.65 * s), base = y - (1 - s) * w * 0.3;
    for (let j = 0; j <= lh; j++) {
      const t = j / lh, hw = (lw / 2) * (t < 0.3 ? Math.sqrt(1 - ((0.3 - t) / 0.3) ** 2) : ((1 - t) / 0.7) ** 1.2);
      const xc = x + lean * t * t * lh + Math.sin(t * 5 + seed) * w * 0.14 * t, x0 = Math.round(xc - hw), x1 = Math.round(xc + hw);
      if (x1 > x0) l.rect(x0, Math.round(base - j), x1 - x0, 1, pal[k]);
    }
  });
  return l;
}
/** Command. Triangle spike: base centre (bx, by), half width hw, pointing angDeg (0 = right, -90 = up) for len px. */
function spike(l, bx, by, len, angDeg, hw, c) {
  const a = angDeg * DEG, d = [Math.cos(a), Math.sin(a)], n = [-d[1], d[0]];
  return l.poly([[bx + n[0] * hw, by + n[1] * hw], [bx + d[0] * len, by + d[1] * len], [bx - n[0] * hw, by - n[1] * hw]], c);
}
/** Command. Straight line drawn only over pixels that are already opaque (seams and streaks inside a part). */
function lineOn(l, x0, y0, x1, y1, c) {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
  for (let s = 0; s <= n; s++) { const x = Math.round(x0 + ((x1 - x0) * s) / n), y = Math.round(y0 + ((y1 - y0) * s) / n); if (l.solid(x, y)) l.px(x, y, c); }
  return l;
}
/** Command. Elliptical arc from a0 to a1 degrees, drawn only over opaque pixels. */
function arcOn(l, cx, cy, rx, ry, a0, a1, c) {
  const n = Math.ceil(Math.abs(a1 - a0) * DEG * Math.max(rx, ry) * 2) + 1;
  for (let s = 0; s <= n; s++) { const a = (a0 + ((a1 - a0) * s) / n) * DEG; lineOn(l, cx + Math.cos(a) * rx - 0.5, cy + Math.sin(a) * ry - 0.5, cx + Math.cos(a) * rx - 0.5, cy + Math.sin(a) * ry - 0.5, c); }
  return l;
}
/** Command. n jagged crack lines over the opaque pixels of a layer (zigzag around a fixed direction); every third pixel uses the core colour. */
function cracks(l, n, seed, c, core = c, steps = 12) {
  const b = n > 0 && bbox(l);
  if (!b) return l;
  for (let i = 0; i < n; i++) {
    let x = b.x0 + (hash2(i, 1, seed) % (b.x1 - b.x0 + 1)), y = b.y0 + (hash2(i, 2, seed) % (b.y1 - b.y0 + 1)), dir = hash2(i, 3, seed) % 8;
    for (let s = 0; s < steps && l.solid(x, y); s++) {
      l.px(x, y, s % 3 === 1 ? core : c);
      const step = DIRS8[(dir + CRACK_WOBBLE[hash2(i, s, seed + 9) % CRACK_WOBBLE.length]) % 8];
      x += step[0]; y += step[1];
    }
  }
  return l;
}
/** Command. Snow on the top surfaces: the top `depth` (+-1, wavy) opaque pixels of every column run turn into snow tones S. */
function snowCaps(l, depth, seed, S) {
  const b = bbox(l);
  if (!b || depth <= 0) return l;
  for (let x = b.x0; x <= b.x1; x++) for (let y = b.y0; y <= b.y1; y++) {
    if (l.solid(x, y) && !l.solid(x, y - 1)) for (let k = 0, dd = depth + Math.round(Math.sin(x * 0.7 + seed) * 1.2); k < dd && l.solid(x, y + k); k++) l.px(x, y + k, k === 0 ? S.h : k === dd - 1 ? S.d : S.m);
  }
  return l;
}
/** Query (draws a new image). The layer rotated by angDeg about (cx, cy), nearest neighbour. */
function rotated(l, angDeg, cx, cy) {
  const out = new PixelArt(l.w, l.h), cos = Math.cos(-angDeg * DEG), sin = Math.sin(-angDeg * DEG);
  for (let y = 0; y < l.h; y++) for (let x = 0; x < l.w; x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy, p = l.get(Math.floor(cx + dx * cos - dy * sin), Math.floor(cy + dx * sin + dy * cos));
    if (p[3]) out.px(x, y, p);
  }
  return out;
}
/** Command. Small four-point star sparkle: centre plus arms of length k. */
function sparkle(l, x, y, k, c, core = WHITE) {
  for (let i = 1; i <= k; i++) l.px(x + i, y, c).px(x - i, y, c).px(x, y + i, c).px(x, y - i, c);
  return l.px(x, y, core);
}
/** Command. Ice shine: short diagonal light streaks over the opaque pixels. */
function iceStreaks(l, seed, c, n = 4) {
  const b = bbox(l);
  for (let i = 0; b && i < n; i++) {
    const x = b.x0 + (hash2(i, 4, seed) % (b.x1 - b.x0 + 1)), y = b.y0 + (hash2(i, 5, seed) % (b.y1 - b.y0 + 1)), len = 3 + (hash2(i, 6, seed) % 5);
    lineOn(l, x, y, x - len, y + len, c);
  }
  return l;
}

// ---------------------------------------------------------------- 1. Vigil, the Wakeful Eye

const VIGIL = {
  1: {sclera: "#f2e2bc", iris: "#b6c03a", glow: "#ffd468", stud: "#c89236", lid: "#7a4a2a", tendril: "#a86848", vein: null},
  2: {sclera: "#e4e0f4", iris: "#9a7cf2", glow: "#d2c6ff", stud: "#b6b8d0", lid: "#4c3c68", tendril: "#7a5a90", vein: null},
  3: {sclera: "#f2c6a6", iris: "#ff6824", glow: "#ff5a2c", stud: "#c8622a", lid: "#5a2018", tendril: "#a8382a", vein: "#c81c20"},
};
const EYE = {cx: 32, cy: 30, r: 22, iris: 10, lidTop: 16, lidSag: 5, studs: 14, veins: 10};
const VIGIL_HALO = [0.4, 0.6];  // outer halo alpha per pulse frame
const VIGIL_RING = [2, 4];  // px width of the glow ring around the iris per pulse frame
const IRIS_FIBRES = 7;  // radial fibres per radian of the iris
const LID_COVER = -0.4;  // studs with sin(angle) below this sit under the lid
const TENDRILS = [[52, 13, 8], [70, 16, 4], [90, 13, 0], [110, 16, -4], [128, 13, -8]];  // [angle deg (90 = down), length, outward sway] px
/** Query (draws a new image). The eyeball body for phase p and pulse frame f (64 x 64, no pupil). */
function paintVigil(p, f) {
  const P = VIGIL[p], a = canvas("vigil"), {cx, cy, r} = EYE, S = ramp(P.sclera);
  glow(a, cx, cy, r + 10, P.glow, VIGIL_HALO[f]);
  vigilTendrils(a, P);
  part(a, S, l => litEllipse(l, cx, cy, r, r, S), {bevel: 0, grainAmount: 0.03, gradient: 0, seed: 7});
  glow(a, cx - 2, cy - 1, r * 0.8, P.glow, 0.3);
  if (P.vein) vigilVeins(a, P.vein);
  vigilIris(a, P, f);
  vigilStuds(a, P);
  vigilLidArc(a, P);
  return a;
}
/** Command. Drooping optic tendrils under the eyeball, ringed, each with a glowing tip. */
function vigilTendrils(a, P) {
  const {cx, cy, r} = EYE, R = ramp(P.tendril);
  const paths = TENDRILS.map(([ang, len, sway]) => { const [bx, by] = polar(cx, cy, r - 3, ang * DEG); return curve([bx, by], [bx + sway * 0.2, by + len * 0.7], [bx + sway, by + len], 6); });
  part(a, R, (l, c) => paths.forEach(pts => strand(l, pts, 2.2, 0.9, c)), {bevel: 1, seed: 21, detail: l => paths.forEach(pts => pts.slice(2, 6).forEach(([x, y]) => lineOn(l, x - 2, y, x + 2, y, R.d)))});
  for (const pts of paths) { const [x, y] = pts[pts.length - 1].map(Math.round); a.rect(x - 1, y, 2, 2, P.glow).px(x - 1, y, mix(P.glow, WHITE, 0.6)); }
}
/** Command. Red veins wandering from the rim toward the iris (phase 3). */
function vigilVeins(a, c) {
  const {cx, cy, r, iris, veins} = EYE;
  for (let i = 0; i < veins; i++) {
    let ang = (i / veins) * 2 * Math.PI + rnd(i, 0, 5), rad = r - 1, [x, y] = polar(cx, cy, rad, ang);
    while (rad > iris + 3) {
      rad -= 2; ang += (rnd(i, rad, 6) - 0.5) * 0.3;
      const [nx, ny] = polar(cx, cy, rad, ang);
      a.line(Math.round(x), Math.round(y), Math.round(nx), Math.round(ny), rad > r - 8 ? c : mix(c, "#ff8070", 0.3));
      x = nx; y = ny;
    }
  }
}
/** Command. Iris disc with radial fibres and a glowing centre, a pulsing glow ring around it and a catch light. */
function vigilIris(a, P, f) {
  const {cx, cy, iris} = EYE, R = ramp(P.iris), ring = VIGIL_RING[f], outer = iris + 1 + ring;
  for (let y = Math.floor(cy - outer); y <= cy + outer; y++) for (let x = Math.floor(cx - outer); x <= cx + outer; x++) {
    const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
    if (d > iris + 1 && d < outer) a.px(x, y, withAlpha(mix(P.glow, WHITE, 0.3), 0.85 * (1 - (d - iris - 1) / ring)));
    else if (d > iris && d <= iris + 1) a.px(x, y, R.o);
    else if (d <= iris) {
      const t = d / iris, fibre = rnd(Math.round(Math.atan2(y + 0.5 - cy, x + 0.5 - cx) * IRIS_FIBRES), 0, 31) > 0.5;
      a.px(x, y, t > 0.8 ? R.d : t > 0.45 ? (fibre ? R.l : R.m) : mix(R.h, P.glow, 0.5));
    }
  }
  for (const [dx, dy] of [[-6, -5], [-6, -4], [-5, -6], [-4, -7]]) a.px(cx + dx, cy + dy, withAlpha(WHITE, 0.85));
}
/** Command. Ring of small brass lantern studs around the eyeball rim (skipping the ones under the lid). */
function vigilStuds(a, P) {
  const {cx, cy, r, studs} = EYE, spots = [];
  for (let i = 0; i < studs; i++) { const ang = ((i + 0.5) / studs) * 2 * Math.PI; if (Math.sin(ang) >= LID_COVER) spots.push(polar(cx, cy, r, ang).map(Math.round)); }
  part(a, ramp(P.stud), (l, c) => spots.forEach(([x, y]) => l.rect(x - 1, y - 2, 3, 5, c).rect(x - 2, y - 1, 5, 3, c)),
    {bevel: 1, grainAmount: 0, gradient: 0, detail: l => spots.forEach(([x, y]) => l.px(x, y, P.glow).px(x, y - 1, mix(P.glow, WHITE, 0.6)))});
}
/** Command. Heavy half eyelid over the top of the eyeball, with a crease, a thick lip and short lashes. */
function vigilLidArc(a, P) {
  const {cx, cy, r, lidTop, lidSag} = EYE, R = ramp(P.lid), rr = r + 1, edge = x => Math.round(lidTop + lidSag * (1 - ((x + 0.5 - cx) / rr) ** 2));
  part(a, R, l => clearWhere(litEllipse(l, cx, cy, rr, rr, R), (x, y) => y > edge(x)), {bevel: 1, seed: 41, detail: l => {
    for (let x = cx - rr; x <= cx + rr; x++) { lineOn(l, x, edge(x) - 6, x, edge(x) - 6, R.d); lineOn(l, x, edge(x) - 1, x, edge(x) - 1, R.l); lineOn(l, x, edge(x), x, edge(x), R.h); }
  }});
  for (let x = cx - rr + 5; x <= cx + rr - 5; x += 4) { const y = edge(x) + 1; a.line(x, y, x + 1, y + 2, R.o); }
}
/** Query (draws a new image). The 16 x 16 slit pupil with a tiny highlight. */
function paintVigilPupil() {
  const a = canvas("vigil_pupil");
  part(a, ramp("#2a1222"), (l, c) => l.ellipse(8, 8, 2.8, 7.2, c).ellipse(8, 8, 1.4, 6, "#120810"), {bevel: 0, grainAmount: 0, gradient: 0});
  return a.px(7, 4, "#fff4e0").px(7, 5, withAlpha("#fff4e0", 0.6));
}
/** Query (draws a new image). The 64 x 32 closing upper eyelid (phase-change blink): brass-brown skin, creases, lip, lashes. */
function paintVigilLid() {
  const a = canvas("vigil_lid"), R = ramp(VIGIL[1].lid), cx = 32, rx = 29, edge = x => Math.round(24 + 4 * (1 - ((x + 0.5 - cx) / rx) ** 2));
  part(a, R, l => clearWhere(litEllipse(l, cx, 27, rx, 26, R), (x, y) => y > edge(x)), {bevel: 1, seed: 43, detail: l => {
    arcOn(l, cx, 27, 20, 18, 200, 340, R.d); arcOn(l, cx, 27, 13, 12, 210, 330, R.d);
    for (let x = 0; x < a.w; x++) { lineOn(l, x, edge(x) - 1, x, edge(x) - 1, R.l); lineOn(l, x, edge(x), x, edge(x), R.h); }
  }});
  for (let x = cx - rx + 4; x <= cx + rx - 4; x += 3) { const y = edge(x) + 1; a.line(x, y, x + 1, Math.min(31, y + 3), R.o); }
  return a;
}

// ---------------------------------------------------------------- 2. Tunnelmaw, the Burrowing Wyrm

const MAW = {
  1: {chitin: "#8c7d68", glow: "#c45a34", bone: "#e6dcc2", glowSeams: false},
  2: {chitin: "#6a8a48", glow: "#dcff3a", bone: "#eef0c8", glowSeams: true},
  3: {chitin: "#3e3438", glow: "#ff7a24", bone: "#d8cbb8", glowSeams: true},
};
const MAW_HEAD = [[3, 13], [12, 7], [25, 6], [34, 10], [40, 18], [40, 26], [34, 33], [25, 37], [12, 37], [3, 31]];
const MAW_SPINES = [[8, 10, 7], [15, 8, 8], [22, 7, 8], [29, 9, 6]];  // [x, y, length] of the head spines on the top edge
const MAW_JAWS = [  // per frame: [base, control, tip] of the upper and lower near mandible; the far pair is offset up-left
  [[[31, 15], [41, 11], [43, 20]], [[31, 29], [41, 33], [43, 24]]],
  [[[31, 15], [43, 12], [40, 2]], [[31, 29], [43, 32], [40, 42]]],
];
/** Pure function. Seam colour of a Tunnelmaw phase: dark lines, or glow lines in phases 2-3. @example mawSeam(MAW[2]) // "#dcff3a" */
const mawSeam = P => (P.glowSeams ? P.glow : ramp(P.chitin).o);
/** Command. Two mandibles from MAW_JAWS[f], offset by (dx, dy), in ramp R with bone tips. */
function mawMandibles(a, R, f, dx, dy, bone) {
  const jaws = MAW_JAWS[f].map(jaw => curve(...shift(jaw, dx, dy), 6));
  part(a, R, (l, c) => jaws.forEach(pts => strand(l, pts, 3, 0.8, c)), {bevel: 1, seed: 55 + dx, detail: l => jaws.forEach(pts => pts.slice(4).forEach(([x, y]) => l.circle(x, y, 1, bone)))});
}
/** Command. Bone-white spines along a list of [x, y, length], leaning back (up-left). */
function mawSpines(a, P, list) {
  part(a, ramp(P.bone), (l, c) => list.forEach(([x, y, len]) => spike(l, x, y + 2, len + 2, -112, 2.6, c)), {bevel: 1, grainAmount: 0.03, gradient: 0});
}
/** Query (draws a new image). The armoured wedge head, jaws closed (f 0) or wide open (f 1), 44 x 44. */
function paintMawHead(p, f) {
  const P = MAW[p], a = canvas("maw_head"), R = ramp(P.chitin), seam = mawSeam(P);
  mawMandibles(a, ramp(shade(P.chitin, -0.3)), f, -3, f ? -1 : 0, mix(P.bone, P.chitin, 0.4));
  mawSpines(a, P, MAW_SPINES);
  part(a, R, (l, c) => l.poly(MAW_HEAD, c), {seed: 50 + p, rim: P.glowSeams ? mix(P.glow, P.chitin, 0.5) : null, detail: l => {
    arcOn(l, 6, 22, 8, 15, -80, 80, seam); arcOn(l, 16, 22, 8, 16, -80, 80, seam);
    l.ellipse(29, 15, 2.2, 1.6, R.o).px(29, 14, P.glow).px(30, 14, mix(P.glow, WHITE, 0.5));
    if (!f) { lineOn(l, 27, 22, 40, 22, R.o); for (let x = 29; x < 40; x += 2) l.px(x, 21, P.bone).px(x + 1, 23, P.bone); }
    cracks(l, p === 3 ? 4 : 0, 57, P.glow, mix(P.glow, WHITE, 0.5), 8);
  }});
  if (f) mawMouth(a, P);
  mawMandibles(a, R, f, 0, 0, P.bone);
  return a;
}
/** Command. Open mouth: dark gullet with a glow deep inside and rows of teeth top and bottom. */
function mawMouth(a, P) {
  part(a, ramp("#2a0c10"), (l, c) => l.ellipse(37, 22, 5, 9, c), {bevel: 0, grainAmount: 0, gradient: 0, detail: l => {
    glow(l, 36, 22, 6, P.glow, 1.4);
    for (let x = 33; x <= 41; x += 3) { spike(l, x, 13, 4, 90, 1.2, P.bone); spike(l, x, 31, 4, -90, 1.2, P.bone); }
  }});
}
/** Query (draws a new image). One round armoured body segment, 32 x 32: ringed centre plate, light belly plate, spines on top. */
function paintMawBody(p) {
  const P = MAW[p], a = canvas("maw_body"), R = ramp(P.chitin), belly = ramp(mix(P.chitin, P.bone, 0.45)), seam = mawSeam(P);
  mawSpines(a, P, [[10, 7, 6], [16, 6, 7], [22, 7, 6]]);
  part(a, R, l => litEllipse(l, 16, 17, 15, 11, (x, y) => (y > 22 ? belly : R)), {bevel: 0, gradient: 0, seed: 60 + p, detail: l => {
    for (const x of [9, 22]) { lineOn(l, x, 5, x, 29, seam); lineOn(l, x + 1, 5, x + 1, 29, R.l); }
    for (const x of [3, 28]) lineOn(l, x, 10, x, 24, R.d);
    for (let x = 6; x < 28; x += 4) lineOn(l, x, 24, x, 28, belly.d);
    lineOn(l, 2, 23, 30, 23, R.o);
    cracks(l, p === 3 ? 3 : 0, 61, P.glow, mix(P.glow, WHITE, 0.5), 7);
  }});
  return a;
}
/** Query (draws a new image). The tapered tail segment, 26 x 26: joins the body at its right side, ends in a blunt bone spike at the left. */
function paintMawTail(p) {
  const P = MAW[p], a = canvas("maw_tail"), R = ramp(P.chitin);
  mawSpines(a, P, [[17, 6, 4]]);
  part(a, ramp(P.bone), (l, c) => l.poly([[8, 9], [8, 18], [1, 15], [1, 12]], c), {bevel: 1, grainAmount: 0, gradient: 0});
  part(a, R, (l, c) => { litEllipse(l, 19, 13, 6.5, 8.5, R); l.poly([[19, 5], [19, 22], [11, 18], [5, 15], [5, 12], [11, 8]], c); },
    {bevel: 1, seed: 62, detail: l => { arcOn(l, 15, 13, 3, 8, -90, 90, mawSeam(P)); lineOn(l, 6, 17, 22, 19, R.d); }});
  return a;
}

// ---------------------------------------------------------------- 3. Queen Amberwing and her guards

const AMBER = {
  1: {amber: "#f0b02e", black: "#2e2228", fur: "#f2e6c4", eye: "#3a2c48", wax: "#fff0a0", glowEyes: false},
  2: {amber: "#f08a1e", black: "#2a1c22", fur: "#f0d8b0", eye: "#2c1e3a", wax: "#ffe080", glowEyes: false},
  3: {amber: "#e8522a", black: "#24141a", fur: "#e8c4a4", eye: "#ffffff", wax: "#ffd0a0", glowEyes: true},
};
const QUEEN = {abdomen: [36, 52, 25, 17], thorax: [64, 45, 12], head: [84, 42, 11, 10], eye: [89, 40, 4.5, 6.5], root: [61, 35], stripe: 8, curl: 5, tufts: 18};
const QUEEN_FLAP = [-112, -158, 164, -150];  // forewing angle per flap frame (deg, 0 = +x, y down): up, mid, down, mid
const WING = {fore: [34, 7], hind: [24, 5], hindTurn: 22, far: [-4, -3]};  // [length, half width] px; hind wing angle offset; far pair shift
const WING_TINT = "#eef4ff", WING_VEIN = "#6a5440";
const WING_ALPHA = {near: 0.45, far: 0.3, vein: 0.75};
const CROWN_SPIKES = [[76, 6], [80, 9], [84, 12], [88, 9], [92, 6]];  // [x, length] of the wax crown spikes
/** Command. One translucent veined wing from root (rx, ry) at angle angDeg, length len, half width hw. */
function wing(l, rx, ry, angDeg, len, hw, alpha) {
  const ang = angDeg * DEG, [cx, cy] = polar(rx, ry, len / 2, ang), vein = withAlpha(WING_VEIN, WING_ALPHA.vein);
  rotEllipse(l, cx, cy, len / 2, hw, ang, withAlpha(WING_TINT, alpha));
  for (const off of [-0.16, 0, 0.16]) lineOn(l, rx, ry, ...polar(rx, ry, len * 0.95, ang + off), vein);
  lineOn(l, ...polar(rx, ry, len * 0.6, ang - 0.2), ...polar(rx, ry, len * 0.6, ang + 0.2), vein);
}
/** Command. A fore and hind wing pair from a root at a flap angle, as one outlined translucent part. */
function wingPair(a, [rx, ry], angDeg, scale, alpha) {
  const [fl, fw] = WING.fore, [hl, hw] = WING.hind;
  part(a, ramp(WING_VEIN), l => { wing(l, rx - 3, ry + 3, angDeg + WING.hindTurn, hl * scale, hw * scale, alpha); wing(l, rx, ry, angDeg, fl * scale, fw * scale, alpha); },
    {bevel: 0, grainAmount: 0, gradient: 0, outline: withAlpha(WING_VEIN, WING_ALPHA.vein)});
}
/** Pure function. Abdomen stripe picker: (x, y) => ramp of curved alternating amber and black bands counted from the waist. */
function stripeAt(P, [cx, cy, rx, ry], width, curl) {
  const A = ramp(P.amber), B = ramp(P.black);
  return (x, y) => (Math.floor((cx + rx - x - curl * ((y - cy) / ry) ** 2) / width) % 2 ? B : A);
}
/** Query (draws a new image). The queen for phase p and wing frame f (104 x 84): striped abdomen, fur chest, crowned head. */
function paintAmberwing(p, f) {
  const P = AMBER[p], a = canvas("amberwing"), Q = QUEEN, K = ramp(P.black), [ax, ay, arx, ary] = Q.abdomen;
  wingPair(a, add(Q.root, ...WING.far), QUEEN_FLAP[f] - 8, 0.9, WING_ALPHA.far);
  part(a, K, (l, c) => spike(l, 14, 56, 14, 152, 3, c), {bevel: 1, grainAmount: 0});
  part(a, K, (l, c) => [0, 1, 2].forEach(i => strand(l, [[58 + i * 5, 52], [54 + i * 8, 64], [57 + i * 9, 77]], 2, 1.2, c)), {bevel: 1, grainAmount: 0});
  part(a, K, l => litEllipse(l, ax, ay, arx, ary, stripeAt(P, Q.abdomen, Q.stripe, Q.curl)), {bevel: 0, seed: 80, grainAmount: 0.04, gradient: 0});
  queenThorax(a, P);
  queenHead(a, P);
  wingPair(a, Q.root, QUEEN_FLAP[f], 1, WING_ALPHA.near);
  return a;
}
/** Command. The furry cream chest with ragged fur tufts and a fur collar. */
function queenThorax(a, P) {
  const [tx, ty, tr] = QUEEN.thorax, F = ramp(P.fur);
  part(a, F, (l, c) => {
    for (let i = 0; i < QUEEN.tufts; i++) l.circle(...polar(tx, ty, tr + 1, (i / QUEEN.tufts) * 2 * Math.PI), 1.6 + rnd(i, 0, 81), c);
    litEllipse(l, tx, ty, tr, tr, F);
    l.ellipse(75, 44, 4, 7, F.l);
  }, {bevel: 1, seed: 82, grainAmount: 0.12});
}
/** Command. Head: dark round head, big compound eye (glowing white in phase 3), wax crown spikes, antennae and a small mandible. */
function queenHead(a, P) {
  const [hx, hy, hrx, hry] = QUEEN.head, [ex, ey, erx, ery] = QUEEN.eye, K = ramp(P.black), W = ramp(P.wax), E = ramp(P.eye);
  part(a, K, (l, c) => {
    strand(l, curve([88, 33], [94, 21], [102, 24], 6), 1.2, 0.8, c).circle(102, 24, 1.6, c);
    strand(l, curve([84, 32], [88, 19], [96, 17], 6), 1.2, 0.8, c).circle(96, 17, 1.6, c);
    spike(l, 92, 48, 6, 60, 2, c);
  }, {bevel: 0, grainAmount: 0, gradient: 0});
  part(a, K, l => litEllipse(l, hx, hy, hrx, hry, K), {bevel: 0, seed: 83, gradient: 0});
  part(a, W, (l, c) => { capsule(l, 75, 34, 93, 34, 1.6, 1.6, c); for (const [x, len] of CROWN_SPIKES) spike(l, x, 34, len, -90 + (x - 84) * 1.5, 2.2, c); }, {bevel: 1, grainAmount: 0.03, gradient: 0});
  if (P.glowEyes) glow(a, ex, ey, 10, WHITE, 0.6);
  part(a, E, l => litEllipse(l, ex, ey, erx, ery, E), {bevel: 0, grainAmount: 0, gradient: 0, detail: l => {
    for (let y = ey - ery; y < ey + ery; y += 2) for (let x = ex - erx + ((y & 2) ? 1 : 0); x < ex + erx; x += 2) lineOn(l, x, y, x, y, P.glowEyes ? mix(WHITE, "#ffe0c0", 0.5) : E.l);
    l.rect(ex - 2, ey - 4, 2, 2, mix(E.h, WHITE, 0.6));
  }});
}
/** Query (draws a new image). A round armoured wasp-knight guard (40 x 40): kite carapace, helmet, spear, buzzing wings (f 0/1). */
function paintGuard(f) {
  const P = AMBER[1], a = canvas("guard"), K = ramp(P.black), Am = ramp(P.amber), helm = ramp("#4a4652");
  part(a, ramp(WING_VEIN), l => { wing(l, 16, 15, f ? -150 : -112, 17, 5, WING_ALPHA.near); wing(l, 13, 17, f ? -128 : -170, 13, 4, WING_ALPHA.far); },
    {bevel: 0, grainAmount: 0, gradient: 0, outline: withAlpha(WING_VEIN, WING_ALPHA.vein)});
  part(a, K, (l, c) => spike(l, 6, 29, 6, 160, 1.6, c), {bevel: 0, grainAmount: 0});
  part(a, K, l => litEllipse(l, 12, 26, 8, 6, stripeAt(P, [12, 26, 8, 6], 3, 2)), {bevel: 0, gradient: 0, seed: 85});
  part(a, Am, (l, c) => l.poly([[13, 13], [30, 13], [31, 24], [21, 36], [11, 24]], c), {seed: 86, detail: l => {
    lineOn(l, 21, 14, 21, 34, Am.h); l.poly([[18, 20], [24, 20], [25, 24], [21, 28], [17, 24]], K.m); l.px(21, 23, P.wax);
  }});
  part(a, helm, l => litEllipse(l, 27, 9, 6, 6, helm), {bevel: 0, gradient: 0, detail: l => lineOn(l, 26, 9, 32, 9, P.wax)});
  part(a, K, (l, c) => { capsule(l, 28, 21, 33, 17, 1.6, 1.4, c); l.line(25, 3, 23, 0, c).line(29, 3, 31, 0, c); }, {bevel: 0, grainAmount: 0});
  part(a, ramp("#8a6a44"), (l, c) => capsule(l, 15, 33, 36, 12, 0.9, 0.9, c), {bevel: 0, grainAmount: 0});
  return part(a, ramp("#d8dce6"), (l, c) => spike(l, 35, 13, 6, -45, 2, c), {bevel: 1, grainAmount: 0});
}
/** Pure function. Id of the pointy-top hex cell (size px) containing a point, for hex grid lines. @example hexId(0, 0, 6) // 0 */
function hexId(x, y, size) {
  const q = ((Math.sqrt(3) / 3) * x - y / 3) / size, r = ((2 / 3) * y) / size, s = -q - r;
  let rq = Math.round(q), rr = Math.round(r);
  const rs = Math.round(s), dq = Math.abs(rq - q), dr = Math.abs(rr - r), ds = Math.abs(rs - s);
  if (dq > dr && dq > ds) rq = -rr - rs; else if (dr > ds) rr = -rq - rs;
  return rq * 1000 + rr;
}
/** Query (draws a new image). Translucent amber hex shield bubble (48 x 48) with a bright rim and a top-left shine. */
function paintAmberShield() {
  const a = canvas("amber_shield"), c = 24, R = 22, HEX = 6, A = ramp(AMBER[1].amber);
  for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) {
    const d = Math.hypot(x + 0.5 - c, y + 0.5 - c) / R;
    if (d > 1.05) continue;
    if (d > 0.95) { a.px(x, y, withAlpha(A.d, 0.9)); continue; }
    const edge = hexId(x, y, HEX) !== hexId(x + 1, y, HEX) || hexId(x, y, HEX) !== hexId(x, y + 1, HEX);
    a.px(x, y, withAlpha(d > 0.86 ? A.h : edge ? A.l : A.m, 0.14 + 0.5 * d ** 4 + (edge ? 0.22 + 0.2 * d : 0)));
  }
  for (let s = 200; s <= 250; s += 2) { const [x, y] = polar(c, c, R * 0.78, s * DEG); a.px(Math.round(x), Math.round(y), withAlpha(WHITE, 0.8)); }
  return a;
}

// ---------------------------------------------------------------- 4. Rimeheart, the Frozen Colossus

const RIME = {
  1: {ice: "#9cd6ee", snow: "#f2fbff", glow: "#e6ffff", eye: "#7ae8ff", heart: "#bff6ff", snowDepth: 2, cracks: 0, rim: null},
  2: {ice: "#5c9ee2", snow: "#f4faff", glow: "#b6ecff", eye: "#a0f0ff", heart: "#c4f4ff", snowDepth: 4, cracks: 0, rim: "#bdeeff"},
  3: {ice: "#6682c2", snow: "#e8f2ff", glow: "#f0fbff", eye: "#c8f0ff", heart: "#ffffff", snowDepth: 3, cracks: 5, rim: "#e8f8ff"},
};
const RIME_W = SIZES.rimeheart[0];
const RIME_BODY = {
  torso: [[20, 34], [92, 34], [86, 62], [80, 82], [32, 82], [26, 62]], hips: [[30, 76], [82, 76], [80, 92], [32, 92]],
  shoulder: [[8, 34], [32, 28], [38, 46], [12, 54]], upperArm: [[10, 48], [27, 48], [26, 68], [11, 68]],
  foreArm: [[9, 66], [27, 66], [28, 84], [8, 84]], fist: [[3, 82], [30, 82], [31, 101], [2, 101]],
  raisedArm: [[10, 42], [28, 38], [27, 16], [11, 17]], raisedFist: [[4, 1], [31, 1], [31, 20], [4, 20]],
  head: [[57, 12], [79, 12], [81, 32], [55, 32]],
  plateL: [[34, 40], [58, 37], [60, 75], [37, 71]], plateR: [[54, 37], [78, 40], [75, 71], [52, 75]],
  openL: [[27, 38], [37, 40], [39, 73], [29, 70]], openR: [[75, 40], [85, 38], [83, 70], [73, 73]],
  heart: [[56, 39], [66, 51], [62, 71], [50, 71], [46, 51]],
  liftLeg: [[58, 80], [86, 72], [96, 80], [98, 102], [106, 103], [106, 112], [80, 112], [82, 95], [66, 96]],
};
const RIME_STRIDE = [[30, 62], [62, 30]];  // per walk frame: x of the far leg and the near leg
const RIME_SWING = [2, -2];  // px the fists swing per walk frame
const RIME_ICICLES = [[58, 6], [63, 9], [68, 12], [73, 9], [78, 6]];  // [x, length] of the icicle crown
const FAR_SHADE = 0.18;  // far limbs are this much darker
const HEART_SPILL = 0.4;  // alpha of the heart light spilling over the chest plates
/** Pure function. Outline points of one walking leg at x: thigh, shin and a wide foot down to the ground. @example rimeLeg(30)[0] // [30, 86] */
const rimeLeg = x => [[x, 86], [x + 18, 86], [x + 19, 108], [x + 23, 111], [x + 23, 119], [x - 4, 119], [x - 3, 111], [x, 108]];
/** Command. One ice part (poly points or a shape function): ice tones, snow caps, shine streaks, phase-3 light cracks. */
function icePart(a, P, shape, seed, darker = 0) {
  const R = ramp(shade(P.ice, -darker));
  part(a, R, (l, c) => { if (typeof shape === "function") shape(l, c); else l.poly(shape, c); snowCaps(l, P.snowDepth, seed, ramp(P.snow)); },
    {seed, rim: P.rim, gradient: 0.22, detail: l => { iceStreaks(l, seed, R.h); cracks(l, P.cracks, seed, mix(P.glow, P.ice, 0.3), WHITE, 16); }});
}
/** Command. One arm (side -1 far/left, +1 near/right) hanging (dx = swing) or raised overhead. */
function rimeArm(a, P, side, dx, raised, seed) {
  const fix = pts => (side < 0 ? shift(pts, dx) : mirror(shift(pts, dx), RIME_W)), B = RIME_BODY, dark = side < 0 ? FAR_SHADE : 0;
  if (raised) { icePart(a, P, fix(B.raisedArm), seed, dark); icePart(a, P, fix(B.raisedFist), seed + 1, dark); return; }
  icePart(a, P, fix(B.upperArm), seed, dark);
  icePart(a, P, fix(B.foreArm), seed + 1, dark);
  icePart(a, P, (l, c) => { l.poly(fix(B.fist), c); for (let k = 1; k < 4; k++) { const x = fix([[3 + k * 7, 0]])[0][0]; lineOn(l, x, 92, x, 100, ramp(P.ice).d); } }, seed + 2, dark);
}
/** Command. The chest: closed overlapping plates, or plates swung apart around a bright crystal heart lighting a dark cavity. */
function rimeChest(a, P, open) {
  const B = RIME_BODY;
  if (!open) { icePart(a, P, B.plateL, 95); icePart(a, P, B.plateR, 96); return; }
  part(a, ramp("#0e1a3a"), l => { for (let y = 36; y <= 76; y++) for (let x = 40; x <= 72; x++) { const d = Math.hypot((x - 56) / 16, (y - 56) / 19); if (d <= 1) l.px(x, y, mix(mix(P.eye, WHITE, 0.3), "#0e1a3a", Math.max(0, Math.min(1, (d - 0.35) / 0.6)))); } },
    {bevel: 1, grainAmount: 0.05, gradient: 0, seed: 97});
  glow(a, 56, 55, 30, P.eye, 1.4);
  part(a, ramp(P.heart), (l, c) => l.poly(B.heart, c), {bevel: 1, grainAmount: 0, gradient: 0, outline: ramp(P.ice).o, detail: l => {
    l.poly([[56, 39], [46, 51], [50, 71], [56, 51]], mix(P.heart, WHITE, 0.5));
    l.poly([[56, 39], [66, 51], [62, 71], [56, 51]], mix(P.heart, "#5aa8e0", 0.35));
    l.poly([[56, 45], [61, 52], [56, 63], [51, 52]], WHITE);
    sparkle(l, 53, 47, 2, WHITE);
  }});
  icePart(a, P, B.openL, 98, 0.2); icePart(a, P, B.openR, 99, 0.2);
}
/** Command. Small blocky head: icicle crown, dark brow sockets and glowing pale eyes looking right. */
function rimeHead(a, P) {
  const R = ramp(P.ice);
  icePart(a, P, (l, c) => { for (const [x, len] of RIME_ICICLES) spike(l, x, 14, len + 2, -90 + (x - 68) * 2, 2.6, R.l); }, 93);
  icePart(a, P, (l, c) => { l.poly(RIME_BODY.head, c); }, 94);
  glow(a, 73, 22, 11, P.eye, 0.7);
  part(a, ramp("#1a2a4a"), (l, c) => l.poly([[66, 19], [72, 20], [72, 24], [66, 23]], c).poly([[74, 20], [80, 19], [80, 23], [74, 24]], c), {bevel: 0, grainAmount: 0, gradient: 0, outline: null, detail: l => {
    l.rect(67, 21, 4, 2, P.eye).rect(75, 21, 4, 2, P.eye).px(68, 21, WHITE).px(76, 21, WHITE);
  }});
}
/**
 * Query (draws a new image). Rimeheart, 112 x 120, feet at the bottom centre: state "closed" / "open" chest, f walk frame;
 * stomp = one leg lifted high and both arms raised (chest closed).
 */
function paintRimeheart(p, state, f, stomp = false) {
  const P = RIME[p], a = canvas("rimeheart"), B = RIME_BODY, [far, near] = RIME_STRIDE[f], swing = stomp ? 0 : RIME_SWING[f], open = state === "open" && !stomp;
  icePart(a, P, rimeLeg(stomp ? 36 : far), 90, FAR_SHADE);
  if (!stomp) icePart(a, P, rimeLeg(near), 91);
  icePart(a, P, B.hips, 88);
  rimeArm(a, P, -1, swing, stomp, 80);
  icePart(a, P, (l, c) => { l.poly(B.torso, c); for (const y of [50, 66]) lineOn(l, 22, y, 90, y + 2, ramp(P.ice).d); }, 87);
  rimeChest(a, P, open);
  rimeHead(a, P);
  rimeArm(a, P, 1, -swing, stomp, 84);
  if (stomp) icePart(a, P, (l, c) => { l.poly(B.liftLeg, c); lineOn(l, 84, 82, 96, 86, ramp(P.ice).d); lineOn(l, 82, 104, 98, 104, ramp(P.ice).d); }, 89);
  icePart(a, P, B.shoulder, 86); icePart(a, P, mirror(B.shoulder, RIME_W), 85);
  if (open) glow(a, 56, 56, 32, P.eye, HEART_SPILL);
  return a;
}
/** Query (draws a new image). Tall jagged ice wall slab, 24 x 120, bottom pivot. */
function paintRimeWall() {
  const a = canvas("rime_wall"), P = RIME[1], R = ramp(P.ice);
  icePart(a, P, (l, c) => {
    l.poly([[2, 120], [1, 70], [3, 40], [1, 18], [5, 6], [9, 12], [12, 0], [16, 9], [20, 4], [22, 22], [21, 50], [23, 80], [22, 120]], c);
    for (const y of [34, 62, 90]) { lineOn(l, 1, y, 12, y + 3, R.d); lineOn(l, 12, y + 3, 23, y - 1, R.d); }
  }, 120);
  return a;
}
/** Query (draws a new image). A falling icicle pointing DOWN, 12 x 28 (registered as proj:ice_spike). */
function paintIceSpike() {
  const a = canvas("ice_spike"), R = ramp(RIME[1].ice);
  part(a, R, (l, c) => l.poly([[1, 1], [11, 1], [10, 6], [6, 28], [2, 6]], c), {bevel: 1, grainAmount: 0.03, gradient: 0, detail: l => {
    lineOn(l, 4, 2, 6, 24, R.h); lineOn(l, 8, 3, 7, 18, R.d); l.rect(1, 1, 10, 2, RIME[1].snow);
  }});
  return a;
}

// ---------------------------------------------------------------- 5. Gearwright

const GEAR = {
  1: {brass: "#d8a646", iron: "#5c5c6c", lens: "#6ae6ff", hot: null},
  2: {brass: "#b08436", iron: "#40404e", lens: "#ff8a2a", hot: null},
  3: {brass: "#b4643a", iron: "#3c3034", lens: "#fff6d8", hot: "#ff3a1a"},
};
const CORE = {c: 44, outer: 43, root: 37, teeth: 16, plate: 30, bezel: 16, lens: 13, rivets: 12, seams: 6, hotCracks: 9};
const LENS_HALO = [0.5, 0.8];  // lens glow alpha per pulse frame
const LENS_CORE = [0.3, 0.42];  // fraction of the lens radius that is white-hot, per pulse frame
const STEEL = "#b8c0cc", HOT_CORE = "#ffd0a0", BREECH = ["#ff8a2a", "#ffd27a"];
/** Command. n gear teeth between radii r0 and r1 around (cx, cy). */
function gearTeeth(l, cx, cy, r0, r1, n, c, base = 3.6, tip = 2.4) {
  for (let i = 0; i < n; i++) {
    const t = (i / n) * 2 * Math.PI, wb = base / r0, wt = tip / r1;
    l.poly([polar(cx, cy, r0, t - wb), polar(cx, cy, r1, t - wt), polar(cx, cy, r1, t + wt), polar(cx, cy, r0, t + wb)], c);
  }
  return l;
}
/** Command. Rivets (2 px dots with a highlight) at n angles on radius r. */
function rivets(l, cx, cy, r, n, R, offset = 0) {
  for (let i = 0; i < n; i++) { const [x, y] = polar(cx, cy, r, ((i + offset) / n) * 2 * Math.PI).map(Math.round); lineOn(l, x, y, x + 1, y, R.o); lineOn(l, x, y - 1, x + 1, y - 1, R.h); }
}
/** Query (draws a new image). The round brass-and-iron core (88 x 88): gear ring, riveted plates, vents, glowing lens (f = pulse). */
function paintGearCore(p, f) {
  const P = GEAR[p], a = canvas("gear_core"), {c} = CORE, I = ramp(P.iron), B = ramp(P.brass), hot = l => P.hot && cracks(l, CORE.hotCracks, 74, P.hot, HOT_CORE, 16);
  part(a, I, (l, col) => gearTeeth(l, c, c, CORE.root - 3, CORE.outer, CORE.teeth, col), {bevel: 1, seed: 70});
  part(a, B, l => litEllipse(l, c, c, CORE.root, CORE.root, B), {bevel: 0, gradient: 0, seed: 71, detail: l => { rivets(l, c, c, CORE.root - 3, CORE.rivets, B, 0.5); hot(l); }});
  part(a, I, l => litEllipse(l, c, c, CORE.plate, CORE.plate, I), {bevel: 0, gradient: 0, seed: 72, detail: l => {
    for (let i = 0; i < CORE.seams; i++) { const t = ((i + 0.5) / CORE.seams) * 2 * Math.PI; lineOn(l, ...polar(c, c, CORE.bezel, t), ...polar(c, c, CORE.plate, t), I.o); }
    rivets(l, c, c, CORE.plate - 4, CORE.seams * 2, I);
    for (const vx of [36, 48]) { l.rect(vx, 16, 5, 5, I.o); for (let k = 0; k < 2; k++) l.rect(vx, 17 + k * 2, 5, 1, I.l); }
    hot(l);
  }});
  if (P.hot) glow(a, c, c, CORE.outer, P.hot, 0.25);
  gearLens(a, P, f);
  return a;
}
/** Command. The big glass lens: brass bezel with bolts, radial glow, white-hot core, reflection crescent and a halo pulse. */
function gearLens(a, P, f) {
  const {c, bezel, lens} = CORE, B = ramp(P.brass);
  part(a, B, l => litEllipse(l, c, c, bezel, bezel, B), {bevel: 0, grainAmount: 0.03, gradient: 0, detail: l => rivets(l, c, c, bezel - 1.5, 8, B)});
  glow(a, c, c, lens + 10, P.lens, LENS_HALO[f]);
  for (let y = c - lens - 1; y <= c + lens + 1; y++) for (let x = c - lens - 1; x <= c + lens + 1; x++) {
    const t = Math.hypot(x + 0.5 - c, y + 0.5 - c) / lens;
    if (t <= 1.08) a.px(x, y, t > 1 ? B.o : t < LENS_CORE[f] ? mix(P.lens, WHITE, 0.8) : t < 0.66 ? mix(P.lens, WHITE, 0.25) : mix(P.lens, "#101020", (t - 0.66) * 1.4));
  }
  for (let s = 205; s <= 245; s += 3) for (const r of [lens - 3, lens - 4]) { const [x, y] = polar(c, c, r, s * DEG); a.px(Math.floor(x), Math.floor(y), withAlpha(WHITE, 0.75)); }
}
/** Query (draws a new image). Piston arm segment pointing right, 44 x 16, pivot at the left joint (2, 8). */
function paintGearArm() {
  const a = canvas("gear_arm"), P = GEAR[1], I = ramp(P.iron), B = ramp(P.brass), S = ramp(STEEL);
  part(a, S, (l, c) => l.rect(28, 5, 12, 6, c), {bevel: 1, grainAmount: 0, detail: l => lineOn(l, 28, 6, 39, 6, S.h)});
  part(a, I, (l, c) => l.rect(7, 3, 23, 10, c), {seed: 76, detail: l => { for (const x of [12, 24]) l.rect(x, 3, 2, 10, B.m); lineOn(l, 7, 4, 29, 4, I.h); }});
  part(a, B, l => litEllipse(l, 6, 8, 5, 5, B), {bevel: 0, gradient: 0, detail: l => l.rect(5, 7, 2, 2, B.o)});
  return part(a, B, l => litEllipse(l, 39, 8, 4, 4, B), {bevel: 0, gradient: 0, detail: l => l.px(39, 8, B.o)});
}
/** Query (draws a new image). Big circular saw blade with hooked teeth, cut-out holes and a brass hub, 48 x 48 (centre pivot). */
function paintGearSaw() {
  const a = canvas("gear_saw"), S = ramp(STEEL), B = ramp(GEAR[1].brass), c = 24, holes = [0, 1, 2, 3].map(k => polar(c, c, 12.5, (k / 4 + 0.125) * 2 * Math.PI));
  part(a, S, (l, col) => {
    for (let i = 0; i < 20; i++) { const t = (i / 20) * 2 * Math.PI; l.poly([polar(c, c, 18, t), polar(c, c, 23.5, t + 0.06), polar(c, c, 18, t + 0.3)], col); }
    litEllipse(l, c, c, 19, 19, S);
    for (let i = 0; i < 12; i++) { const t = (i / 12) * 2 * Math.PI; lineOn(l, ...polar(c, c, 9, t), ...polar(c, c, 18, t), i % 2 ? S.h : S.d); }
    clearWhere(l, (x, y) => holes.some(([hx, hy]) => Math.hypot(x + 0.5 - hx, y + 0.5 - hy) < 2.6));
  }, {bevel: 1, grainAmount: 0.03, gradient: 0, seed: 77});
  return part(a, B, l => litEllipse(l, c, c, 6.5, 6.5, B), {bevel: 0, gradient: 0, detail: l => { rivets(l, c, c, 3.5, 4, B, 0.125); l.rect(c - 1, c - 1, 2, 2, B.o); }});
}
/** Query (draws a new image). Cannon barrel pointing right with a muzzle ring and a glowing breech, 48 x 26, pivot (2, 13). */
function paintGearCannon() {
  const a = canvas("gear_cannon"), P = GEAR[1], I = ramp(P.iron), B = ramp(P.brass);
  part(a, I, (l, c) => l.poly([[14, 6], [42, 8], [42, 18], [14, 20]], c), {seed: 78, detail: l => { for (const x of [22, 32]) l.rect(x, 6, 2, 14, B.m); lineOn(l, 14, 8, 41, 10, I.h); }});
  part(a, B, (l, c) => l.rect(40, 4, 7, 18, c), {seed: 79, detail: l => lineOn(l, 46, 8, 46, 17, B.o)});
  part(a, I, (l, c) => { litEllipse(l, 11, 13, 9, 11, I); l.rect(2, 4, 8, 18, c); }, {bevel: 1, seed: 73, detail: l => {
    for (let k = 0; k < 3; k++) l.rect(6 + k * 4, 8, 2, 10, BREECH[0]).rect(6 + k * 4, 10, 2, 6, BREECH[1]);
  }});
  glow(a, 10, 13, 12, BREECH[0], 0.5);
  return a;
}
/** Query (draws a new image). Targeting reticle, 32 x 32: thin red circle, four ticks and a centre dot; transparent elsewhere. */
function paintGearReticle() {
  const a = canvas("gear_reticle"), RED = "#ff3a3a", c = 16;
  for (let s = 0; s < 360; s += 2) { const [x, y] = polar(c, c, 11, s * DEG); a.px(Math.floor(x), Math.floor(y), RED); }
  for (let k = 8; k <= 15; k++) if (k < 10 || k > 12) a.px(c + k - 1, c, RED).px(c - k, c, RED).px(c, c + k - 1, RED).px(c, c - k, RED);
  return a.rect(c - 1, c - 1, 2, 2, "#ffd0d0");
}
/** Query (draws a new image). Floor steam vent grate, 24 x 16, bottom-centre pivot. */
function paintSteamVent() {
  const a = canvas("steam_vent"), I = ramp(GEAR[1].iron);
  part(a, I, (l, c) => l.rect(1, 6, 22, 10, c).rect(0, 4, 24, 3, I.l), {seed: 76, detail: l => {
    for (let x = 4; x < 21; x += 4) { l.rect(x, 8, 2, 6, "#1c1418"); l.px(x, 13, "#c8602a").px(x + 1, 12, "#ff9a4a"); }
    for (const x of [2, 21]) l.px(x, 14, I.h);
  }});
  return a;
}

// ---------------------------------------------------------------- 6. Pyrrhos, Warden of the Cinderdeep

const PYR = {
  1: {armor: "#2e2a34", ember: "#ff8a2a", core: "#ffd27a", flame: ["#a8281a", "#ff6a1a", "#ffb03a", "#fff0b0"], blaze: 1, smoke: 0},
  2: {armor: "#2e2a34", ember: "#ffe6a0", core: "#ffffff", flame: ["#d8401a", "#ff9a2a", "#ffe070", "#ffffff"], blaze: 1.35, smoke: 0},
  3: {armor: "#5a1c1e", ember: "#ffb040", core: "#fff0c0", flame: ["#7a1010", "#e8301a", "#ff8a2a", "#ffe0a0"], blaze: 2, smoke: 6},
};
const HORN = "#d6c8aa", BLADE = "#4a4452", GRIP = "#3a2a24", SMOKE = "#140c10";
/** Pose joints in sprite px: hip, neck, head; kB/fB back knee/foot, kF/fF front; eB/hB far elbow/hand, eF/hF near; sword [gx, gy, angDeg, len]. */
const PYR_POSES = {
  stand_0: {hip: [50, 80], neck: [52, 44], head: [55, 32], kB: [44, 99], fB: [40, 116], kF: [60, 99], fF: [64, 116], eB: [46, 64], hB: [68, 77], eF: [68, 62], hF: [71, 72], sword: [70, 74, -72, 56], front: true},
  stand_1: {hip: [50, 80], neck: [52, 45], head: [55, 33], kB: [44, 99], fB: [40, 116], kF: [60, 99], fF: [64, 116], eB: [46, 65], hB: [68, 78], eF: [68, 63], hF: [71, 73], sword: [70, 75, -72, 56], front: true},
  walk_0: {hip: [50, 81], neck: [53, 45], head: [56, 33], kB: [40, 100], fB: [32, 116], kF: [64, 98], fF: [72, 116], eB: [46, 65], hB: [70, 77], eF: [69, 62], hF: [73, 72], sword: [72, 74, -64, 56], front: true},
  walk_1: {hip: [50, 79], neck: [52, 43], head: [55, 31], kB: [50, 99], fB: [46, 116], kF: [58, 95], fF: [58, 112], eB: [46, 63], hB: [68, 75], eF: [68, 61], hF: [71, 70], sword: [70, 72, -76, 56], front: true},
  leap: {hip: [48, 72], neck: [60, 44], head: [65, 33], kB: [38, 86], fB: [24, 96], kF: [70, 74], fF: [64, 92], eB: [42, 60], hB: [38, 67], eF: [56, 62], hF: [42, 66], sword: [40, 66, 160, 46], front: false},
  slam: {hip: [46, 96], neck: [60, 66], head: [66, 55], kB: [32, 110], fB: [20, 116], kF: [68, 102], fF: [76, 116], eB: [56, 80], hB: [78, 88], eF: [74, 76], hF: [80, 84], sword: [80, 86, 82, 50], front: true},
  swing_a: {hip: [50, 80], neck: [50, 44], head: [52, 32], kB: [42, 99], fB: [36, 116], kF: [60, 98], fF: [68, 116], eB: [36, 40], hB: [40, 31], eF: [60, 36], hF: [44, 30], sword: [42, 30, 196, 46], front: false},
  swing_b: {hip: [50, 82], neck: [58, 48], head: [63, 37], kB: [38, 100], fB: [28, 116], kF: [66, 98], fF: [74, 116], eB: [52, 72], hB: [62, 83], eF: [70, 70], hF: [66, 84], sword: [64, 84, 26, 44], front: true},
  shield: {hip: [50, 80], neck: [52, 44], head: [55, 32], kB: [42, 99], fB: [38, 116], kF: [60, 99], fF: [64, 116], eB: [42, 62], hB: [66, 56], eF: [64, 64], hF: [44, 58], sword: [84, 70, 90, 52], front: true, cloak: true},
};
const PYR_POSE_KEYS = Object.keys(PYR_POSES);
/** Pure function. Ember-lit rim colour of a Pyrrhos phase (the lower-right edge glows). @example pyrRim(PYR[1]) // an orange-grey */
const pyrRim = P => mix(P.ember, P.armor, 0.35);
/** Command. One limb (thigh + shin or upper arm + forearm) with a round joint guard and an ember crack. */
function pyrLimb(a, P, R, from, joint, end, r0, r1, seed) {
  part(a, R, (l, c) => { capsule(l, ...from, ...joint, r0, r0 * 0.85, c); capsule(l, ...joint, ...end, r1, r1 * 0.85, c); },
    {seed, rim: pyrRim(P), detail: l => { l.circle(...joint, r1 * 0.8, R.d).circle(joint[0] - 0.5, joint[1] - 0.5, r1 * 0.55, R.m).px(Math.round(joint[0] - 2), Math.round(joint[1] - 2), R.h); cracks(l, 1, seed, P.ember, P.core, 7); }});
}
/** Command. Armoured boot under a foot, toe pointing right. */
function pyrBoot(a, R, [fx, fy], seed) {
  part(a, R, (l, c) => l.poly([[fx - 6, fy - 7], [fx + 5, fy - 6], [fx + 10, fy - 1], [fx + 10, fy + 3], [fx - 6, fy + 3]], c), {seed});
}
/** Command. Huge layered shoulder guard centred near shoulder s. */
function pyrPauldron(a, P, R, s, seed) {
  part(a, R, l => litEllipse(l, s[0], s[1] - 1, 11, 8, R), {bevel: 0, seed, rim: pyrRim(P), detail: l => {
    arcOn(l, s[0], s[1] + 3, 10, 6, 10, 170, R.o); arcOn(l, s[0], s[1] + 6, 9, 5, 20, 160, R.o); spike(l, s[0] - 2, s[1] - 7, 5, -110, 2, R.l);
    cracks(l, 1, seed, P.ember, P.core, 6);
  }});
}
/** Command. Chest plate, belt with glowing buckle and the fauld skirt, from neck N to hip H. */
function pyrTorso(a, P, R, N, H, seed) {
  part(a, R, (l, c) => l.poly([[H[0] - 11, H[1] - 4], [H[0] + 10, H[1] - 4], [H[0] + 13, H[1] + 10], [H[0] - 13, H[1] + 10]], c),
    {seed: seed + 1, detail: l => { for (const dx of [-5, 1, 7]) lineOn(l, H[0] + dx, H[1] - 2, H[0] + dx * 1.3, H[1] + 10, R.o); }});
  part(a, R, (l, c) => l.poly([[N[0] - 14, N[1] + 1], [N[0] + 12, N[1] + 1], [H[0] + 10, H[1] - 8], [H[0] + 8, H[1] - 2], [H[0] - 9, H[1] - 2], [H[0] - 11, H[1] - 8]], c),
    {seed, rim: pyrRim(P), detail: l => {
      lineOn(l, N[0], N[1] + 3, H[0], H[1] - 9, R.h);
      arcOn(l, (N[0] + H[0]) / 2, N[1] + 8, 10, 7, 20, 160, R.o);
      for (let k = 0; k < 2; k++) lineOn(l, H[0] - 11, H[1] - 7 + k, H[0] + 10, H[1] - 7 + k, R.o);
      l.rect(H[0] - 1, H[1] - 8, 3, 3, P.ember).px(H[0], H[1] - 7, P.core);
      cracks(l, 3, seed, P.ember, P.core, 10);
    }});
}
/** Command. Horned burning helm at head centre H: visor slit glow, pale bull horns, flame plume. */
function pyrHelm(a, P, R, [x, y], seed) {
  flame(a, x, y - 6, 9, 15 * P.blaze, P.flame, seed, -0.2);
  part(a, ramp(HORN), (l, c) => { strand(l, curve([x - 5, y - 4], [x - 15, y - 5], [x - 13, y - 18], 7), 2.6, 0.7, c); strand(l, curve([x + 4, y - 4], [x + 14, y - 5], [x + 12, y - 18], 7), 2.6, 0.7, c); },
    {bevel: 1, grainAmount: 0.03});
  part(a, R, (l, c) => l.poly([[x - 7, y - 7], [x + 6, y - 8], [x + 8, y - 1], [x + 7, y + 7], [x - 6, y + 8], [x - 8, y + 1]], c), {seed, rim: pyrRim(P), detail: l => {
    lineOn(l, x - 1, y, x + 8, y - 1, P.ember); lineOn(l, x + 2, y, x + 6, y - 1, P.core); lineOn(l, x + 2, y + 3, x + 2, y + 7, R.o);
  }});
  glow(a, x + 4, y, 7, P.ember, 0.55);
}
/** Command. The flame greatsword from grip (gx, gy) at angDeg, len px: flames rising from the upper edge, glowing edges, crossguard, pommel. */
function pyrSword(a, P, [gx, gy, angDeg, len], seed) {
  const ang = angDeg * DEG, d = [Math.cos(ang), Math.sin(ang)], n = [-d[1], d[0]];
  const at = (t, o) => [gx + d[0] * t + n[0] * o, gy + d[1] * t + n[1] * o], up = n[1] <= 0 ? 1 : -1;
  glow(a, ...at(len / 2, 0), len / 2, P.ember, 0.3);
  for (let t = 8; t < len - 2; t += 3) flame(a, ...at(t, up * 3).map(Math.round), 6, (7 + rnd(t, 1, seed) * 10) * P.blaze, P.flame, seed + t, (rnd(t, 2, seed) - 0.5) * 0.4);
  part(a, ramp(GRIP), (l, c) => capsule(l, ...at(-9, 0), ...at(0, 0), 1.6, 1.6, c), {bevel: 0, grainAmount: 0});
  part(a, ramp(BLADE), (l, c) => l.poly([at(5, 3.5), at(len - 7, 2.8), at(len, 0), at(len - 7, -2.8), at(5, -3.5)], c), {bevel: 1, seed, detail: l => {
    lineOn(l, ...at(6, 2.6), ...at(len - 3, 0.8), P.ember); lineOn(l, ...at(6, -2.6), ...at(len - 3, -0.8), P.ember); lineOn(l, ...at(7, 0), ...at(len - 6, 0), P.core);
  }});
  part(a, ramp(P.armor), (l, c) => { capsule(l, ...at(4, 7), ...at(4, -7), 1.8, 1.8, c); l.circle(...at(-10, 0), 2.2, c); }, {bevel: 1, grainAmount: 0, detail: l => {
    l.circle(...at(4, 0), 1.2, P.ember); l.circle(...at(-10, 0), 1, P.ember);
  }});
}
/** Command. Fire behind the body: the flame mane (bigger per phase), black smoke in phase 3, and the flaring flame cloak in the shield pose. */
function pyrBackFire(a, P, pose, seed) {
  const N = pose.neck, H = pose.head, tongues = Math.round(5 * P.blaze);
  for (let i = 0; i < P.smoke; i++) glow(a, H[0] - 14 + i * 6, 10 + rnd(i, 2, seed) * 10, 9, SMOKE, 0.8);
  for (let i = 0; i < tongues; i++) {
    const x = N[0] - 16 + (i / Math.max(1, tongues - 1)) * 24, y = N[1] + 4 - Math.abs(x - N[0] + 4) * 0.2, h = Math.min(y - 1, (12 + rnd(i, 1, seed) * 12) * P.blaze);
    flame(a, Math.round(x), Math.round(y), 9, h, P.flame, seed + i, -0.25);
  }
  for (let i = 0; pose.cloak && i < 9; i++) for (const side of [-1, 1]) {
    const y = N[1] + 6 + i * 7, x = N[0] + side * (16 + i * 1.6);
    flame(a, Math.round(x), y, 10, Math.min(y - 1, 22 + rnd(i, side, seed) * 16), P.flame, seed + i * 3 + side, side * 0.35);
  }
}
/** Query (draws a new image). Pyrrhos in a pose (104 x 120, feet at the bottom centre) for phase p. */
function paintPyrrhos(p, poseKey) {
  const P = PYR[p], pose = PYR_POSES[poseKey], a = canvas("pyrrhos"), R = ramp(P.armor), Rf = ramp(shade(P.armor, -0.3));
  const seed = 200 + PYR_POSE_KEYS.indexOf(poseKey) * 17 + p, N = pose.neck, sB = add(N, -12, 4), sF = add(N, 10, 4);
  pyrBackFire(a, P, pose, seed);
  if (!pose.front) pyrSword(a, P, pose.sword, seed);
  pyrPauldron(a, P, Rf, sB, seed + 1);
  pyrLimb(a, P, Rf, sB, pose.eB, pose.hB, 5, 4.4, seed + 2);
  pyrLimb(a, P, Rf, add(pose.hip, -4, 0), pose.kB, pose.fB, 6.5, 5.5, seed + 3); pyrBoot(a, Rf, pose.fB, seed + 3);
  pyrLimb(a, P, R, add(pose.hip, 4, 0), pose.kF, pose.fF, 6.5, 5.5, seed + 4); pyrBoot(a, R, pose.fF, seed + 4);
  pyrTorso(a, P, R, N, pose.hip, seed + 5);
  part(a, R, (l, c) => capsule(l, ...N, ...add(pose.head, 0, 6), 5, 4, c), {bevel: 1, seed});
  pyrHelm(a, P, R, pose.head, seed + 6);
  if (pose.front) pyrSword(a, P, pose.sword, seed);
  if (poseKey === "slam") { glow(a, 86, 117, 16, P.ember, 0.9); crackLine(a, 66, 106, 119, P); }
  pyrLimb(a, P, R, sF, pose.eF, pose.hF, 5, 4.4, seed + 7);
  part(a, R, (l, c) => l.circle(...pose.hF, 3.6, c), {bevel: 1, seed});
  pyrPauldron(a, P, R, sF, seed + 8);
  return a;
}
/** Command. A jagged glowing crack line from x0 to x1 at height y (bright centre, orange around). */
function crackLine(a, x0, x1, y, P) {
  for (let x = x0; x <= x1; x++) { const yy = y + Math.round((rnd(x >> 1, 0, 300) - 0.5) * 2); a.px(x, yy - 1, withAlpha(P.flame[1], 0.7)).px(x, yy + 1, withAlpha(P.flame[1], 0.7)).px(x, yy, P.core); }
}
/** Query (draws a new image). Translucent flame-shield bubble, 128 x 128: swirling fire ring, bright rim, dark see-through centre. */
function paintPyrrhosShield() {
  const a = canvas("pyrrhos_shield"), c = 64, R = 58, F = PYR[1].flame;
  for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) {
    const dx = x + 0.5 - c, dy = y + 0.5 - c, d = Math.hypot(dx, dy) / R, ang = Math.atan2(dy, dx);
    if (d > 1.1) continue;
    const swirl = 0.5 + 0.5 * Math.sin(ang * 7 + d * 14) * Math.sin(ang * 3 - d * 9), heat = Math.max(0, 1 - Math.abs(d - 0.93) * 7) * (0.55 + 0.45 * swirl);
    if (d < 0.8) { a.px(x, y, withAlpha("#3a0c08", 0.14 + 0.2 * d * swirl)); continue; }
    a.px(x, y, withAlpha(heat > 0.8 ? F[3] : heat > 0.55 ? F[2] : heat > 0.3 ? F[1] : F[0], Math.min(1, heat * 1.3 + (d < 1 ? 0.12 : 0))));
  }
  return a;
}
/** Query (draws a new image). Glowing floor crack seen from the side, 32 x 8. */
function paintCrack() {
  const a = canvas("crack"), P = PYR[1];
  for (let x = 0; x < a.w; x++) {
    const edge = Math.min(x, a.w - 1 - x), yy = 4 + Math.round((rnd(x >> 1, 0, 310) - 0.5) * 3), spread = edge > 3 ? 2 : 1;
    for (let k = -spread; k <= spread; k++) a.px(x, yy + k, withAlpha(Math.abs(k) === 2 ? P.flame[0] : P.flame[1], Math.abs(k) === 2 ? 0.6 : 0.95));
    a.px(x, yy, edge > 1 ? P.core : P.flame[2]);
  }
  return a;
}
/** Query (draws a new image). Column of fire for a lava geyser, 20 x 64, bottom-centre pivot, flame tongues. */
function paintGeyser() {
  const a = canvas("geyser"), F = PYR[2].flame;
  glow(a, 10, 50, 14, F[1], 0.5);
  flame(a, 10, 64, 18, 64, F, 3);
  for (const [x, y, h, lean] of [[5, 40, 18, -0.3], [15, 34, 20, 0.3], [9, 20, 20, 0.1], [12, 50, 14, 0.2]]) flame(a, x, y, 7, h, F, x + y, lean);
  return a;
}

// ---------------------------------------------------------------- 7. The Hollow Sovereign

const SOV = {
  1: {metal: "#c6bee2", gem: "#a878ff", cloak: "#4a2c6c", glow: null, star: "#fff8e0", unmasked: false},
  2: {metal: "#dcd2f6", gem: "#c090ff", cloak: "#56307e", glow: "#b080ff", star: "#ffffff", unmasked: false},
  3: {metal: "#bdb2d8", gem: "#ff70d0", cloak: "#3a2052", glow: "#d090ff", star: "#ffffff", unmasked: true},
};
const HOLLOW = "#0a0616", GLOVE = "#e6e2f6", CUFF = "#3a2458", HAND_GLOW = "#9a70ff";
const SOV_CROWN = {cx: 56, band: [32, 27, 48, 8], bend: 3, spikes: [10, 15, 12, 21, 12, 15, 10], tilt: -11, pivot: [56, 30]};
const SOV_HOOD = {cx: 56, cy: 57, rx: 20, ry: 17, opening: [56, 60, 10, 12]};
const STAR_DENSITY = 0.07;  // fraction of hollow pixels that hold a star
/** Command. Empty cloak: hood dome (optional), body widening from the shoulders to a wavy hem, with folds and a dark lining at the hem. */
function cloakBody(a, P, cx, top, bottom, topHalf, botHalf, hood, seed) {
  const R = ramp(P.cloak), hem = x => bottom - 3 + 3 * Math.sin(x * 0.42 + seed), mid = (top + bottom) / 2;
  part(a, R, (l, c) => {
    l.poly([[cx - topHalf, top], [cx + topHalf, top], [cx + botHalf * 0.8, mid], [cx + botHalf, bottom], [cx - botHalf, bottom], [cx - botHalf * 0.8, mid]], c);
    if (hood) litEllipse(l, hood.cx, hood.cy, hood.rx, hood.ry, {...R, h: mix(R.l, P.gem, 0.25), l: mix(R.m, R.l, 0.5)});
    clearWhere(l, (x, y) => y > hem(x));
    for (let x = 0; x < l.w; x++) for (let k = 0; k < 2; k++) lineOn(l, x, Math.floor(hem(x)) - k, x, Math.floor(hem(x)) - k, mix(R.d, HOLLOW, 0.5));
  }, {seed, rim: P.glow, grainAmount: 0.04, gradient: 0.2, detail: l => {
    for (let k = -3; k <= 3; k++) { if (!k) continue; const x0 = cx + k * 4, x1 = cx + k * (botHalf / 3.4); lineOn(l, x0, top + 10, x1, bottom - 4, R.d); lineOn(l, x0 + 1, top + 10, x1 + 1, bottom - 4, R.l); }
  }});
}
/** Command. Tiny starfield of single bright pixels inside an ellipse; frame f dims a different subset (twinkle). */
function starfield(a, P, [cx, cy, rx, ry], f, seed) {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
    if (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 > 0.85 || rnd(x, y, seed) > STAR_DENSITY) continue;
    a.px(x, y, hash2(x, y, seed + f) % 3 === 0 ? mix(P.star, HOLLOW, 0.6) : P.star);
  }
}
/** Command. The hollow hood opening: dark shape with a starfield (phases 1-2) or a black disc with a bright eclipse ring (phase 3). */
function sovHollow(a, P, f) {
  const [cx, cy, rx, ry] = SOV_HOOD.opening;
  part(a, ramp(HOLLOW), (l, c) => l.ellipse(cx, cy, rx, ry, c), {bevel: 0, grainAmount: 0, gradient: 0, outline: ramp(P.cloak).l});
  if (P.glow) glow(a, cx, cy, rx + 6, P.glow, 0.25);
  starfield(a, P, SOV_HOOD.opening, f, 400);
  if (!P.unmasked) return sparkle(a, cx + 3, cy - 4 + f * 6, 1, mix(P.star, P.gem, 0.3));
  glow(a, cx, cy, 11, WHITE, 0.7);
  for (let y = cy - 9; y <= cy + 9; y++) for (let x = cx - 9; x <= cx + 9; x++) {
    const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
    if (d < 5.6) a.px(x, y, "#000000"); else if (d < 7.2) a.px(x, y, d < 6.4 ? WHITE : mix(WHITE, P.glow, 0.4));
  }
}
/** Query (draws a new image). The jagged seven-spike crown with star gems on a curved band (cracked and tilted in phase 3), on its own layer. */
function sovCrownLayer(P, f) {
  const l = canvas("sov_crown"), M = ramp(P.metal), G = ramp(P.gem), {cx, bend, spikes} = SOV_CROWN, [bx, by, bw, bh] = SOV_CROWN.band, n = spikes.length;
  const sag = x => Math.round(bend * (1 - ((x - cx) / (bw / 2)) ** 2)), tipX = i => bx + 4 + (i * (bw - 8)) / (n - 1), tip = i => [Math.round(tipX(i)), by + sag(tipX(i)) - spikes[i]];
  part(l, M, (s, c) => {
    for (let x = bx; x < bx + bw; x++) s.rect(x, by + sag(x), 1, bh, c);
    spikes.forEach((h, i) => { const x = tipX(i), y = by + sag(x); s.poly([[x - 4.5, y + 1], [x - 1.5, y - h * 0.6], [x, y - h], [x + 1.5, y - h * 0.65], [x + 4.5, y + 1]], c); });
  }, {seed: 410, gradient: 0.12, detail: s => {
    for (let x = bx; x < bx + bw; x++) { lineOn(s, x, by + sag(x) + 2, x, by + sag(x) + 2, M.h); lineOn(s, x, by + sag(x) + bh - 3, x, by + sag(x) + bh - 3, M.d); }
    for (const gx of [bx + 10, cx, bx + bw - 10]) { s.ellipse(gx, by + sag(gx) + 5.5, 2.6, 2.2, G.m); s.px(Math.round(gx) - 1, by + sag(gx) + 4, G.h); }
    if (P.unmasked) cracks(s, 6, 411, "#1a0e2a", P.glow, 10);
  }});
  spikes.forEach((_, i) => { const [x, y] = tip(i); part(l, G, (s, c) => s.poly([[x, y - 2], [x + 2, y + 1], [x, y + 4], [x - 2, y + 1]], c), {bevel: 0, grainAmount: 0, gradient: 0, detail: s => s.px(x, y, G.h)}); });
  spikes.forEach((_, i) => { if ((f + i) % 3 === 0) { const [x, y] = tip(i); sparkle(l, x + 3, y - 2, 1, mix(P.star, P.gem, 0.3)); } });
  return P.unmasked ? rotated(l, SOV_CROWN.tilt, ...SOV_CROWN.pivot) : l;
}
/** Query (draws a new image). The Sovereign's crown floating over the empty hooded cloak, 112 x 92, for phase p and twinkle frame f. */
function paintSovCrown(p, f) {
  const P = SOV[p], a = canvas("sov_crown");
  if (P.glow) glow(a, 56, 22, 34, P.glow, 0.4);
  cloakBody(a, P, 56, 50, 90, 16, 50, SOV_HOOD, 7);
  sovHollow(a, P, f);
  return a.blit(sovCrownLayer(P, f), 0, 0);
}
/** Query (draws a new image). Just the empty cloak body (88 x 72) with a dark neck hole and a wavy hem; drawn behind the crown. */
function paintSovCloak() {
  const P = SOV[1], a = canvas("sov_cloak");
  cloakBody(a, P, 44, 2, 71, 15, 42, null, 3);
  return part(a, ramp(HOLLOW), (l, c) => l.ellipse(44, 4, 12, 4, c), {bevel: 0, grainAmount: 0, gradient: 0, outline: ramp(P.cloak).l});
}
/** Command. The glove of a hand pose (palm, fingers, thumb) as one outlined part with finger creases, and stars in the palm when it shows. */
function gloveShape(a, shape, creases, palmStars) {
  const R = ramp(GLOVE);
  part(a, R, shape, {seed: 420, grainAmount: 0.02, gradient: 0.3, rim: "#b8a8f0", outline: ramp(HAND_GLOW).o, detail: l => {
    for (const [x0, y0, x1, y1] of creases) lineOn(l, x0, y0, x1, y1, mix(R.d, HAND_GLOW, 0.3));
    for (const [x, y] of palmStars) l.px(x, y, "#fff8d0");
    if (palmStars.length) sparkle(l, 32, 37, 1, "#c8b0ff", WHITE);
  }});
}
/** Query (draws a new image). The right ghost hand (72 x 72) in a pose: open, fist, point or slap; the game mirrors it for the left. */
function paintSovHand(pose) {
  const a = canvas("sov_hand"), flat = pose === "slap", C = ramp(CUFF), T = ramp(SOV[1].metal), palm = [[20, 22], [42, 22], [46, 28], [46, 46], [40, 52], [22, 50]];
  glow(a, 38, 36, 34, HAND_GLOW, 0.3);
  part(a, C, (l, c) => l.poly(flat ? [[6, 28], [22, 27], [23, 43], [6, 42]] : [[5, 24], [22, 22], [24, 50], [5, 48]], c), {seed: 421, detail: l => {
    const [y0, y1] = flat ? [27, 43] : [22, 50];
    lineOn(l, 21, y0, 22, y1, T.m); lineOn(l, 20, y0, 21, y1, T.h); sparkle(l, 12, (y0 + y1) / 2, 1, T.l, WHITE);
  }});
  if (pose === "open") gloveShape(a, (l, c) => {
    l.poly(palm, c);
    for (const [y, len] of [[25, 18], [32, 22], [39, 20], [46, 15]]) capsule(l, 42, y, 42 + len, y + (y - 36) * 0.15, 3.1, 3, c);
    strand(l, curve([30, 24], [36, 12], [42, 8], 5), 3.6, 3, c);
  }, [[44, 28, 46, 28], [44, 35, 47, 35], [44, 42, 46, 42]], [[27, 33], [36, 41], [30, 45], [38, 30]]);
  if (pose === "fist" || pose === "point") gloveShape(a, (l, c) => {
    l.poly(palm, c);
    for (let i = pose === "point" ? 1 : 0; i < 4; i++) capsule(l, 43, 27 + i * 7, 49, 27 + i * 7, 3.3, 3.3, c);
    if (pose === "point") capsule(l, 42, 26, 68, 25, 3.2, 3, c);
    strand(l, curve([28, 26], [38, 19], [46, pose === "point" ? 34 : 30], 5), 3.6, 3.2, c);
  }, [[42, 30, 52, 30], [42, 37, 52, 37], [42, 44, 52, 44], [40, 24, 40, 50]], []);
  if (flat) gloveShape(a, (l, c) => { l.poly([[20, 30], [44, 28], [62, 30], [69, 33], [69, 37], [62, 39], [44, 40], [20, 41]], c); l.ellipse(36, 42, 7, 3, c); },
    [[48, 32, 68, 33], [48, 35, 68, 35], [44, 30, 44, 39]], []);
  return a;
}

// ---------------------------------------------------------------- 8. Boss projectiles and effects

const BOLT = {ring: "#3a1a6a", body: "#e2d2ff", core: WHITE, darkCore: "#2a1050", inner: "#6a3aa8"};
const LAVA = ["#a83a1a", "#ff7a2a", "#ffc24a", "#fff4c0"];
const ROCK = "#8a7a68";
/** Query (draws a new image). Tiny bee seen from the side (10 x 8): striped body, stinger at the back, 2 px wings, head to the right. */
function paintBee() {
  const a = canvas("bee"), P = AMBER[1];
  a.rect(3, 0, 2, 2, withAlpha(WING_TINT, 0.8)).rect(5, 1, 2, 1, withAlpha(WING_TINT, 0.6));
  a.ellipse(5, 4.5, 3, 2.2, P.amber).rect(4, 3, 1, 4, P.black).rect(6, 3, 1, 4, P.black).px(1, 5, P.black).px(0, 5, P.black);
  return a.ellipse(8.5, 4, 1.6, 1.6, P.black).px(9, 3, WHITE);
}
/** Query (draws a new image). Bullet-hell bolt: bright white-violet ball with a dark violet ring (big: with an inner dark core). */
function paintHollowBolt(big) {
  const a = canvas(big ? "hollow_bolt_big" : "hollow_bolt"), c = a.w / 2, r = c - 0.5;
  a.circle(c, c, r, BOLT.ring).circle(c, c, r - 1.5, BOLT.body).circle(c - 1, c - 1, r * 0.45, BOLT.core);
  return big ? a.circle(c, c, r * 0.38, BOLT.darkCore).circle(c, c, r * 0.2, BOLT.inner).px(c - 2, c - 3, WHITE) : a;
}
/** Query (draws a new image). Glowing lava blob with a bright core and dark crust spots, 12 x 12. */
function paintLavaBlob() {
  const a = canvas("lava_blob");
  glow(a, 6, 6, 6, LAVA[1], 0.6);
  for (let i = 0; i < 6; i++) a.circle(...polar(6, 6, 3.2, (i / 6) * 2 * Math.PI), 1.6, LAVA[0]);
  return a.circle(6, 6, 4, LAVA[1]).circle(5.5, 5.5, 2.6, LAVA[2]).circle(5, 5, 1.2, LAVA[3]).px(8, 8, LAVA[0]).px(3, 7, LAVA[0]);
}
/** Query (draws a new image). Jagged grey-brown stone chunk, 12 x 12. */
function paintRockChunk() {
  const a = canvas("rock_chunk"), R = ramp(ROCK);
  return part(a, R, (l, c) => l.poly([[2, 4], [5, 1], [9, 2], [11, 6], [9, 10], [4, 11], [1, 8]], c), {bevel: 1, grainAmount: 0.12, seed: 500, detail: l => lineOn(l, 5, 5, 8, 8, R.d)});
}
/** Query (draws a new image). Thin bright white ring (2 px) with a soft inner fade, 64 x 64, transparent outside. */
function paintFxRing() {
  const a = canvas("fx_ring"), c = 32, R = 30, FADE = 12;
  for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) {
    const d = Math.hypot(x + 0.5 - c, y + 0.5 - c);
    if (d <= R && d > R - 2) a.px(x, y, WHITE); else if (d <= R - 2) a.px(x, y, withAlpha(WHITE, 0.45 * Math.max(0, 1 - (R - 2 - d) / FADE) ** 2));
  }
  return a;
}
/** Query (draws a new image). Crescent sweep arc pointing right (thick at the right, tapering to the tips), white-hot leading edge fading to orange, 64 x 32. */
function paintFxSlash() {
  const a = canvas("fx_slash");
  for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) {
    const ox = (x + 0.5 - 30) / 33.5, oy = (y + 0.5 - 16) / 15.5, ix = (x + 0.5 - 18) / 36, iy = (y + 0.5 - 16) / 13;
    if (ox * ox + oy * oy > 1 || ix * ix + iy * iy <= 1) continue;
    const edge = 1 - Math.sqrt(ox * ox + oy * oy), t = x / a.w;
    a.px(x, y, withAlpha(edge < 0.05 ? WHITE : edge < 0.12 ? "#fff2b0" : "#ffb050", (0.25 + 0.75 * t) * (edge < 0.12 ? 1 : 0.7)));
  }
  return a;
}
/** Query (draws a new image). Narrow white light cone, small end at the left edge, widening right; alpha falls off to the right and the edges. */
function paintFxCone() {
  const a = canvas("fx_cone"), cy = a.h / 2;
  for (let x = 0; x < a.w; x++) {
    const hh = 2 + ((cy - 2) * x) / (a.w - 1);
    for (let y = Math.floor(cy - hh); y < cy + hh; y++) { const e = Math.abs(y + 0.5 - cy) / hh; a.px(x, y, withAlpha(WHITE, 0.85 * (1 - (0.75 * x) / a.w) * (1 - e * e))); }
  }
  return a;
}

// ---------------------------------------------------------------- registration

/** Pure function. Every combination of the value lists, as arrays. @example combos([1, 2], [0, 1]) // [[1, 0], [1, 1], [2, 0], [2, 1]] */
const combos = (...axes) => axes.reduce((acc, axis) => acc.flatMap(c => axis.map(v => [...c, v])), [[]]);

/** Pure function. Every boss sprite as [key, [w, h], painter]; painters only run when the atlas first needs the key. @example bossEntries()[0][0] // "boss_vigil_1_0" */
function bossEntries() {
  const list = [], F2 = [0, 1];
  const put = (key, size, painter) => list.push([key, SIZES[size], painter]);
  const family = (prefix, size, paint, ...axes) => combos(...axes).forEach(args => put(`${prefix}_${args.join("_")}`, size, () => paint(...args)));
  family("boss_vigil", "vigil", paintVigil, PHASES, F2);
  family("boss_tunnelmaw_head", "maw_head", paintMawHead, PHASES, F2);
  family("boss_tunnelmaw_body", "maw_body", paintMawBody, PHASES);
  family("boss_tunnelmaw_tail", "maw_tail", paintMawTail, PHASES);
  family("boss_amberwing", "amberwing", paintAmberwing, PHASES, [0, 1, 2, 3]);
  family("boss_guard", "guard", paintGuard, F2);
  family("boss_rimeheart", "rimeheart", paintRimeheart, PHASES, ["closed", "open"], F2);
  family("boss_gear_core", "gear_core", paintGearCore, PHASES, F2);
  family("boss_pyrrhos", "pyrrhos", paintPyrrhos, PHASES, PYR_POSE_KEYS);
  family("boss_sov_crown", "sov_crown", paintSovCrown, PHASES, F2);
  family("boss_sov_hand", "sov_hand", paintSovHand, ["open", "fist", "point", "slap"]);
  put("boss_rimeheart_stomp", "rimeheart", () => paintRimeheart(1, "closed", 0, true));
  put("proj:hollow_bolt", "hollow_bolt", () => paintHollowBolt(false));
  put("proj:hollow_bolt_big", "hollow_bolt_big", () => paintHollowBolt(true));
  const singles = [
    ["boss_vigil_pupil", "vigil_pupil", paintVigilPupil], ["boss_vigil_lid", "vigil_lid", paintVigilLid], ["boss_amberwing_shield", "amber_shield", paintAmberShield],
    ["boss_rimeheart_wall", "rime_wall", paintRimeWall], ["proj:ice_spike", "ice_spike", paintIceSpike], ["boss_gear_arm", "gear_arm", paintGearArm],
    ["boss_gear_saw", "gear_saw", paintGearSaw], ["boss_gear_cannon", "gear_cannon", paintGearCannon], ["boss_gear_reticle", "gear_reticle", paintGearReticle],
    ["boss_steam_vent", "steam_vent", paintSteamVent], ["boss_pyrrhos_shield", "pyrrhos_shield", paintPyrrhosShield], ["boss_crack", "crack", paintCrack],
    ["boss_geyser", "geyser", paintGeyser], ["boss_sov_cloak", "sov_cloak", paintSovCloak], ["proj:bee", "bee", paintBee],
    ["proj:lava_blob", "lava_blob", paintLavaBlob], ["proj:rock_chunk", "rock_chunk", paintRockChunk], ["fx_boss_ring", "fx_ring", paintFxRing],
    ["fx_boss_slash", "fx_slash", paintFxSlash], ["fx_boss_cone", "fx_cone", paintFxCone],
  ];
  for (const [key, size, painter] of singles) put(key, size, painter);
  return list;
}

const ENTRIES = bossEntries();
/** Every registered boss sprite key with its size {w, h} (read by tests). */
export const BOSS_SPRITES = Object.fromEntries(ENTRIES.map(([key, [w, h]]) => [key, {w, h}]));
/** Command. Register every boss painter on a sprite atlas (painting happens lazily on first use). */
export function registerBossSprites(atlas) {
  for (const [key, , painter] of ENTRIES) atlas.register(key, painter);
}
