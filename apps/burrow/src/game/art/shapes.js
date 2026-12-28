/**
 * Small drawing helpers shared by the creature and NPC painters: palettes, shaded balls and slabs, eyes, a pose descriptor.
 * Light comes from the top left: a lighter rim top-left, a darker rim bottom-right. Everything is drawn facing RIGHT (the scene mirrors).
 */
import {PixelArt, shade, mix} from "./pixel.js";

const DARK_SHADE = -0.32;  // body shadow tone
const LIGHT_SHADE = 0.3;  // body highlight tone
const OUTLINE_SHADE = -0.62;  // the 1 px outline is a much darker shade of the main colour (not black)
const AURA_ALPHA = "30";  // hex alpha of a glow halo
const EYE_WHITE = "#ffffff", PUPIL = "#1c1626";
const SMALL_RADIUS = 1.6;  // below this a ball is one flat colour: shading would not show
const SOLID_ALPHA = 128;  // pixels at least this opaque are body; fainter ones are glow
const SWAY_PERIOD = 2;  // frames in a two-frame idle bob

/**
 * Pure function. A colour set from a main colour: dark and light tones, an accent and the outline colour.
 *
 * @param {string} main "#rrggbb"
 * @param {string} [light] highlight colour (default: lighter main)
 * @param {string} [accent] feature colour such as spots, glow or crest (default: the highlight)
 * @returns {{m: string, d: string, l: string, a: string, o: string, eye: string, pupil: string, glow: string}}
 * @example palette("#7ad4ff").o // "#2e5161"
 */
export function palette(main, light = shade(main, LIGHT_SHADE), accent = light) {
  return {m: main, d: shade(main, DARK_SHADE), l: light, a: accent, o: shade(main, OUTLINE_SHADE), eye: EYE_WHITE, pupil: PUPIL, glow: accent + AURA_ALPHA};
}

/**
 * Pure function. Describe a pose frame for the painters.
 * kind: "cycle" (idle, walk, crawl, fly, swim: looping motion), "prep" (crouch, windup: anticipation), "act" (jump, rush, dive, fire: the action itself),
 * "dazed", "disguise", "reveal".
 *
 * @param {string} name the pose key (the part of a frame key before `_<i>`)
 * @param {number} i frame index within the pose
 * @param {number} n frame count of the pose
 * @returns {{name: string, kind: string, i: number, n: number, phase: number, odd: boolean}} phase is i / n (0..1); odd is true on odd frames
 * @example poseInfo("walk", 1, 4) // {name: "walk", kind: "cycle", i: 1, n: 4, phase: 0.25, odd: true}
 */
export function poseInfo(name, i, n) {
  const kind = {crouch: "prep", windup: "prep", jump: "act", rush: "act", dive: "act", fire: "act", dazed: "dazed", disguise: "disguise", reveal: "reveal"}[name] ?? "cycle";
  return {name, kind, i, n, phase: i / n, odd: i % SWAY_PERIOD === 1};
}

/** Command. A shaded ellipse: dark base, main colour inset toward the top left, small highlight. */
export function ball(a, cx, cy, rx, ry, P) {
  a.ellipse(cx, cy, rx, ry, P.d);
  if (rx < SMALL_RADIUS || ry < SMALL_RADIUS) return a.ellipse(cx, cy, rx, ry, P.m);
  a.ellipse(cx - 0.6, cy - 0.6, rx - 0.9, ry - 0.9, P.m);
  a.ellipse(cx - rx * 0.35, cy - ry * 0.4, Math.max(0.8, rx * 0.3), Math.max(0.8, ry * 0.25), P.l);
  return a;
}

/** Command. A shaded rectangle: light top and left rim, dark bottom and right rim. */
export function slab(a, x, y, w, h, P) {
  a.rect(x, y, w, h, P.m);
  if (w < 3 || h < 3) return a;
  a.rect(x, y, w, 1, P.l).rect(x, y, 1, h, P.l).rect(x, y + h - 1, w, 1, P.d).rect(x + w - 1, y, 1, h, P.d);
  return a.px(x + w - 1, y, P.m).px(x, y + h - 1, P.m);
}

/** Command. A soft glow halo behind a point. */
export function aura(a, cx, cy, rx, ry, P) { return a.ellipse(cx, cy, rx, ry, P.glow); }

/** Command. An eye facing right: size 2 is a white 2x2 block with a pupil on its right, size 1 is one dark dot. */
export function eye(a, x, y, size = 2, P = {eye: EYE_WHITE, pupil: PUPIL}) {
  if (size === 1) return a.px(x, y, P.pupil);
  return a.rect(x, y, 2, 2, P.eye).px(x + 1, y + 1, P.pupil);
}

/** Command. A glowing eye (a lit dot, used by spirits and golems). */
export function glowEye(a, x, y, P) { return a.rect(x, y, 2, 1, P.a).px(x, y, "#ffffff"); }

/** Command. A leg or limb as a vertical line of width 1 or 2 from (x, y0) to (x + dx, y1). */
export function limb(a, x, y0, dx, y1, c, width = 1) {
  a.line(x, y0, x + dx, y1, c);
  if (width > 1) a.line(x + 1, y0, x + dx + 1, y1, c);
  return a;
}

/** Command. A triangle spike from base points to a tip. */
export function spike(a, x0, y0, x1, y1, tx, ty, c) { return a.poly([[x0, y0], [x1, y1], [tx, ty]], c); }

/** Command. Sparkle crosses (spores, stars, dizzy marks) at the given points. */
export function sparks(a, points, c) { for (const [x, y] of points) a.px(x, y, c).px(x - 1, y, c).px(x + 1, y, c).px(x, y - 1, c).px(x, y + 1, c); return a; }

/**
 * Command. One pixel outline around the opaque body only: glow halos (translucent pixels) get no outline of their own, so they stay soft.
 * Pixels with alpha below SOLID_ALPHA that touch a solid pixel (4-neighbourhood) are painted in the outline colour.
 */
function outlineSolid(a, c) {
  const solid = (x, y) => a.get(x, y)[3] >= SOLID_ALPHA, edge = [];
  for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) {
    if (solid(x, y)) continue;
    if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) edge.push([x, y]);
  }
  for (const [x, y] of edge) { const i = (y * a.w + x) * 4; a.data[i + 3] = 0; a.px(x, y, c); }
  return a;
}

/**
 * Command. Make `a.line` and `a.px` accept fractional coordinates by rounding them. PixelArt's Bresenham loop only stops on integer end points (a fractional one never ends)
 * and a fractional pixel index writes nothing; painters compute positions from fractions of the box size, so every call goes through this.
 */
function roundCoords(a) {
  const line = a.line.bind(a), px = a.px.bind(a);
  a.line = (x0, y0, x1, y1, c) => line(Math.round(x0), Math.round(y0), Math.round(x1), Math.round(y1), c);
  a.px = (x, y, c) => px(Math.round(x), Math.round(y), c);
}

/**
 * Query. Paint a finished sprite: create a w x h canvas, run the painter, add the outline. Painters get the canvas, palette and the hit box rectangle
 * (bottom centre of the canvas, one row above the bottom so the outline fits).
 *
 * @param {number} w canvas width (sprite size)
 * @param {number} h canvas height
 * @param {[number, number]} hit hit box [width, height]
 * @param {object} P palette
 * @param {(a: PixelArt, box: {x: number, y: number, w: number, h: number}) => void} paint
 * @returns {PixelArt}
 */
export function render(w, h, hit, P, paint) {
  const a = new PixelArt(w, h), box = {x: Math.round((w - hit[0]) / 2), y: h - 1 - hit[1], w: hit[0], h: hit[1]};
  roundCoords(a);
  paint(a, box);
  return outlineSolid(a, P.o);
}

export {mix, shade, PixelArt};
