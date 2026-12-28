/**
 * Tile painters of the nature blocks (nature/blockdefs.js). Same style rules as the rest of the texture set (see textures.js):
 * one base colour per tile, OKLab ramps with cool shadows and warm lights, calm noise, no painted shadows, every tile wraps at
 * 16 px, cutouts are exactly 0 or 255 alpha. `natureTileRecipes(R)` returns tile name -> painter (tile, colour, rng, name); R is the
 * recipe table built so far, because the horizontal bark of a fallen log is the standing bark turned a quarter.
 */
import {N, Pixmap, TILE_BYTES, clamp, cells, fbm, noise, pick, ri, surface, tones, wrap, rankLevels, OCT_FINE, OCT_SOFT, BANDS_BARK, BANDS_FINE, STD_BARK, grainSurface} from "../textures/core.js";
import {shade, lighten, mix} from "../textures/color.js";
import {baseColor} from "../textures/palette.js";
import {leaves} from "../textures/wood.js";

/** Plant ramp: dark, shadow, base, light, highlight. */
const T5 = [-0.55, -0.25, 0.1, 0.4, 0.7];
const CLEAR = 0;
const ICICLE_ALPHA = 165; // see-through enough that the refraction in the chunk shader shows what lies behind (shaders/chunk.js)
/** Tile names that are cutouts (alpha exactly 0 or 255) and tiles that blend (one constant alpha). textures.js adds these to its sets. */
export const NATURE_CUTOUT = new Set();
export const NATURE_BLEND = new Set(["icicle", "icicle_tip"]);

const tn = (c, ds = T5) => tones(c, ds);
/** Command. Paints a pixel only where the tile is already solid (accents on leaves keep the cutout holes). */
const onSolid = (t, x, y, col) => { const p = t.get(x, y); if (p && p[3]) t.set(x, y, col); };

/** Command. A stalk from (x0, 15) bending to (x1, top). */
function stalk(t, x0, x1, top, sh) {
  for (let y = 15; y >= top; y--) { const u = (15 - y) / Math.max(1, 15 - top); t.set(Math.round(x0 + (x1 - x0) * u * u), y, y % 3 ? sh[1] : sh[0]); }
}
/** Command. A small leaf: pixels leaning `dir` (1 right, -1 left), tip lit. */
function smallLeaf(t, x, y, dir, sh) { t.set(x, y, sh[0]); t.set(x + dir, y - 1, sh[1]); t.set(x + 2 * dir, y - 1, sh[3]); t.set(x + 2 * dir, y - 2, sh[3]); }

/** Command. A tuft of blades: n blades between lo and hi pixels tall, leaning at random up to `lean`; `tip` colours the last pixel of each blade. */
function blades(t, c, r, {n = 7, lo = 5, hi = 12, lean = 0.5, tip = null}) {
  const sh = tn(c);
  for (let i = 0; i < n; i++) {
    const x0 = 1.5 + (i * 13) / Math.max(1, n - 1) + (r() - 0.5), h = lo + ri(r, hi - lo + 1), dir = (r() - 0.5) * lean * 2;
    for (let k = 0; k < h; k++) {
      const u = k / h, x = x0 + dir * k * 0.5 + dir * u * u * 3;
      t.set(x, 15 - k, sh[u < 0.3 ? 1 : u < 0.7 ? 2 : 3]);
      if (k < h * 0.4) t.set(x + 1, 15 - k, sh[0]);
    }
    if (tip) t.set(x0 + dir * h * 0.5 + dir * 3, 15 - h + 1, tip);
  }
}

/** Command. Arched fronds with paired leaflets: `count` fronds of length about `len`. */
function fronds(t, c, r, {count = 6, len = 10, droop = 1.2}) {
  const sh = tn(c);
  for (let i = 0; i < count; i++) {
    const a = ((i + 0.5) / count - 0.5) * 2.4, steps = (len + ri(r, 3)) * 2;
    for (let s = 0; s <= steps; s++) {
      const u = s / steps, d = u * (len + 1), x = 7.5 + Math.sin(a) * d + Math.sin(a) * u * u * 2, y = 15 - Math.cos(a) * d * 0.9 + u * u * droop;
      t.set(x, y, sh[u < 0.3 ? 0 : 1 + (s % 2)]);
      if (s % 3 === 1 && u > 0.2 && u < 0.92) { const w = Math.round((1 - u) * 2) + 1; t.set(x - w, y + 1, sh[2]); t.set(x + w, y + 1, sh[3]); }
    }
  }
}

/** Command. Turns a painted tile a quarter: dst(x, y) = src(y, x), so vertical grain becomes horizontal grain. */
function transposeInto(src, dst) {
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const p = src.get(y, x); dst.set(x, y, p, p[3]); }
}

/* ------------------------------------------------------------------------------------------------------- leaves */

/** Command. A leaf tile: the shared canopy painter, then an accent per species (cutout holes stay where the canopy made them). */
function leafTile(style, accent) {
  return (t, c, r) => {
    leaves(t, c, r, {style});
    const sh = tn(c), a = accent ?? "none";
    const dash = (n, dx, dy, len, col) => { for (let i = 0; i < n; i++) { const x = ri(r, N), y = ri(r, N); for (let k = 0; k < len; k++) onSolid(t, x + dx * k, y + dy * k, col); } };
    if (a === "willow") dash(9, 0, 1, 4, sh[3]);
    else if (a === "palm") { dash(3, 1, 1, 5, sh[4]); dash(2, 1, -1, 3, sh[0]); }
    else if (a === "cypress") dash(10, 1, 2, 3, sh[0]);
    else if (a === "acacia") dash(8, 1, 0, 3, sh[4]);
    else if (a === "baobab") dash(5, 1, 0, 2, sh[4]);
    else if (a === "autumn") { const [hi, lo] = [shade(c, 0.5), shade(c, -0.5)]; dash(7, 1, 1, 2, hi); dash(4, 1, 0, 2, lo); }
  };
}

/* ------------------------------------------------------------------------------------------------------- wood */

/** Command. Standing bark of a nature wood: base fill, then the species' grain. */
function barkTile(t, c, r, style) {
  const horizontal = style === "palm" || style === "cherry";
  const s = grainSurface(t, r, c, {bands: BANDS_BARK, dir: horizontal ? -0.6 : 0.6, std: STD_BARK}); // textures2: spectrum on purpose (families.js bark)
  const line = (x, y, dx, dy, len, col) => { for (let k = 0; k < len; k++) t.set(x + dx * k, y + dy * k, col); };
  if (style === "redwood") {
    for (let i = 0; i < 5; i++) { const x = ri(r, N), y = ri(r, N), len = 6 + ri(r, 8); line(x, y, 0, 1, len, s.sh[0]); line(x + 1, y, 0, 1, len, s.sh[3]); }
  } else if (style === "palm") {
    for (let y = 1; y < N; y += 3) for (let x = 0; x < N; x++) t.set(x, y, (x + y) % 5 === 0 ? s.sh[3] : s.sh[0]);
  } else if (style === "acacia") {
    for (let i = 0; i < 3; i++) line(ri(r, N), ri(r, N), 1, 0, 3 + ri(r, 3), s.sh[0]);
    for (let i = 0; i < 4; i++) line(ri(r, N), ri(r, N), 0, 1, 5, s.sh[3]);
  } else if (style === "baobab") {
    for (let i = 0; i < 3; i++) { const x = ri(r, N), y = ri(r, N); line(x, y, 0, 1, 7 + ri(r, 4), s.sh[0]); line(x + 1, y + 1, 0, 1, 5, s.sh[3]); }
  } else if (style === "cherry") {
    for (let i = 0; i < 9; i++) { const x = ri(r, N), y = ri(r, N); line(x, y, 1, 0, 3, shade(c, 0.6)); t.set(x + 1, y + 1, s.sh[0]); }
  } else if (style === "willow") {
    for (let i = 0; i < 7; i++) { const x = ri(r, N), y = ri(r, N), len = 5 + ri(r, 6); for (let k = 0; k < len; k++) { t.set(x + (k % 4 > 1 ? 1 : 0), y + k, s.sh[0]); t.set(x + 1 + (k % 4 > 1 ? 1 : 0), y + k, s.sh[3]); } }
  } else if (style === "cypress") {
    for (let i = 0; i < 9; i++) { const x = ri(r, N), y = ri(r, N); line(x, y, 0, 1, 5 + ri(r, 5), i % 2 ? s.sh[0] : s.sh[3]); }
  } else if (style === "snag") {
    for (let i = 0; i < 6; i++) { const x = ri(r, N), y = ri(r, N), len = 4 + ri(r, 6); line(x, y, 0, 1, len, s.sh[0]); line(x + 1, y + 1, 0, 1, len - 2, shade(c, 0.9)); }
    for (let i = 0; i < 3; i++) line(ri(r, N), ri(r, N), 1, 1, 2, s.sh[0]);
  } else if (style === "juniper") {
    for (let i = 0; i < 6; i++) { const x = ri(r, N), y = ri(r, N); line(x, y, 0, 1, 6 + ri(r, 4), s.sh[3]); line(x + 1, y, 0, 1, 6, s.sh[0]); }
  }
}

/** Command. Log end: rings inside a rim of bark. */
function logTop(t, c, r) {
  const f = noise(r, 4), wood = lighten(c, 0.28), sh = tones(wood, [-0.55, -0.2, 0.2, 0.45]), bs = tones(c, [-0.6, 0, 0.5]), g = noise(r, 8);
  t.each((x, y) => {
    const dx = x - 7.5, dy = y - 7.5, d = Math.hypot(dx, dy), i = y * N + x;
    if (Math.max(Math.abs(dx), Math.abs(dy)) > 6.6 || d > 8.4) return bs[g[i] > 0.7 ? 2 : g[i] < 0.25 ? 0 : 1];
    if (d < 1.6) return sh[0];
    return sh[Math.floor(d * 1.15 + f[i] * 1.6) & 1 ? 1 : 2];
  });
}

/* ------------------------------------------------------------------------------------------------------- ground */

/** Command. Grass top: calm clumps with a few light and dark blade marks. */
function turfTop(t, c, r) {
  const s = grainSurface(t, r, c, {bands: BANDS_FINE, std: 5.5, dir: 0.35}); // textures2: smooth fine grain (families.js grain)
  for (let i = 0; i < 8; i++) { const x = ri(r, N), y = ri(r, N), light = i % 2 === 0; t.set(x, y, light ? s.sh[3] : s.sh[0]); t.set(x, y + 1, light ? s.sh[2] : s.sh[1]); }
}

/** Command. Dirt side with a fringe of cap colour on top (grass, humus). */
function cappedSide(R, depth, drip) {
  return (t, c, r) => {
    R.dirt(t, baseColor("dirt"), r, "dirt");
    const cover = Array.from({length: N}, () => depth - 1 + ri(r, drip + 1)), sh = tones(c, [-0.55, 0, 0.42, 0.8]), g = noise(r, 4);
    for (let x = 0; x < N; x++) {
      const h = Math.round((cover[x] * 2 + cover[wrap(x - 1)] + cover[wrap(x + 1)]) / 4);
      for (let y = 0; y <= h; y++) t.set(x, y, y === h ? sh[0] : sh[g[y * N + x] > 0.6 && y < h - 1 ? 2 : 1]);
    }
  };
}

/** Command. Forest humus top: dark loam with leaf scraps. */
function humusTop(t, c, r) {
  const s = grainSurface(t, r, c, {bands: BANDS_FINE, std: 6}); // textures2: fine grain, few scraps
  const scrap = [[150, 104, 56], [168, 84, 56], [196, 158, 70]];
  for (let i = 0; i < 5; i++) { const x = ri(r, N), y = ri(r, N), col = shade(pick(r, scrap), -0.2); t.set(x, y, col); t.set(x + 1, y, shade(col, -0.3)); }
  for (let i = 0; i < 4; i++) { const x = ri(r, N), y = ri(r, N); t.set(x, y, s.sh[3]); }
}

/** Command. Needle floor top: brown fill with crossing needle dashes. */
function needleTop(t, c, r) {
  const s = grainSurface(t, r, c, {bands: BANDS_FINE, std: 6, dir: 0.2}); // textures2: fine grain, needles as the detail
  for (let i = 0; i < 12; i++) { const x = ri(r, N), y = ri(r, N), d = i % 2 ? 1 : -1, col = i % 3 ? s.sh[3] : s.sh[0]; for (let k = 0; k < 3; k++) t.set(x + d * k, y + k, col); }
}

/* ------------------------------------------------------------------------------------------------------- plants */

const FLOWER_HEADS = {
  daisy(t, sh, r) { stalk(t, 8, 8, 6, STEM()); t.ellipse(8, 5, 4, 3.4, (nd, dx, dy) => nd > 0.5 ? [238, 234, 222] : [240, 196, 70]); for (const [x, y] of [[8, 1], [8, 9], [3, 5], [13, 5], [4, 2], [12, 2], [4, 8], [12, 8]]) t.set(x, y, [226, 222, 210]); },
  poppy(t, sh) { stalk(t, 7, 8, 7, STEM()); t.ellipse(8, 6, 4.4, 3.6, (nd, dx, dy) => nd > 0.7 ? sh[1] : dy < -1 ? sh[4] : sh[3]); t.set(8, 6, [48, 34, 52]); t.set(7, 6, [48, 34, 52]); t.set(8, 7, [48, 34, 52]); },
  tulip(t, sh) { stalk(t, 8, 8, 6, STEM()); smallLeaf(t, 7, 14, -1, STEM()); smallLeaf(t, 8, 12, 1, STEM()); t.rect(6, 4, 5, 4, sh[2]); t.rect(6, 4, 1, 4, sh[3]); t.rect(10, 4, 1, 4, sh[1]); t.set(6, 3, sh[3]); t.set(8, 2, sh[4]); t.set(10, 3, sh[3]); t.set(8, 3, sh[3]); t.rect(7, 8, 3, 1, sh[1]); },
  lavender(t, sh) { stalk(t, 8, 8, 5, STEM()); for (let k = 0; k < 6; k++) { const y = 2 + k * 2; t.set(7, y, sh[2 + (k % 2)]); t.set(9, y + 1, sh[3 - (k % 2)]); t.set(8, y, sh[4]); } t.set(8, 1, sh[3]); },
  allium(t, sh) { stalk(t, 8, 8, 8, STEM()); smallLeaf(t, 8, 13, -1, STEM()); t.ellipse(8, 5, 4.4, 4.4, (nd, dx, dy) => (Math.floor(dx * 1.3) + Math.floor(dy * 1.3)) % 2 ? sh[3] : nd > 0.7 ? sh[1] : sh[2]); t.set(6, 3, sh[4]); t.set(7, 3, sh[4]); },
  marigold(t, sh) { stalk(t, 8, 8, 6, STEM()); smallLeaf(t, 8, 13, 1, STEM()); t.ellipse(8, 5, 4.4, 3.8, (nd, dx, dy) => nd > 0.6 ? sh[2] : (Math.abs(dx) + Math.abs(dy)) % 2 ? sh[3] : sh[1]); t.set(8, 5, sh[4]); },
  foxglove(t, sh) { stalk(t, 8, 8, 2, STEM()); smallLeaf(t, 8, 14, -1, STEM()); for (let k = 0; k < 5; k++) { const y = 2 + k * 2, d = k % 2 ? 1 : -1; t.set(8 + d, y, sh[2]); t.set(8 + d * 2, y + 1, sh[3]); t.set(8 + d, y + 1, sh[1]); t.set(8 + d * 2, y, sh[4]); } },
  violet(t, sh) { stalk(t, 8, 8, 10, STEM()); smallLeaf(t, 8, 14, -1, STEM()); smallLeaf(t, 8, 13, 1, STEM()); for (const [x, y] of [[6, 8], [10, 8], [8, 7], [7, 10], [9, 10]]) t.set(x, y, sh[2]); t.rect(7, 8, 3, 2, sh[3]); t.set(8, 9, [244, 214, 110]); },
};
const STEM = () => tn([108, 160, 78]);

/** Leaf clumps of a bush: [centre x, centre y, half width, half height] in px. Their union is the silhouette, so it is lumpy, not a disc. */
const BUSH_CLUMPS = [[4.5, 11, 4.6, 3.6], [11.5, 11, 4.8, 3.8], [8, 7.4, 5, 4.2], [3.4, 7.6, 2.8, 2.6], [12.6, 7.4, 2.8, 2.8]];
/** Lowest row of a bush (rows count from the top): the foot is flat. Share of inner pixels that are gaps between leaves. */
const BUSH_FOOT = 14, BUSH_GAP = 0.9;

/** Command. A bush of leaf clumps (cutout): a lumpy silhouette with a flat foot and small gaps. */
function bushBody(t, c, r) {
  leaves(t, c, r, {style: "oak", picks: 0});
  const f = noise(r, 8);
  t.each((x, y) => {
    const inside = BUSH_CLUMPS.some(([cx, cy, rx, ry]) => ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 < 1);
    return inside && y <= BUSH_FOOT && f[y * N + x] < BUSH_GAP ? null : [0, 0, 0, CLEAR];
  });
}
const BUSH = {
  bush: () => {},
  bush_bloom: (t, c, r) => { for (const [x, y] of [[3, 9], [8, 4], [12, 8], [6, 12], [10, 12], [5, 6]]) { onSolid(t, x, y, [246, 238, 232]); onSolid(t, x + 1, y, [236, 214, 222]); onSolid(t, x, y + 1, [236, 214, 222]); } },
  bush_autumn: (t, c, r) => { for (let i = 0; i < 9; i++) { const x = ri(r, N), y = 3 + ri(r, 11); onSolid(t, x, y, i % 2 ? [214, 76, 54] : [236, 174, 64]); onSolid(t, x + 1, y, [190, 110, 50]); } },
  blueberry_bush: (t) => { for (const [x, y] of [[3, 9], [8, 5], [11, 10], [6, 12], [13, 7], [9, 14]]) { t.rect(x, y, 2, 2, [74, 92, 176]); t.set(x, y, [132, 150, 226]); t.set(x + 1, y + 1, [44, 56, 120]); } },
  snow_bush: (t, c, r) => { for (let x = 1; x < 15; x++) { const dx = (x - 7.5) / 7.8, top = Math.round(9 - 6.6 * Math.sqrt(Math.max(0, 1 - dx * dx))); for (let y = top; y < top + 2 + (x % 3 === 0 ? 1 : 0); y++) onSolid(t, x, y, y === top ? [244, 248, 252] : [208, 222, 236]); } },
};

/** Command. Cattail: tall stalks with long leaves and brown seed heads. */
function cattail(t, c, r) {
  const sh = tn(c), brown = tones([120, 82, 52], [-0.5, 0, 0.5]);
  [[4, 12], [8, 15], [11, 13]].forEach(([x, h], i) => {
    for (let k = 0; k < h; k++) { t.set(x, 15 - k, k % 5 === 4 ? sh[0] : sh[2]); t.set(x + 1, 15 - k, sh[1]); }
    if (i === 1) { const d = 1; t.line(x, 12, x + 3 * d, 8, sh[3]); t.set(x + 3 * d, 8, sh[4]); }
    t.rect(x, 15 - h + 1, 2, 4, brown[1]); t.set(x, 15 - h + 1, brown[2]); t.set(x, 15 - h, sh[3]);
  });
  t.line(1, 15, 2, 9, sh[3]); t.line(14, 15, 13, 8, sh[3]);
}

/** Command. Lily pad: a round pad seen from above with a notch, one pale flower. */
function lilyPad(t, c, r) {
  const sh = tn(c);
  t.ellipse(7.5, 8, 6.6, 6.4, (nd, dx, dy) => (dx > 0 && Math.abs(dy) < 0.9 ? null : nd > 0.75 ? sh[1] : dx < -1 && dy < -1 ? sh[3] : sh[2]));
  t.line(8, 8, 14, 8, [0, 0, 0], CLEAR);
  for (const [x, y] of [[4, 6], [9, 11], [5, 10]]) t.set(x, y, sh[0]);
  t.ellipse(10, 5, 1.6, 1.6, () => [248, 226, 236]); t.set(10, 5, [248, 214, 110]);
}

/** Command. Seaweed: waving strands with small leaf blades. `tall` makes kelp strands with round bladders. */
function seaweed(tall) {
  return (t, c, r) => {
    const sh = tn(c);
    [[4, 13], [8, 16], [12, 12]].forEach(([x0, h], i) => {
      let x = x0;
      for (let k = 0; k < h; k++) {
        x = x0 + Math.round(Math.sin(k * 0.55 + i * 2) * 1.6);
        t.set(x, 15 - k, k % 2 ? sh[1] : sh[2]);
        if (k % 4 === 2) { const d = (k + i) % 8 < 4 ? 1 : -1; t.set(x + d, 15 - k, sh[3]); t.set(x + 2 * d, 15 - k - 1, sh[4]); if (!tall) t.set(x + d, 15 - k - 1, sh[2]); }
        if (tall && k % 5 === 3) t.ellipse(x + 0.5, 15 - k, 1.4, 1.4, (nd) => nd > 0.6 ? sh[2] : sh[4]);
      }
    });
  };
}

/** Command. Starfish: five thick arms around a bright centre, studded with small dots. */
function starfish(t, c) {
  const sh = tn(c);
  const cx = 7.5, cy = 8.5;
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5 + 0.25;
    for (let s = 0; s <= 6; s++) {
      const x = cx + Math.cos(a) * s, y = cy + Math.sin(a) * s;
      t.set(x, y, s > 4 ? sh[1] : sh[2]);
      if (s < 5) { t.set(x + 1, y, sh[2]); t.set(x, y + 1, sh[1]); }
      if (s % 2 === 1 && s < 6) t.set(x, y, sh[4]);
    }
  }
  t.ellipse(cx + 0.5, cy + 0.5, 2.2, 2.2, (nd) => (nd > 0.6 ? sh[2] : sh[3]));
  t.set(8, 8, sh[4]);
}

/** Command. Kelp wrack: three wavy strands of dried kelp with a few bladders, lying across the tile. */
function kelpWrack(t, c) {
  const sh = tn(c);
  [[3, 0.2], [8, 1.7], [13, 3.1]].forEach(([y0, ph], i) => {
    for (let x = 0; x < N; x++) {
      const y = y0 + Math.round(Math.sin(x * 0.55 + ph) * 1.5);
      t.set(x, y, i % 2 ? sh[2] : sh[1]); t.set(x, y + 1, sh[0]);
      if ((x + i * 5) % 7 === 3) { t.set(x, y - 1, sh[3]); t.set(x + 1, y - 1, sh[4]); }
    }
  });
}

/** Command. Sea glass: four small frosted pieces in pale green, blue and white. */
function seaGlass(t) {
  const tints = [[184, 224, 206], [166, 208, 226], [236, 240, 236], [200, 232, 214]];
  [[3, 4, 1.7, 1.4], [11, 3, 1.4, 1.2], [8, 11, 1.8, 1.5], [3, 12, 1.3, 1.1]].forEach(([x, y, rx, ry], i) => {
    const col = tints[i];
    t.ellipse(x, y, rx, ry, (nd, dx, dy) => (dx < -0.3 && dy < -0.2 ? [Math.min(255, col[0] + 28), Math.min(255, col[1] + 22), Math.min(255, col[2] + 18)] : nd > 0.7 ? [col[0] - 34, col[1] - 28, col[2] - 22] : col));
  });
}

/** Command. Crab burrows: three dark holes ringed with lifted sand, and a faint trail between two of them. */
function crabBurrow(t, c) {
  const sh = tn(c, [-0.8, -0.3, 0.2, 0.5]);
  for (const [x, y] of [[3, 4], [11, 7], [6, 12]]) {
    t.ellipse(x, y, 2.5, 1.9, (nd) => (nd > 0.62 ? sh[3] : sh[0]));
  }
  for (let x = 4; x < 11; x += 2) t.set(x + 1, 5 + Math.floor((x - 4) / 3), sh[2]);
}

/** Command. Bird tracks: three three-toed prints in a walking line. */
function birdTracks(t, c) {
  const sh = tn(c, [-0.8, -0.4, 0.1, 0.4]);
  for (const [x, y] of [[3, 12], [8, 7], [12, 3]]) {
    t.line(x, y, x - 2, y + 2, sh[0]); t.line(x, y, x + 2, y + 2, sh[0]); t.line(x, y, x, y + 3, sh[0]); t.set(x, y - 1, sh[1]);
  }
}

/** Command. Sea anemone: a stalk with a crown of tentacles, pink with pale blue-green tips. */
function anemone(t, c) {
  const sh = tn(c);
  t.rect(7, 10, 3, 6, sh[1]); t.rect(7, 10, 1, 6, sh[2]);
  for (let i = 0; i < 9; i++) {
    const a = (i / 8 - 0.5) * 2.6, len = 6 + (i % 3);
    for (let s = 1; s <= len; s++) t.set(8 + Math.sin(a) * s, 10 - Math.cos(a) * s * 0.95, s > len - 2 ? [150, 228, 212] : s % 2 ? sh[2] : sh[3]);
  }
}

/** Command. Nest top: a ring of twigs round a hollow with three speckled eggs. */
function nestTop(t, c, r) {
  const sh = tn(c), f = fbm(r, OCT_FINE);
  t.each((x, y) => { const d = Math.hypot(x - 7.5, y - 7.5); return d > 6.8 ? sh[0] : d > 4.2 ? sh[1 + (f[y * N + x] > 0.55 ? 1 : 0) + ((x + y) % 3 === 0 ? 1 : 0)] : sh[0]; });
  for (const [x, y] of NEST_EGGS) egg(t, x, y);
}

/** Top-left pixels of the three eggs in a nest (3 x 4 each, inside the bowl). */
const NEST_EGGS = [[4, 4], [9, 5], [6, 8]];
/** Pixel rows of a seabird egg, 3 x 4, an upright stepped oval: `h` highlight, `s` shell, `d` shell in shade, `k` speckle, `.` nest shows. */
const EGG = [".h.", "hss", "sks", ".d."];
const EGG_COLOURS = {h: [252, 248, 232], s: [232, 220, 184], d: [194, 178, 138], k: [104, 76, 52]};

/** Command. One speckled seabird egg with its top-left pixel at (x, y). */
function egg(t, x, y) {
  EGG.forEach((row, dy) => [...row].forEach((ch, dx) => { if (EGG_COLOURS[ch]) t.set(x + dx, y + dy, EGG_COLOURS[ch]); }));
}

/** Command. Nest side: woven twigs. */
function nestSide(t, c, r) {
  const sh = tn(c), f = fbm(r, OCT_FINE);
  t.each((x, y) => sh[(((x + (y % 2) * 2) % 5 === 0) ? 0 : 1) + (f[y * N + x] > 0.55 ? 1 : 0) + (y % 4 === 1 ? 1 : 0)]);
}

/** Command. Coral fan: a flat fan of branches. */
function coralFan(t, c, r) {
  const sh = tn(c);
  for (let i = 0; i < 9; i++) {
    const a = (i / 8 - 0.5) * 2.3, len = 9 + (i % 3);
    for (let s = 0; s <= len; s++) { const x = 7.5 + Math.sin(a) * s * 0.95, y = 15 - Math.cos(a) * s * 0.85; t.set(x, y, s > len - 2 ? sh[4] : s % 2 ? sh[2] : sh[3]); if (s % 4 === 3) { t.set(x + 1, y + 1, sh[1]); t.set(x - 1, y + 1, sh[1]); } }
  }
  t.rect(6, 13, 4, 3, sh[0]); t.rect(7, 13, 2, 3, sh[1]);
}

/** Command. Coral block: rounded polyp pits on a lit surface. */
function coralBlock(t, c, r) {
  const cl = cells(r, 5), sh = tones(c, [-0.55, -0.2, 0.15, 0.45]);
  t.each((x, y) => {
    const i = y * N + x, d = cl.d1[i];
    return d < 0.28 ? sh[0] : d < 0.5 ? sh[2] : cl.d2[i] - d < 0.5 ? sh[1] : sh[3 - (cl.id[i] % 2)];
  });
}

/** Command. A mushroom: dome cap, stem, pale mottling. */
function mushroom(spot, stemCol) {
  return (t, c) => {
    const cap = tn(c), st = tones(stemCol, [-0.5, 0, 0.4]);
    t.rect(6, 9, 4, 7, st[1]); t.rect(6, 9, 1, 7, st[2]); t.rect(9, 9, 1, 7, st[0]);
    t.ellipse(7.5, 9, 6.4, 6.2, (nd, dx, dy) => dy > 0.3 ? null : nd > 0.7 ? cap[1] : dx < -1.5 && dy < -1 ? cap[4] : dy < -2.5 ? cap[3] : dx > 2 ? cap[2] : cap[3]);
    for (let x = 2; x < 14; x++) t.set(x, 9, x % 2 ? cap[0] : cap[1]);
    for (const [x, y] of spot) t.set(x, y, shade(c, 0.9));
  };
}

/** Command. Puffball: a pale round mushroom with a few pores. */
function puffball(t, c) {
  const sh = tn(c);
  t.rect(7, 11, 3, 5, sh[1]); t.rect(7, 11, 1, 5, sh[2]);
  t.ellipse(8, 9, 5.4, 5.2, (nd, dx, dy) => nd > 0.72 ? sh[1] : dx < -1 && dy < -1 ? sh[4] : sh[3]);
  for (const [x, y] of [[6, 6], [9, 8], [7, 10], [10, 6]]) t.set(x, y, sh[0]);
}

/** Command. A carpet tile: ragged coverage of two tones on clear ground (cutout), so the block below shows through. */
function carpet({cover = 0.6, ds = [-0.5, 0, 0.35, 0.6], dots = null, rows = false}) {
  return (t, c, r) => {
    const f = fbm(r, OCT_FINE), g = noise(r, 8), sh = tones(c, ds), keepBelow = [...f].sort((a, b) => a - b)[Math.floor(256 * (1 - cover))];
    t.each((x, y) => {
      const i = y * N + x;
      if (f[i] < keepBelow) return [0, 0, 0, CLEAR];
      const q = g[i];
      return sh[rows ? ((x + y) % 3 === 0 ? 0 : 2) : q > 0.72 ? 3 : q < 0.28 ? 0 : 1 + (f[i] > 0.6 ? 1 : 0)];
    });
    if (dots) for (let i = 0; i < dots.n; i++) { const x = ri(r, N), y = ri(r, N); t.set(x, y, dots.col(i)); if (dots.size > 1) t.set(x + 1, y, dots.col(i)); }
  };
}

/** Command. Pebbles: a few rounded stones on clear ground. */
function pebbles(t, c, r) {
  const sh = tn(c, [-0.6, -0.2, 0.2, 0.55]);
  for (const [x, y, rx, ry] of [[3, 4, 2.4, 1.8], [10, 3, 2.8, 2], [7, 9, 3, 2.2], [13, 11, 2.2, 1.8], [3, 13, 2.6, 1.8], [10, 14, 2.4, 1.6]]) t.ellipse(x, y, rx, ry, (nd, dx, dy) => nd > 0.7 ? sh[0] : dx < -0.5 && dy < -0.3 ? sh[3] : sh[1 + ((x + y) % 2)]);
}

/** Command. Shells: two small spiral shells and a fan shell. */
function shells(t, c, r) {
  const sh = tn(c, [-0.5, -0.1, 0.25, 0.55]);
  t.ellipse(4, 5, 2.6, 2.2, (nd, dx) => nd > 0.7 ? sh[0] : dx < 0 ? sh[3] : sh[2]); t.set(4, 5, sh[0]);
  t.ellipse(11, 11, 3, 2.4, (nd, dx, dy) => nd > 0.7 ? sh[0] : (Math.floor(dx * 1.4) + Math.floor(dy)) % 2 ? sh[2] : sh[3]);
  for (const [x, y] of [[9, 3], [10, 3], [12, 4]]) t.set(x, y, sh[3]);
  t.ellipse(5, 13, 2, 1.6, (nd) => nd > 0.6 ? sh[1] : sh[3]);
}

/** Command. Small rocks: three grey stones in a cluster. */
function rocks(t, c, r) {
  const sh = tn(c, [-0.6, -0.2, 0.15, 0.5]);
  for (const [x, y, rx, ry] of [[5.5, 12, 4, 3.4], [11, 13, 3.4, 2.8], [8, 9.5, 3, 2.6]]) t.ellipse(x, y, rx, ry, (nd, dx, dy) => nd > 0.72 ? sh[0] : dx < -0.5 && dy < -0.5 ? sh[3] : sh[1 + (nd < 0.3 ? 1 : 0)]);
  t.set(8, 8, sh[3]); t.set(4, 10, sh[3]);
}

/** Command. Driftwood: grey weathered branches in a pile. */
function driftwood(t, c) {
  const sh = tn(c, [-0.6, -0.2, 0.2, 0.5]);
  for (const [x0, y0, x1, y1] of [[1, 14, 13, 10], [3, 11, 15, 13], [5, 8, 11, 14]]) { t.line(x0, y0, x1, y1, sh[2]); t.line(x0, y0 + 1, x1, y1 + 1, sh[1]); t.set(x1, y1, sh[3]); }
  t.line(7, 10, 5, 5, sh[2]); t.set(5, 5, sh[3]); t.line(10, 11, 13, 7, sh[2]); t.set(13, 7, sh[3]);
}

/** Command. Hanging roots: pale strands from the top edge. */
function hangingRoots(t, c, r) {
  const sh = tn(c, [-0.5, -0.1, 0.3, 0.6]);
  [[2, 9], [5, 14], [8, 7], [11, 15], [14, 10]].forEach(([x, len], i) => {
    for (let y = 0; y < len; y++) { const xx = x + (y > 4 && i % 2 ? 1 : 0) - (y > 9 ? 1 : 0); t.set(xx, y, y % 3 ? sh[1] : sh[2]); if (y % 5 === 3) t.set(xx + 1, y + 1, sh[3]); }
  });
}

/** Command. Willow strand: long hanging stems with tapering leaves. */
function willowStrand(t, c, r) {
  const sh = tn(c);
  [[3, 15], [7, 12], [11, 15], [14, 10]].forEach(([x, len], i) => {
    for (let y = 0; y < len; y++) {
      const xx = x + Math.round(Math.sin(y * 0.5 + i) * 0.9);
      t.set(xx, y, sh[1]);
      if (y % 2 === 1 && y > 2) { const d = (y + i) % 4 < 2 ? 1 : -1; t.set(xx + d, y, sh[2 + (y % 4 === 1 ? 1 : 0)]); if (y % 4 === 1) t.set(xx + 2 * d, y + 1, sh[4]); }
    }
  });
}

/** Command. Agave: a rosette of thick pointed leaves. */
function agave(t, c) {
  const sh = tn(c);
  for (const a of [-1.15, -0.75, -0.35, 0, 0.35, 0.75, 1.15]) {
    const len = 8 - Math.abs(a) * 3;
    for (let s = 0; s <= len; s++) { const x = 7.5 + Math.sin(a) * s * 1.1, y = 14.5 - Math.cos(a) * s * 0.95 + (Math.abs(a) > 0.7 ? s * 0.15 : 0); const w = s < len * 0.6 ? 1 : 0; t.set(x, y, sh[s > len - 2 ? 4 : 3]); if (w) { t.set(x + 1, y, sh[2]); t.set(x - 1, y, sh[1]); } }
  }
  t.rect(6, 13, 4, 3, sh[1]); t.rect(7, 13, 2, 3, sh[2]);
}

/** Command. Prickly pear: stacked flat oval pads with pale spines and a red fruit. */
function pricklyPear(t, c) {
  const sh = tn(c), spine = [232, 226, 190];
  const pad = (cx, cy, rx, ry) => t.ellipse(cx, cy, rx, ry, (nd, dx, dy) => nd > 0.7 ? sh[1] : dx < -1 && dy < -1 ? sh[4] : sh[2 + (nd < 0.3 ? 1 : 0)]);
  pad(7, 12.5, 5, 3.4); pad(5, 7.5, 3.6, 3.2); pad(11, 6.5, 3.4, 3);
  for (const [x, y] of [[6, 12], [9, 13], [4, 7], [6, 8], [11, 6], [10, 7], [8, 11]]) t.set(x, y, spine);
  t.ellipse(11, 4, 1.6, 1.4, (nd) => nd > 0.6 ? [150, 46, 70] : [214, 84, 110]);
}

/** Command. Cactus flower on top of a cactus: a pink bloom with yellow centre. */
function cactusFlower(t, c) {
  const sh = tn(c);
  t.ellipse(8, 11.5, 4, 3.2, (nd, dx, dy) => nd > 0.65 ? sh[1] : dy < -1 ? sh[4] : sh[3]);
  t.ellipse(8, 11.5, 1.4, 1.2, () => [246, 214, 106]); t.set(8, 8, sh[3]); t.set(5, 9, sh[2]); t.set(11, 9, sh[2]);
}

/** Command. Barrel cactus side: green ribs with pale spine dots; top: a dome seen from above with a ring of spines and a flower. */
function barrelSide(t, c, r) {
  const sh = tn(c);
  t.each((x, y) => sh[clamp([3, 2, 1, 0][x & 3] - (noise(r, 8)[y * N + x] > 0.88 ? 1 : 0), 0, 4)]);
  for (let y = 0; y < N; y += 4) for (let x = 0; x < N; x += 4) { const yy = y + ((x >> 2) & 1) * 2; t.set(x, yy, [232, 224, 184]); t.set(x + 1, yy, [172, 164, 132]); }
}
function barrelTop(t, c) {
  const sh = tn(c);
  t.each((x, y) => {
    const d = Math.hypot(x - 7.5, y - 7.5), ang = Math.atan2(y - 7.5, x - 7.5);
    if (d > 7.8) return sh[0];
    if (d > 5.4 && Math.round(ang / (Math.PI / 4)) * (Math.PI / 4) - ang < 0.2) return [232, 224, 184];
    return sh[d < 2 ? 4 : d < 4.5 ? 3 : 2];
  });
  t.ellipse(7.5, 7.5, 2, 2, (nd) => nd > 0.5 ? [232, 110, 150] : [246, 214, 106]);
}

/** Command. Bamboo side: green stalk with a node every few pixels; top: a hollow ring. */
function bambooSide(t, c, r) {
  const sh = tn(c);
  t.each((x, y) => {
    const node = y % 8 === 7 || y % 8 === 0;
    if (node) return x % 4 === 0 ? sh[0] : sh[1];
    return sh[x % 4 === 0 ? 3 : x % 4 === 1 ? 2 : x % 4 === 2 ? 2 : 1];
  });
  for (let i = 0; i < 3; i++) { const x = ri(r, N), y = ri(r, N); t.set(x, y, sh[4]); }
}
function bambooTop(t, c) {
  const sh = tn(c);
  t.each((x, y) => { const d = Math.hypot(x - 7.5, y - 7.5); return d < 2.6 ? [58, 70, 40] : d < 4 ? sh[3] : sh[2]; });
}

/** Command. Bamboo leaves: slim long leaves in tufts at the top of a stalk. */
function bambooLeaf(t, c, r) {
  const sh = tn(c);
  for (const [x0, y0, dx, dy] of [[8, 14, -6, -6], [8, 13, 6, -5], [8, 12, -4, -9], [8, 11, 5, -9], [8, 10, 0, -9], [8, 15, -7, -2], [8, 15, 7, -1]]) {
    t.line(x0, y0, x0 + dx, y0 + dy, sh[2]); t.line(x0 + 1, y0, x0 + dx + 1, y0 + dy + 1, sh[1]); t.set(x0 + dx, y0 + dy, sh[4]);
  }
}

/** Columns of the hanging strands of a willow sapling, and the row each strand ends on (uneven, like real willow). */
const WILLOW_STRANDS = [[3, 12], [5, 14], [11, 13], [13, 11]];

/** Command. Willow sapling crown: a small dome at the top of the stalk with leafy strands that hang straight down from it. */
function willowCrown(t, sh) {
  t.rect(5, 2, 7, 2, sh[3]); t.rect(6, 1, 5, 1, sh[4]); t.rect(4, 4, 9, 1, sh[2]);
  for (const [x, end] of WILLOW_STRANDS) {
    t.line(8, 4, x, 5, sh[2]);
    for (let y = 5; y <= end; y++) t.set(x, y, y % 2 ? sh[3] : sh[1]);
    t.set(x + (x < 8 ? 1 : -1), end - 1, sh[2]);
  }
}

/** Command. A sapling: stalk with leaves, shaped by species (cone, fronds, round leaves, hanging willow strands). */
function sapling(t, c, r, name) {
  const sh = tn(c);
  const cone = name.includes("pine") || name.includes("redwood") || name.includes("juniper");
  const stem = tn([120, 90, 60]);
  if (name.includes("palm")) { stalk(t, 8, 8, 9, stem); fronds(t, c, r, {count: 5, len: 6, droop: 3}); return; }
  stalk(t, 8, 8, cone ? 12 : 7, stem);
  if (name.includes("willow")) { willowCrown(t, sh); return; }
  if (cone) { for (let k = 0; k < 4; k++) { const y = 3 + k * 3, w = k + 1; for (let x = -w; x <= w; x++) t.set(8 + x, y + (k ? 1 : 0), Math.abs(x) === w ? sh[1] : x < 0 ? sh[3] : sh[2]); } t.set(8, 2, sh[4]); return; }
  const leaf = (x, y, side) => t.ellipse(x, y, 3, 1.8, (nd, dx) => nd > 0.6 ? sh[1] : dx * side > 0 ? sh[4] : sh[3]);
  leaf(5.5, 9, -1); leaf(10.5, 7, 1); leaf(5.5, 5, -1); leaf(10.5, 3.5, 1); t.rect(7, 2, 2, 2, sh[4]);
}

/** Command. Hanging fruit: a short stem from the top edge and a few fruits of one kind. */
function fruitSprite(kind) {
  return (t, c, r) => {
    const sh = tn(c), stem = tn([96, 130, 64]);
    const spots = kind === "coconut" ? [[8, 9, 5]] : kind === "cone" ? [[5, 8, 3], [10, 10, 3]] : [[4, 9, 3], [10, 8, 3], [8, 13, 3]];
    for (const [x, y, size] of spots) {
      t.line(x + 1, 0, x + 1, y - 2, stem[1]);
      if (kind === "acorn") { t.ellipse(x + 1, y + 1.4, 2.2, 2.6, (nd, dx, dy) => nd > 0.7 ? sh[1] : dy < -0.8 ? sh[1] : dx < 0 ? sh[4] : sh[3]); t.rect(x - 1, y - 1, 5, 2, [122, 90, 52]); t.set(x + 1, y - 2, stem[0]); }
      else if (kind === "cone") { for (let k = 0; k < 6; k++) { const w = k < 3 ? k + 1 : 6 - k; for (let dx = -w; dx <= w; dx++) t.set(x + 1 + Math.round(dx * 0.6), y - 1 + k, (dx + k) % 2 ? sh[2] : sh[3]); } t.set(x + 1, y + 4, sh[1]); }
      else if (kind === "coconut") { t.ellipse(7.5, y, 5, 4.6, (nd, dx, dy) => nd > 0.72 ? sh[1] : dx < -1 && dy < -1 ? sh[4] : sh[2]); t.set(6, y, sh[0]); t.set(8, y - 1, sh[0]); t.set(7, y + 1, sh[0]); t.ellipse(7.5, 4, 3, 2.2, (nd) => nd > 0.6 ? sh[1] : sh[3]); }
      else if (kind === "apple") { t.ellipse(x + 1, y + 1, 2.8, 2.6, (nd, dx, dy) => nd > 0.7 ? sh[0] : dx < -0.6 && dy < -0.4 ? sh[4] : sh[2]); t.set(x + 2, y - 2, stem[3]); }
      else { t.ellipse(x + 0.5, y + 1, 1.9, 1.9, (nd, dx, dy) => nd > 0.7 ? sh[0] : dx < 0 && dy < 0 ? sh[4] : sh[2]); t.ellipse(x + 3.5, y + 2, 1.9, 1.9, (nd, dx, dy) => nd > 0.7 ? sh[0] : dx < 0 && dy < 0 ? sh[4] : sh[2]); }
      void size;
    }
  };
}

/** Icicle ramp (deep blue to bright), the milky white of trapped air, the glint of a bubble or drop; ripples every ICE_RIPPLE_STEP rows; milky streaks per tile. */
const ICE_RAMP = [[70, 124, 182], [104, 160, 208], [146, 196, 230], [188, 224, 245], [214, 238, 250]], ICE_MILK = [240, 248, 253], ICE_GLINT = [250, 253, 255];
const ICE_RIPPLE_STEP = 5, ICE_RIPPLE_ROW = 2, ICE_STREAKS = 5, ICE_BUBBLES = 2, ICE_EDGE_COLUMNS = 2, ICE_TIP_WHITEN = 0.45;
/** Rows of milky streaks: shortest length and extra length range. */
const ICE_STREAK_MIN = 4, ICE_STREAK_EXTRA = 6;

/**
 * Command. Icicle: clear bluish core with deeper blue at the edges, milky white streaks of trapped air, ripples that run around it every few rows, a few
 * air bubbles. One constant alpha (a blend tile). Wraps vertically, so stacked pieces continue each other.
 */
function icicle(t, c, r) {
  const sh = ICE_RAMP, lv = rankLevels(noise(r, 4, 2), [0.3, 0.4, 0.3]);
  t.each((x, y) => {
    const edge = x < ICE_EDGE_COLUMNS || x >= N - ICE_EDGE_COLUMNS ? 1 : 0;
    const ripple = y % ICE_RIPPLE_STEP === ICE_RIPPLE_ROW && ((x + y) & 3) ? 1 : 0;
    return [...sh[clamp(lv[y * N + x] + 1 + ripple - edge, 0, sh.length - 1)], ICICLE_ALPHA];
  });
  for (let i = 0; i < ICE_STREAKS; i++) {
    const x = ri(r, N), y = ri(r, N), len = ICE_STREAK_MIN + ri(r, ICE_STREAK_EXTRA);
    for (let k = 0; k < len; k++) { t.set(x, y + k, ICE_MILK, ICICLE_ALPHA); t.set(x + 1, y + k, sh[4], ICICLE_ALPHA); }
  }
  for (let i = 0; i < ICE_BUBBLES; i++) { const x = ri(r, N), y = ri(r, N); t.set(x, y, ICE_GLINT, ICICLE_ALPHA); t.set(x, y + 1, sh[0], ICICLE_ALPHA); }
}

/** Command. The pointed end of an icicle: whiter and thinner-looking toward the tip, with a drop about to fall. */
function icicleTip(t, c, r) {
  icicle(t, c, r);
  t.each((x, y) => [...mix(t.get(x, y), ICE_MILK, ICE_TIP_WHITEN * y / (N - 1)), ICICLE_ALPHA]);
  t.set(7, N - 3, ICE_GLINT, ICICLE_ALPHA); t.set(7, N - 2, ICE_RAMP[1], ICICLE_ALPHA);
}

/** Command. Tall meadow, dry, lush, cool, frost: tufts of blades differing in height, density and tip colour. */
const TUFTS = {
  grass_short: {n: 9, lo: 3, hi: 6, lean: 0.4},
  grass_tall: {n: 8, lo: 9, hi: 15, lean: 0.55, tip: [226, 214, 140]},
  grass_dry: {n: 8, lo: 6, hi: 13, lean: 0.7, tip: [236, 222, 160]},
  grass_lush: {n: 9, lo: 6, hi: 12, lean: 0.4},
  grass_cool: {n: 8, lo: 5, hi: 11, lean: 0.5},
  grass_frost: {n: 8, lo: 4, hi: 10, lean: 0.5, tip: [240, 246, 250]},
};

/**
 * Command (allocates). The painter table of the nature tiles.
 *
 * @param {Record<string, Function>} R - recipes built so far (the standing bark painters are looked up here)
 * @returns {Record<string, Function>} tile name to painter (tile, colour, rng, name); every tile of blockdefs.js has one
 */
export function natureTileRecipes(R) {
  const P = {};
  const add = (names, fn, cutout = false) => { for (const n of names) { P[n] = fn; if (cutout) NATURE_CUTOUT.add(n); } };

  // ground
  for (const k of ["turf_lush", "turf_dry", "turf_cool"]) { add([`${k}_top`], turfTop); add([`${k}_side`], cappedSide(R, 3, 2)); }
  add(["humus_top"], humusTop); add(["humus_side"], cappedSide(R, 3, 3)); add(["needle_floor_top"], needleTop);

  // woods
  for (const s of ["redwood", "acacia", "palm", "baobab", "cherry", "willow", "cypress", "snag", "juniper"]) {
    add([`${s}_log_side`], (t, c, r) => barkTile(t, c, r, s)); add([`${s}_log_top`], logTop);
  }
  for (const k of ["oak", "pine", "cloud", "bog", "redwood", "snag"]) {
    add([`${k}_log_side_h`], (t, c, r) => {
      const base = `${k}_log_side`, tmp = new Pixmap(new Uint8ClampedArray(TILE_BYTES), true);
      R[base] ? R[base](tmp, baseColor(base), r, base) : P[base](tmp, baseColor(base), r, base);
      transposeInto(tmp, t);
    });
  }
  const leafStyles = {oak_leaves_lime: ["oak"], oak_leaves_deep: ["oak"], pine_leaves_blue: ["pine"], redwood_leaves: ["pine"], juniper_leaves: ["pine"], cypress_leaves: ["pine", "cypress"],
    willow_leaves: ["oak", "willow"], palm_leaves: ["oak", "palm"], acacia_leaves: ["oak", "acacia"], baobab_leaves: ["oak", "baobab"],
    leaves_red: ["ember", "autumn"], leaves_amber: ["ember", "autumn"], leaves_gold: ["ember", "autumn"], blossom_white_leaves: ["blossom"]};
  for (const [name, [style, accent]] of Object.entries(leafStyles)) add([name], leafTile(style, accent), true);
  add(["cap_brown"], (t, c, r) => {
    surface(t, r, c, {oct: OCT_SOFT, amp: 0.9});
    [[3, 3, 1.8], [11, 5, 2.2], [6, 11, 2.1], [14, 13, 1.7]].forEach(([x, y, rad]) => t.ellipse(x, y, rad, rad, (nd, dx, dy) => nd > 0.6 || dy > 0.5 ? shade([226, 204, 170], -0.3) : [226, 204, 170]));
  });
  add(["bamboo_side"], bambooSide); add(["bamboo_top"], bambooTop); add(["bamboo_leaf"], bambooLeaf, true);

  // fruit
  for (const k of ["acorn", "cone", "coconut", "apple", "cherry"]) add([`fruit_${k}`], fruitSprite(k), true);

  // grass, ferns, clover
  for (const [name, o] of Object.entries(TUFTS)) add([name], (t, c, r) => blades(t, c, r, o), true);
  add(["fern_big"], (t, c, r) => fronds(t, c, r, {count: 7, len: 12, droop: 1.8}), true);
  add(["bracken"], (t, c, r) => fronds(t, c, r, {count: 6, len: 9, droop: 1.4}), true);
  add(["clover"], (t, c, r) => {
    const sh = tn(c);
    for (const [x, y] of [[4, 12], [10, 11], [7, 7], [12, 5], [3, 5]]) { for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1]]) t.ellipse(x + dx * 1.6, y + dy * 1.6, 1.8, 1.5, (nd) => nd > 0.6 ? sh[1] : sh[3]); t.set(x, y, sh[2]); t.line(x, y + 1, x, 15, sh[1]); }
    t.set(7, 5, [240, 236, 226]); t.set(8, 5, [240, 236, 226]);
  }, true);
  for (const k of Object.keys(FLOWER_HEADS)) add([`flower_${k}`], (t, c, r) => FLOWER_HEADS[k](t, tn(c), r), true);

  // bushes
  for (const [name, accent] of Object.entries(BUSH)) add([name], (t, c, r) => { bushBody(t, c, r); accent(t, c, r); }, true);

  // water
  add(["cattail"], cattail, true); add(["lily_pad"], lilyPad, true); add(["seaweed"], seaweed(false), true); add(["kelp"], seaweed(true), true);
  for (const k of ["pink", "blue", "orange"]) { add([`coral_fan_${k}`], coralFan, true); add([`coral_${k}`], coralBlock); }

  // mushrooms, carpets, small rocks
  add(["mushroom_brown"], mushroom([[4, 6], [8, 5], [11, 7]], [226, 214, 190]), true); add(["puffball"], puffball, true);
  add(["litter_oak"], carpet({cover: 0.7, dots: {n: 5, size: 2, col: i => (i % 2 ? [190, 120, 54] : [150, 96, 50])}}), true);
  add(["litter_maple"], carpet({cover: 0.7, dots: {n: 5, size: 2, col: i => (i % 2 ? [214, 84, 52] : [236, 164, 66])}}), true);
  add(["litter_gold"], carpet({cover: 0.7, dots: {n: 5, size: 2, col: i => (i % 2 ? [236, 196, 70] : [196, 140, 50])}}), true);
  add(["pine_needles"], carpet({cover: 0.8, rows: true}), true);
  add(["moss_patch"], carpet({cover: 0.72, ds: [-0.5, -0.1, 0.3, 0.6]}), true);
  add(["petals_pink"], carpet({cover: 0.4, ds: [-0.3, 0, 0.3, 0.5], dots: {n: 6, size: 2, col: i => (i % 2 ? [248, 214, 226] : [234, 160, 190])}}), true);
  add(["petals_white"], carpet({cover: 0.4, ds: [-0.3, 0, 0.3, 0.5], dots: {n: 6, size: 2, col: i => (i % 2 ? [252, 248, 246] : [226, 218, 224])}}), true);
  add(["starfish"], starfish, true); add(["kelp_wrack"], kelpWrack, true); add(["sea_glass"], seaGlass, true); add(["crab_burrow"], crabBurrow, true);
  add(["bird_tracks"], birdTracks, true); add(["anemone"], anemone, true); add(["nest_top"], nestTop); add(["nest_side"], nestSide);
  add(["pebbles"], pebbles, true); add(["beach_shells"], shells, true); add(["rock_small"], rocks, true); add(["driftwood"], driftwood, true);
  add(["hanging_roots"], hangingRoots, true); add(["willow_strand"], willowStrand, true);

  // desert
  add(["agave"], agave, true); add(["prickly_pear"], pricklyPear, true); add(["cactus_flower"], cactusFlower, true);
  add(["cactus_barrel_side"], barrelSide); add(["cactus_barrel_top"], barrelTop);

  // saplings and ice
  for (const k of ["oak", "pine", "birch", "maple", "cherry", "palm", "redwood", "acacia", "willow", "juniper"]) add([`sapling_${k}`], sapling, true);
  add(["icicle"], icicle); add(["icicle_tip"], icicleTip);
  return P;
}
