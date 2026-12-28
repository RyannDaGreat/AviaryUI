/**
 * Shared drawing helpers for the object, tree and plant painters (obj_*.js): palettes, wood and stone pieces, flames, gems, gears, leaf clumps.
 * Every painter draws into a PixelArt with light from the top left: light rim top and left, dark rim bottom and right, then a 1 px dark outline.
 */
import {PixelArt, mix, shade} from "./pixel.js";
import {hash2} from "../rng.js";
import {slab, ball} from "./shapes.js";
import {PAL} from "../data/items/kit.js";
import {TILE} from "../consts.js";

export {slab, ball, hash2, mix, shade, PixelArt, TILE};

const DEEP_SHADE = -0.3;  // the fourth tone: deeper than the dark tone
const OUTLINE_SHADE = -0.62;  // outline colour: a much darker shade of the dark tone, not pure black
const FLAME_MID = 0.5, FLAME_CORE = 0.88;  // how far toward white the middle and the heart of a flame are
const FLAME_LAYERS = [{k: 1, tip: 0, drop: 0}, {k: 0.62, tip: 0.3, drop: 0.15}, {k: 0.3, tip: 0.55, drop: 0.35}];  // size, tip height (share of h) and drop of each layer
const WOOD_STYLES = [PAL.hazel, PAL.wood_rime, PAL.wood_mire, PAL.wood_sky];  // furniture wood by tile state: hazel, rimefir, mire, skywood
const SKIN_LIGHT = 0.3;  // default highlight when a definition gives only two colours

/**
 * Pure function. A palette from three colours: main (m), dark (d), light (l), plus a deeper dark (x) and the outline colour (o).
 *
 * @example pal("#b87c44", "#6a4222", "#d09a5c").o // "#28190d"
 */
export const pal = (m, d, l) => ({m, d, l, x: shade(d, DEEP_SHADE), o: shade(d, OUTLINE_SHADE)});

/** Pure function. Palette of a tile definition: its colours [main, dark, light?]. @example palOf({c: ["#7b8290", "#5a6070"]}).m // "#7b8290" */
export const palOf = def => pal(def.c[0], def.c[1], def.c[2] ?? shade(def.c[0], SKIN_LIGHT));

const FROM_DARK = -0.38, FROM_LIGHT = 0.3;  // tones of a palette made from one colour

/** Pure function. Palette from one main colour: dark and light tones are shades of it. @example palFrom("#808080").d // "#4f4f4f" */
export const palFrom = c => pal(c, shade(c, FROM_DARK), shade(c, FROM_LIGHT));

/** Pure function. Wood palette for a furniture state: 0 hazel, 1 rimefir, 2 mire, 3 skywood (anything higher wraps). @example woodPal(1).m // "#b5a58a" */
export const woodPal = state => pal(...WOOD_STYLES[state % WOOD_STYLES.length]);

/** Pure function. A deterministic number 0..1 from coordinates and a seed. @example rnd(1, 2, 3) // a number in [0, 1) */
export const rnd = (x, y, seed = 0) => (hash2(x, y, seed) % 10000) / 10000;

/** Command. Finish a painter: add the dark outline around the silhouette and return the image. */
export function finish(a, P) {
  return a.outline(P.o);
}

/** Command. Make one pixel fully transparent (PixelArt.px cannot erase). */
export function erase(a, x, y) {
  if (x >= 0 && y >= 0 && x < a.w && y < a.h) a.data[(y * a.w + x) * 4 + 3] = 0;
  return a;
}

/** Command. Make a rectangle fully transparent. */
export function clearRect(a, x, y, w, h) {
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) erase(a, x + i, y + j);
  return a;
}

/** Command. Draw with `paint(layer)` onto a transparent layer, then copy only the layer pixels that fall on opaque pixels of `a` (facets and highlights that stay inside a shape). */
export function paintWithin(a, paint) {
  const layer = new PixelArt(a.w, a.h);
  paint(layer);
  for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) if (a.solid(x, y) && layer.solid(x, y)) a.px(x, y, layer.get(x, y));
  return a;
}

/** Command. A wood board: shaded slab with a dark seam line every `seam` rows (0 = none) so it reads as planks. */
export function board(a, x, y, w, h, P, seam = 0) {
  slab(a, x, y, w, h, P);
  if (seam) for (let r = seam; r < h - 1; r += seam) a.rect(x + 1, y + r, w - 2, 1, P.d);
  return a;
}

/** Command. A square post: light left column, dark right column, main between. */
export function post(a, x, y, w, h, P) {
  a.rect(x, y, w, h, P.m).rect(x, y, 1, h, P.l).rect(x + w - 1, y, 1, h, P.d);
  return a;
}

/** Command. Scatter `count` single pixels of a colour inside a rectangle, deterministic from the seed. With `onlySolid` only pixels that land on the shape are painted. */
export function dots(a, x, y, w, h, c, count, seed, onlySolid = false) {
  for (let i = 0; i < count; i++) {
    const px = x + (hash2(i, 1, seed) % w), py = y + (hash2(i, 2, seed) % h);
    if (!onlySolid || a.solid(px, py)) a.px(px, py, c);
  }
  return a;
}

/**
 * Pure function. Flame colours from a base colour: [outer, middle, heart].
 *
 * @example flameColors("#ff8000") // ["#eb7600", "#ffc080", "#fff0e0"]
 */
export const flameColors = c => [shade(c, -0.08), mix(c, "#ffffff", FLAME_MID), mix(c, "#ffffff", FLAME_CORE)];

/**
 * Command. A teardrop flame: a round bulb under a pointed tip, three nested layers (outer, middle, heart).
 *
 * @param {PixelArt} a
 * @param {number} cx centre x (use a whole number for an even width, a half for an odd one)
 * @param {number} top y of the tip
 * @param {number} h total height
 * @param {number} hw half width of the bulb
 * @param {string[]} colors [outer, middle, heart], see flameColors
 * @param {number} [lean=0] px the tip leans to the right (negative: left); makes a flame look alive
 */
export function flame(a, cx, top, h, hw, colors, lean = 0) {
  const bulb = top + h - hw;  // y of the bulb centre
  FLAME_LAYERS.forEach(({k, tip, drop}, i) => {
    const r = hw * k, cy = bulb + hw * drop;
    a.ellipse(cx, cy, r, r, colors[i]);
    a.poly([[cx - r, cy], [cx + lean * (1 - tip), top + h * tip], [cx + r, cy]], colors[i]);
  });
  return a;
}

/** Command. A faceted diamond gem centred (cx, cy) with half sizes (rw, rh): light left facet, dark right facet, bright core glint. */
export function gem(a, cx, cy, rw, rh, P) {
  a.poly([[cx, cy - rh], [cx + rw, cy], [cx, cy + rh], [cx - rw, cy]], P.m);
  a.poly([[cx, cy - rh], [cx - rw, cy], [cx, cy + rh]], P.l);
  a.poly([[cx, cy - rh], [cx + rw, cy], [cx, cy + rh]], P.d);
  a.poly([[cx, cy - rh], [cx - rw * 0.4, cy - rh * 0.2], [cx, cy + rh * 0.3], [cx + rw * 0.4, cy - rh * 0.2]], P.m);
  return a;
}

/** Command. A cog: a disc with `teeth` square teeth around it and a hole in the middle. */
export function cog(a, cx, cy, r, teeth, P) {
  for (let i = 0; i < teeth; i++) {
    const t = (i / teeth) * Math.PI * 2, tx = Math.round(cx + Math.cos(t) * (r + 1)), ty = Math.round(cy + Math.sin(t) * (r + 1));
    a.rect(tx - 1, ty - 1, 2, 2, P.m);
  }
  ball(a, cx, cy, r, r, P);
  a.circle(cx, cy, Math.max(1, r * 0.35), P.x);
  return a;
}

/**
 * Command. A clump of leaves: overlapping shaded balls at given [x, y, r] positions, back to front.
 * Then leaf specks: dark ones low and right, light ones high and left.
 */
export function leafClump(a, balls, P, seed) {
  for (const [x, y, r] of balls) ball(a, x, y, r, r, P);
  for (const [x, y, r] of balls) {
    for (let i = 0; i < r; i++) {
      const dx = (hash2(i, x, seed) % (r * 2)) - r, dy = (hash2(i, y, seed) % (r * 2)) - r;
      if (dx * dx + dy * dy > r * r * 0.7 || !a.solid(x + dx, y + dy)) continue;
      a.px(x + dx, y + dy, dx + dy < 0 ? P.l : P.d);
    }
  }
  return a;
}

/**
 * Command. Volume shading for a finished silhouette: opaque pixels with empty space within `depth` px below turn dark (colour d),
 * those with empty space within `depth` px above or to the left turn light (colour l). Only repaints the fill colour `m`.
 */
export function rimShade(a, P, depth = 2) {
  const copy = a.crop(0, 0, a.w, a.h), same = (x, y) => { const p = copy.get(x, y); return p[3] > 0; };
  for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) {
    if (!same(x, y)) continue;
    let low = false, high = false;
    for (let k = 1; k <= depth; k++) { low ||= !same(x, y + k) || !same(x + k, y); high ||= !same(x, y - k) || !same(x - k, y); }
    if (low) a.px(x, y, P.d); else if (high) a.px(x, y, P.l);
  }
  return a;
}

/** Pure function. [x, y] points on a quadratic curve from p0 through control c to p1 in `steps` segments. @example curve([0, 0], [4, 0], [4, 4], 2) // [[0, 0], [3, 1], [4, 4]] */
export function curve(p0, c, p1, steps) {
  return Array.from({length: steps + 1}, (_, i) => {
    const t = i / steps, u = 1 - t;
    return [Math.round(u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0]), Math.round(u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1])];
  });
}

/** Command. Draw a polyline through points in colour c. */
export function path(a, points, c) {
  for (let i = 1; i < points.length; i++) a.line(points[i - 1][0], points[i - 1][1], points[i][0], points[i][1], c);
  return a;
}
