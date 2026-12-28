/**
 * Shared helpers for the 16 x 16 item icons (icon_*.js). Every icon painter is `(a, ctx) => void`, drawing into a 16 x 16 PixelArt.
 * `ctx` = {key, tier, kind, set, P, seed}: P is the icon palette, seed a hash of the item key (so painters can vary details without Math.random);
 * each painter file keeps per-item style options in its own LOOKS tables.
 *
 * Diagonal items (swords, spears, picks, boomerangs...) are drawn in a rotated frame: u runs from the grip corner (bottom left) to the tip corner (top right),
 * k is the diagonal lane (positive = upper left = the lit side). One lane is a one-pixel staircase; three lanes read as a two-pixel-wide blade.
 */
import {PixelArt, shade, mix} from "./pixel.js";
import {hash2, hashString} from "../rng.js";

export {PixelArt, shade, mix, hash2};

export const ICON = 16;
const DIAG = Math.SQRT1_2;
const DEEP_SHADE = -0.3;  // the deep tone under the dark tone
const OUTLINE_SHADE = -0.55;  // the outline is a much darker shade of the dark tone, not black
const GLINT_SHADE = 0.6;  // the glint tone: the light tone pushed toward white
const SEED_SCALE = 1000;
export const TIP_U = 19.8;  // u of the tip pixel (14, 1); the outline fills the corner
export const GRIP_BROWN = ["#8a5a32", "#5e3a1e", "#b07a48"];  // leather and wood grips, the same on every weapon
export const WHITE = "#ffffff";
const CORD = "#e8dcb4", DARK_CORE = "#1c1636";

/**
 * Pure function. An icon palette from [main, dark, light]: adds the deep tone x, the outline o and the glint h.
 *
 * @example iconPalette(["#d98a4e", "#a85f2c", "#f0a874"]).m // "#d98a4e"
 */
export const iconPalette = ([m, d, l]) => ({m, d, l, x: shade(d, DEEP_SHADE), o: shade(d, OUTLINE_SHADE), h: shade(l, GLINT_SHADE)});

/**
 * Query. Build the painter context of an item.
 *
 * @param {{key: string, tier?: number, kind?: string, set?: string, icon: {c?: string[], state?: number}}} item
 * @returns {{key: string, tier: number, kind: string, set: string|undefined, P: object, seed: number}}
 */
export function makeCtx(item) {
  return {key: item.key, tier: item.tier ?? 0, kind: item.kind, set: item.set, P: iconPalette(item.icon.c), seed: hashString(item.key)};
}

/** Pure function. A new empty 16 x 16 icon. */
export const newIcon = () => new PixelArt(ICON, ICON);

/** Pure function. Deterministic number 0..1 for an item: `i` picks which of its random numbers. @example rnd({seed: 5}, 1) === rnd({seed: 5}, 1) // true */
export const rnd = (ctx, i) => (hash2(i, 77, ctx.seed) % SEED_SCALE) / SEED_SCALE;

/** Pure function. Deterministic integer 0..n-1 for an item. @example pick({seed: 5}, 1, 3) // 0, 1 or 2, the same every call */
export const pick = (ctx, i, n) => Math.floor(rnd(ctx, i) * n);

/** Pure function. The u and k of pixel (x, y) in the diagonal frame. @example diag(0, 15) // {u: 0, k: 1} */
export const diag = (x, y) => ({u: (x - y + 15) * DIAG, k: 16 - x - y});

/** Pure function. Value of a number-or-function option at u. @example at(3, 10) // 3 */
const at = (v, u) => (typeof v === "function" ? v(u) : v);

/** Pure function. The default three-tone lane colour: light on the top lane, dark on the bottom lane, main between. */
export const laneTone = P => (k, lo, hi) => (k === hi ? P.l : k === lo ? P.d : P.m);

/**
 * Command. Draw a band along the diagonal axis: pixels with u0 <= u <= u1 and lo <= k - bend(u) <= hi.
 *
 * @param {PixelArt} a
 * @param {{u0: number, u1: number, lo: number|Function, hi: number|Function, bend?: number|Function, tone: Function}} o `lo` and `hi` are lane numbers (or functions of u),
 *   `bend` shifts the whole band sideways (a curved blade), `tone(k, lo, hi, u)` picks the colour (null skips the pixel)
 */
export function beam(a, {u0, u1, lo, hi, bend = 0, tone}) {
  for (let y = 0; y < ICON; y++) for (let x = 0; x < ICON; x++) {
    const {u, k} = diag(x, y);
    if (u < u0 || u > u1) continue;
    const b = at(bend, u), l = at(lo, u), h = at(hi, u), rel = Math.round(k - b);
    if (rel < l || rel > h) continue;
    const c = tone(rel, l, h, u);
    if (c) a.px(x, y, c);
  }
  return a;
}

/** Command. Paint every pixel from its diagonal-frame position: `fn(u, k, x, y)` returns a colour or null to skip. */
export function paintDiag(a, fn) {
  for (let y = 0; y < ICON; y++) for (let x = 0; x < ICON; x++) {
    const {u, k} = diag(x, y), c = fn(u, k, x, y);
    if (c) a.px(x, y, c);
  }
  return a;
}

/** Pure function. The pixel [x, y] nearest to diagonal-frame position (u, k). @example pixelAt(0.7071, 0) // [1, 15] */
export const pixelAt = (u, k) => {
  const t = u / DIAG;
  return [Math.round((t + 1 - k) / 2), Math.round((31 - k - t) / 2)];
};

/**
 * Command. A bar across the diagonal axis at u (a guard, a collar): lanes -half..half, `steps` pixels thick (1 is a thin staircase line, 2 a solid band).
 * `tone(k, lo, hi)` picks the colour.
 */
export function crossBar(a, u, half, tone, steps = 2) {
  const t0 = Math.round(u / DIAG);
  return paintDiag(a, (pu, k) => {
    const t = Math.round(pu / DIAG);
    return t >= t0 && t < t0 + steps && Math.abs(k) <= half ? tone(k, -half, half) : null;
  });
}

/** Pure function. A taper: lanes shrink toward the tip. Returns (u) => lane limit, `max` far from the tip down to 0 at the tip. @example taper(2, 20, 2)(10) // 2 */
export const taper = (max, tip, step = 2) => u => Math.max(0, Math.min(max, Math.floor((tip - u) / step)));

/** Command. A pommel or any single pixel on the diagonal axis at pixel (x, y) with a one-pixel highlight. */
export function dot(a, x, y, c) { return a.px(x, y, c); }

/** Command. A short diagonal-axis line of lane k from u0 to u1 in one colour (a fuller, a vein). */
export function ridge(a, u0, u1, k, c) {
  return beam(a, {u0, u1, lo: k, hi: k, tone: () => c});
}

/** Command. Finish an icon: the dark outline around the silhouette. */
export function finishIcon(a, P) { return a.outline(P.o); }

/** Command. A shaded round ball: dark base, main inset up-left, a light spot. */
export function orbBall(a, cx, cy, r, P) {
  a.circle(cx, cy, r, P.d);
  a.circle(cx - 0.5, cy - 0.5, r - 0.9, P.m);
  if (r >= 2) a.px(Math.round(cx - r * 0.45), Math.round(cy - r * 0.45), P.l);
  if (r >= 3) a.px(Math.round(cx - r * 0.45) - 1, Math.round(cy - r * 0.45) + 1, P.l);
  return a;
}

/** Command. Stamp an ASCII bitmap: rows of characters, `.` and space are empty, every other character is looked up in `colors`. */
export function stamp(a, rows, x, y, colors) {
  rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== "." && ch !== " ") { if (!colors[ch]) throw new Error(`stamp: no colour for "${ch}"`); a.px(x + i, y + j, colors[ch]); } }));
  return a;
}

/** Pure function. The `m d l x h o` letters mapped to a palette, plus `w` white, `b` `B` grip browns, `c` cream cord and `k` void black, for stamp(). @example stampColors({m: "#111111"}).m // "#111111" */
export const stampColors = P => ({...P, w: WHITE, b: GRIP.m, B: GRIP.d, c: CORD, k: DARK_CORE});

/** Command. Stamp an ASCII bitmap centred in the 16 x 16 icon (rounded down), with an optional offset. */
export function stampCentered(a, rows, colors, dx = 0, dy = 0) {
  const w = Math.max(...rows.map(r => r.length));
  return stamp(a, rows, Math.floor((ICON - w) / 2) + dx, Math.floor((ICON - rows.length) / 2) + dy, colors);
}

/** Command. Scatter `count` pixels of one colour inside a box, only onto pixels that are already part of the icon. */
export function speckle(a, ctx, box, c, count, salt = 0) {
  for (let i = 0; i < count; i++) {
    const x = box[0] + (hash2(i, salt + 1, ctx.seed) % box[2]), y = box[1] + (hash2(i, salt + 2, ctx.seed) % box[3]);
    if (a.solid(x, y)) a.px(x, y, c);
  }
  return a;
}

/** Command. Make every pixel inside a circle fully transparent (a hole: PixelArt.px cannot erase). */
export function cutCircle(a, cx, cy, r) {
  for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) < r) a.data[(y * a.w + x) * 4 + 3] = 0;
  return a;
}

/** Command. A sparkle cross of five pixels, the centre brightest. */
export function sparkle(a, x, y, c, centre = WHITE) {
  return a.px(x - 1, y, c).px(x + 1, y, c).px(x, y - 1, c).px(x, y + 1, c).px(x, y, centre);
}

/** Command. A shaded rectangle: light top and left edge, dark bottom and right edge. */
export function plate(a, x, y, w, h, P) {
  a.rect(x, y, w, h, P.m);
  if (w > 2 && h > 2) a.rect(x, y, w, 1, P.l).rect(x, y, 1, h, P.l).rect(x, y + h - 1, w, 1, P.d).rect(x + w - 1, y, 1, h, P.d);
  return a;
}

/** Command. Overwrite only the pixels of the icon that already exist inside a polygon (decals on a shape). */
export function paintOn(a, points, c) {
  const layer = new PixelArt(a.w, a.h).poly(points, c);
  for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) if (a.solid(x, y) && layer.solid(x, y)) a.px(x, y, c);
  return a;
}

/** Pure function. A palette from one colour (dark and light tones are shades of it). @example paletteFrom("#808080").d // "#4d4d4d" */
export const paletteFrom = c => iconPalette([c, shade(c, -0.38), shade(c, 0.3)]);

/** Pure function. Mix two palettes tone by tone. @example mixPalette(iconPalette(["#000000", "#000000", "#000000"]), iconPalette(["#ffffff", "#ffffff", "#ffffff"]), 1).m // "#ffffff" */
export const mixPalette = (A, B, t) => ({m: mix(A.m, B.m, t), d: mix(A.d, B.d, t), l: mix(A.l, B.l, t), x: mix(A.x, B.x, t), o: mix(A.o, B.o, t), h: mix(A.h, B.h, t)});

/** Pure function. The grip palette as an icon palette. */
export const GRIP = iconPalette(GRIP_BROWN);
