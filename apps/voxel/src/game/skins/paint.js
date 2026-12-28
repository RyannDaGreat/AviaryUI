/**
 * The skin painter: pure functions that turn a box's size, base colour and part skin (skins/index.js documents the spec) into pixel-art
 * texels at the blocks' density, 16 per block. Nothing here touches three.js, the GPU or the DOM.
 *
 * A box is painted in its own texel grid: nx, ny, nz texels along x, y, z. Every face texel maps to the surface voxel (ix, iy, iz) under
 * it (x from the left side, y from the feet, z from the front), so coats and marks are 3D: a stripe runs on across an edge, a corner
 * texel is the same colour on both faces it touches, and "the lowest two rows" means the same thing on every side.
 *
 * Colour changes are OKLab lightness steps (dL, 0..1 scale) through the block art's own shade ramp (textures/color.js `shade`: shadows
 * lean blue-violet, lights warm), so a step looks the same on a white sheep and a black horse. Coats keep to about +-0.02..0.04 dL
 * (4 to 10 percent of value); marks are where the contrast goes.
 */
import {hex as hexRgb, shade} from "../textures/color.js";
import {skinMaterialByte} from "../textures/materials.js";

/**
 * The alpha a coat paints into the skin atlas: 255 (matt) for every coat but these, which carry a material (textures/materials.js skinMaterialByte,
 * shaders/mob.js): metal is a brushed metal, crystal a smooth glassy dielectric. The only place a creature gets a highlight and a reflection.
 */
export const COAT_ALPHA = {metal: skinMaterialByte(1, 0.6), crystal: skinMaterialByte(0, 0.8)};
const MATT_ALPHA = 255;

/** Texels per block, the same as the block tiles (textures/core.js TILE_SIZE): creatures sit next to blocks at one pixel density. */
export const TEXELS_PER_BLOCK = 16;
/** The shade ramp of a colour covers dL from -RAMP_SPAN to +RAMP_SPAN in RAMP_STEPS steps each way (cached; shade() is slow per texel). */
const RAMP_SPAN = 0.4, RAMP_STEPS = 40;
/** OKLab lightness that one full shade() step moves, dark and light (textures/color.js SHADOW_L, LIGHT_L). */
const SHADE_DARK_L = 0.2, SHADE_LIGHT_L = 0.15;
/** Top-to-bottom gradient of every side face (dL from the top row to the bottom row): a hint of the ambient shading a mob texture paints in. */
const SIDE_GRADIENT = 0.024;
/** Absolute-colour marks get this share of the coat's variation, so a patch is not a flat sticker. */
const MARK_GRAIN = 0.5;

/** Face order of three.js BoxGeometry: +x, -x, +y, -y, +z, -z. In the creature models the front is -z and the left is -x. */
export const FACE_NAMES = ["right", "left", "top", "bottom", "back", "front"];
const SIDES = ["right", "left", "back", "front"];

/* ---------- hashing ---------- */

/**
 * Pure function. A 32-bit hash of four integers, in [0, 1).
 * @example hash4(1, 2, 3, 4) === hash4(1, 2, 3, 4) // true
 * @example hash4(1, 2, 3, 4) !== hash4(2, 2, 3, 4) // true
 */
export function hash4(a, b, c, d) {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x9e3779b1) ^ Math.imul(d | 0, 0x85ebca77);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/**
 * Pure function. 32-bit hash of a string (seeds a part from its kind and name).
 * @example hashText("dog|body") === hashText("dog|body") // true
 */
export function hashText(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h | 0;
}

/** Pure function. Signed noise in [-1, 1) of a voxel. @example Math.abs(snoise(0, 0, 0, 1)) < 1 // true */
const snoise = (x, y, z, s) => hash4(x, y, z, s) * 2 - 1;

/* ---------- geometry of a box's texel grid ---------- */

/**
 * Pure function. Texel count along a box edge of `len` blocks (at least one).
 * @example texels(0.28) // 4 (a dog's head is 4 texels wide)
 * @example texels(0.02) // 1 (a wing is one texel thick)
 * @example texels(1, 16 * 1.15) // 18 (a model drawn 1.15 times bigger keeps 16 texels per world block)
 */
export const texels = (len, perUnit = TEXELS_PER_BLOCK) => Math.max(1, Math.round(len * perUnit));

/**
 * Pure function. Width and height (texels) of each face of a box nx x ny x nz, in FACE_NAMES order. Sides are as wide as the box is
 * deep or wide and as tall as it is high; the top and bottom are nx by nz.
 * @example faceSizes(4, 5, 6) // [[6, 5], [6, 5], [4, 6], [4, 6], [4, 5], [4, 5]]
 */
export const faceSizes = (nx, ny, nz) => [[nz, ny], [nz, ny], [nx, nz], [nx, nz], [nx, ny], [nx, ny]];

/**
 * Pure function. The surface voxel under texel (col, row) of a face, with the face's texel grid as three.js lays it out (row 0 is the
 * face's top edge; on the top face row 0 is the front edge, on the bottom face the back edge; seen from outside, columns run left to right).
 *
 * @param {number} face - 0..5, FACE_NAMES order
 * @param {number} col @param {number} row
 * @param {number} nx @param {number} ny @param {number} nz
 * @returns {number[]} [ix, iy, iz]: x from the left side, y from the bottom, z from the front
 *
 * @example voxelOf(5, 0, 0, 4, 5, 6) // [3, 4, 0] (front face, top-left as you look at it: the creature's right side, top, front)
 * @example voxelOf(3, 0, 0, 4, 5, 6) // [0, 0, 5] (bottom face, row 0 is the back)
 * @example voxelOf(0, 0, 4, 4, 5, 6) // [3, 0, 5] (right side, column 0 is the back)
 */
export function voxelOf(face, col, row, nx, ny, nz) {
  switch (face) {
    case 0: return [nx - 1, ny - 1 - row, nz - 1 - col];
    case 1: return [0, ny - 1 - row, col];
    case 2: return [col, ny - 1, row];
    case 3: return [col, 0, nz - 1 - row];
    case 4: return [col, ny - 1 - row, nz - 1];
    default: return [nx - 1 - col, ny - 1 - row, 0];
  }
}

/* ---------- coats: the base pattern, a dL per surface voxel ---------- */

/**
 * The coats. Each takes t = {ix, iy, iz, nx, ny, nz, face, seed} and returns a dL (OKLab lightness step) for that texel at amount 1.
 * Values are kept within about +-0.04 so a coat reads as a material, not a pattern. Rows run up the sides; on the top and bottom faces
 * "rows" run front to back (feathers and scales overlap toward the tail).
 */
export const COATS = {
  /** Gentle mottled grain: the default for anything without a skin. */
  grain: t => 0.014 * snoise(t.ix, t.iy, t.iz, t.seed) + 0.01 * snoise(t.ix >> 1, t.iy >> 1, t.iz >> 1, t.seed + 1),
  /** Fur: hairs run downward (each column of texels has its own shade), with a few darker strands. */
  fur: t => {
    const column = 0.016 * snoise(t.ix, 0, t.iz, t.seed), hair = 0.012 * snoise(t.ix, t.iy, t.iz, t.seed + 1);
    const strand = hash4(t.ix, t.iy >> 1, t.iz, t.seed + 2) < 0.08 ? -0.03 : 0;
    return column + hair + strand + (t.face === 2 ? 0.008 : 0);
  },
  /** Short fur on a big animal (horse, deer, lion): calmer streaks. */
  hide: t => 0.01 * snoise(t.ix, 0, t.iz, t.seed) + 0.01 * snoise(t.ix, t.iy, t.iz, t.seed + 1) + (hash4(t.ix >> 1, t.iy, t.iz >> 1, t.seed + 2) < 0.06 ? -0.022 : 0),
  /** Wool: 2-texel tufts, lit on top and shadowed at their lower edge, each tuft a little different. */
  wool: t => {
    const flat = t.face === 2 || t.face === 3, v = flat ? t.iz : t.iy, u = flat ? t.ix : t.ix + t.iz, shift = (v >> 1) & 1;
    const right = (u + shift) & 1, low = flat ? v & 1 : 1 - (v & 1); // which quarter of its tuft the texel is in
    return 0.016 * snoise((u + shift) >> 1, v >> 1, t.face, t.seed) + (low && right ? -0.034 : !low && !right ? 0.022 : 0);
  },
  /** Feathers: rows two texels tall, each feather two texels wide with a soft dark lower edge, rows offset like shingles. */
  feather: t => {
    const flat = t.face === 2 || t.face === 3, v = flat ? t.iz : t.ny - 1 - t.iy, u = flat ? t.ix : t.ix + t.iz;
    const row = v >> 1, edge = (v & 1) === 1, cell = (u + (row & 1)) >> 1;
    const vane = 0.014 * snoise(cell, row, t.face, t.seed);
    const notch = ((u + (row & 1)) & 1) === 0;
    return vane + (edge ? (notch ? -0.02 : -0.036) : 0.01);
  },
  /** Scales: offset rows of small plates with a dark seam under each row. */
  scale: t => {
    const flat = t.face === 2 || t.face === 3, v = flat ? t.iz : t.iy, u = flat ? t.ix : t.ix + t.iz;
    const plate = 0.016 * snoise((u + (v & 1)) >> 1, v, t.face, t.seed);
    return plate + ((u + v) & 1 ? 0.012 : -0.008) + ((v % 3) === 0 ? -0.022 : 0);
  },
  /** Bare skin: very calm, with a few soft blotches. */
  skin: t => 0.008 * snoise(t.ix, t.iy, t.iz, t.seed) + (hash4(t.ix >> 1, t.iy >> 1, t.iz >> 1, t.seed + 1) < 0.14 ? -0.018 : 0),
  /** Thick wrinkled hide (elephant, rhino, hippo): short dark creases across the grain. */
  wrinkle: t => 0.01 * snoise(t.ix, t.iy, t.iz, t.seed) + (hash4(t.ix >> 1, t.iy, t.iz >> 1, t.seed + 1) < 0.18 ? -0.026 : 0),
  /** Horn, hoof, beak and tusk: growth rings along the height. */
  horn: t => 0.008 * snoise(t.ix, t.iy, t.iz, t.seed) + ((t.iy & 1) ? 0.016 : -0.012),
  /** Shell plates: three-texel plates with dark seams. */
  shell: t => {
    const seam = (t.ix % 3 === 0 && t.face !== 0 && t.face !== 1) || t.iy % 3 === 0 || (t.iz % 3 === 0 && t.face !== 4 && t.face !== 5);
    return 0.018 * snoise(Math.floor(t.ix / 3), Math.floor(t.iy / 3), Math.floor(t.iz / 3), t.seed) + (seam ? -0.034 : 0.008);
  },
  /** Rock: lumpy grain with a few cracks. */
  stone: t => 0.022 * snoise(t.ix, t.iy, t.iz, t.seed) + 0.014 * snoise(t.ix >> 1, t.iy >> 1, t.iz >> 1, t.seed + 1) + (hash4(t.ix, t.iy, t.iz, t.seed + 2) < 0.06 ? -0.05 : 0),
  /** Chitin: hard bands with a lit top row. */
  chitin: t => 0.008 * snoise(t.ix, t.iy, t.iz, t.seed) + (t.iy % 3 === 2 ? 0.03 : t.iy % 3 === 0 ? -0.016 : 0),
  /** Metal: brushed rows, plate seams every four rows, a rivet at each plate corner. */
  metal: t => {
    const seam = t.iy % 4 === 0, rivet = t.iy % 4 === 1 && (t.ix + t.iz) % 4 === 1;
    return 0.01 * snoise(0, t.iy, t.face, t.seed) + 0.006 * snoise(t.ix, t.iy, t.iz, t.seed + 1) + (seam ? -0.03 : rivet ? 0.04 : 0);
  },
  /** Crystal: diagonal facets. */
  crystal: t => ((t.ix + t.iy + t.iz) & 3) < 2 ? 0.03 : -0.016,
  /** Woven cloth: a fine checker with a little noise. */
  cloth: t => ((t.ix + t.iy + t.iz) & 1 ? 0.01 : -0.01) + 0.008 * snoise(t.ix, t.iy, t.iz, t.seed),
  /** Knitting (scarves, caps): columns of stitches, every other row a shade darker. */
  knit: t => ((t.ix + t.iz + (t.iy & 1)) & 1 ? 0.016 : -0.014) + (t.iy & 1 ? 0 : -0.008),
  /** Leather: calm with fine creases. */
  leather: t => 0.01 * snoise(t.ix, t.iy, t.iz, t.seed) + (hash4(t.ix, t.iy, t.iz, t.seed + 1) < 0.08 ? -0.024 : 0),
  /** Wood: grain streaks up the height. */
  wood: t => 0.024 * snoise(t.ix, 0, t.iz, t.seed) + 0.008 * snoise(t.ix, t.iy >> 2, t.iz, t.seed + 1),
  /** Leaf: a dark midrib along the longer flat axis and side veins. */
  leaf: t => {
    const alongX = t.nx >= t.nz, mid = alongX ? t.iz === (t.nz >> 1) : t.ix === (t.nx >> 1);
    const vein = alongX ? (t.ix + Math.abs(t.iz - (t.nz >> 1))) % 3 === 0 : (t.iz + Math.abs(t.ix - (t.nx >> 1))) % 3 === 0;
    return 0.01 * snoise(t.ix, t.iy, t.iz, t.seed) + (mid ? -0.04 : vein ? -0.018 : 0.006);
  },
  /** Mushroom cap: speckled. */
  cap: t => 0.012 * snoise(t.ix, t.iy, t.iz, t.seed) + (hash4(t.ix, t.iy, t.iz, t.seed + 1) < 0.08 ? 0.05 : 0),
  /** Jelly and slime: calm, with a few bright glints near the top. */
  jelly: t => 0.008 * snoise(t.ix, t.iy, t.iz, t.seed) + (t.iy >= t.ny - 2 && hash4(t.ix, t.iy, t.iz, t.seed + 1) < 0.12 ? 0.04 : 0),
  /** Smooth (ghosts, paint): barely any variation. */
  smooth: t => 0.006 * snoise(t.ix, t.iy, t.iz, t.seed),
  /** Flat: none (eyes, glints, lamps). */
  flat: () => 0,
};

/* ---------- colour ---------- */

/** Ramps by base colour key. */
const RAMPS = new Map();

/**
 * Query (cached). The shade ramp of an sRGB colour: RAMP_STEPS * 2 + 1 colours for dL from -RAMP_SPAN to +RAMP_SPAN.
 * @param {number[]} rgb - sRGB 0..255
 * @returns {number[][]}
 */
function rampOf(rgb) {
  const key = rgb.join(",");
  let r = RAMPS.get(key);
  if (!r) {
    r = [];
    for (let i = -RAMP_STEPS; i <= RAMP_STEPS; i++) { const dL = i / RAMP_STEPS * RAMP_SPAN; r.push(shade(rgb, dL < 0 ? dL / SHADE_DARK_L : dL / SHADE_LIGHT_L)); }
    RAMPS.set(key, r);
  }
  return r;
}

/**
 * Pure function (cached ramps). An sRGB colour moved by an OKLab lightness step.
 * @param {number[]} rgb - sRGB 0..255
 * @param {number} dL - lightness step, -0.4..0.4 (clamped)
 * @returns {number[]} sRGB 0..255
 * @example shadeBy([120, 90, 60], 0).map(Math.round) // [120, 90, 60]
 * @example shadeBy([120, 90, 60], -0.1)[0] < 120 // true
 */
export function shadeBy(rgb, dL) {
  const i = Math.round(Math.max(-RAMP_SPAN, Math.min(RAMP_SPAN, dL)) / RAMP_SPAN * RAMP_STEPS) + RAMP_STEPS;
  return rampOf(rgb)[i];
}

/** Pure function. sRGB channel (0..255) to linear 0..1. @example toLinear(255) // 1 */
export const toLinear = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };

/* ---------- marks ---------- */

/** Pure function. Whether a mark applies to a face (a `faces` list, or its default). */
const onFace = (mark, face, fallback) => (mark.faces ?? fallback).includes(FACE_NAMES[face]);

/**
 * Pure function. How many rows a band covers on a box: a number, or "auto" (2 on boxes at least 6 texels long that way, else 1, none under 3).
 * @example bandRows("auto", 8) // 2
 * @example bandRows("auto", 4) // 1
 * @example bandRows("auto", 2) // 0
 * @example bandRows(3, 8) // 3
 */
export const bandRows = (rows, n) => rows === "auto" ? (n >= 6 ? 2 : n >= 3 ? 1 : 0) : rows;

/**
 * Pure function. Whether a surface voxel is inside a band along one side of the box: within `rows` texels of that side.
 * @example inBand("bottom", 2, [0, 1, 0], [4, 8, 4]) // true
 * @example inBand("bottom", 2, [0, 5, 0], [4, 8, 4]) // false
 * @example inBand("front", 1, [2, 5, 0], [4, 8, 4]) // true
 */
export function inBand(side, rows, [ix, iy, iz], [nx, ny, nz]) {
  switch (side) {
    case "bottom": return iy < rows;
    case "top": return iy >= ny - rows;
    case "front": return iz < rows;
    case "back": return iz >= nz - rows;
    case "left": return ix < rows;
    case "right": return ix >= nx - rows;
    default: throw new Error(`skins: no band side "${side}"`);
  }
}

/**
 * Pure function. Where a pixel-art block starts on a face: `at` is [col, row]; "c" centres it, a negative number counts from the right or
 * the bottom edge.
 * @example artOrigin(["c", 1], [3, 2], [7, 6]) // [2, 1]
 * @example artOrigin([-1, -1], [2, 1], [8, 8]) // [6, 7] (flush with the right and bottom edges)
 * @example artOrigin(undefined, [2, 2], [6, 6]) // [2, 2] (centred both ways)
 */
export function artOrigin(at = ["c", "c"], [w, h], [fw, fh]) {
  const axis = (a, n, f) => a === "c" ? Math.floor((f - n) / 2) : a < 0 ? f - n + a + 1 : a;
  return [axis(at[0], w, fw), axis(at[1], h, fh)];
}

/**
 * Pure function. Whether a decal (a block of the box given as shares of its size: x from the left side, y from the bottom, z from the front) covers a surface voxel. Each side
 * of the block is rounded to whole texels, and a block thinner than a texel along an axis takes the texel at its middle, so a small marking (an eye 0.05 across) is one whole
 * texel and never none. The depth is counted too: a block that stops short of this face does not paint it.
 *
 * @param {{lo: number[], hi: number[]}} decal
 * @param {number[]} voxel - [ix, iy, iz]
 * @param {number[]} n - [nx, ny, nz] texels of the box
 * @example decalCovers({lo: [0.4, 0.5, 0], hi: [0.6, 0.8, 0.05]}, [2, 6, 0], [5, 10, 8]) // true (an eye-sized block on the front face)
 * @example decalCovers({lo: [0.4, 0.5, 0], hi: [0.6, 0.8, 0.05]}, [2, 6, 7], [5, 10, 8]) // false (the back face is not touched)
 * @example decalCovers({lo: [0.41, 0.5, 0], hi: [0.45, 0.55, 0.02]}, [2, 5, 0], [5, 10, 8]) // true (thinner than a texel: the texel at its middle)
 */
export function decalCovers({lo, hi}, voxel, n) {
  return voxel.every((i, a) => {
    const i0 = Math.round(lo[a] * n[a]), i1 = Math.round(hi[a] * n[a]);
    if (i1 > i0) return i >= i0 && i < i1;
    return i === Math.min(n[a] - 1, Math.floor((lo[a] + hi[a]) / 2 * n[a]));
  });
}

/**
 * Pure function. Applies one mark to a texel: returns the new {rgb, dL, abs} (abs: the colour was set outright).
 *
 * Marks: {band, rows, c}, {face, c}, {inset, c, border}, {spots, chance, size, faces}, {stripes, period, width, axis, faces}, {px, on, at, pal, mirror}, {decal: {lo, hi}, c} (a model part turned into paint, skins/flatdetail.js).
 * c is a number (an OKLab lightness step) or "#rrggbb" (a colour).
 *
 * @param {object} mark
 * @param {object} t - {ix, iy, iz, nx, ny, nz, face, col, row, fw, fh, seed}
 * @param {{rgb: number[], dL: number, abs: boolean}} cur
 * @returns {{rgb: number[], dL: number, abs: boolean}}
 *
 * @example applyMark({band: "bottom", rows: 1, c: -0.1}, {ix: 0, iy: 0, iz: 0, nx: 2, ny: 4, nz: 2, face: 0, col: 0, row: 3, fw: 2, fh: 4, seed: 1}, {rgb: [100, 100, 100], dL: 0, abs: false}).dL // -0.1
 * @example applyMark({face: "top", c: "#ffffff"}, {ix: 0, iy: 3, iz: 0, nx: 2, ny: 4, nz: 2, face: 2, col: 0, row: 0, fw: 2, fh: 2, seed: 1}, {rgb: [100, 100, 100], dL: 0.02, abs: false}) // {rgb: [255, 255, 255], dL: 0.02, abs: true}
 */
export function applyMark(mark, t, cur) {
  const n = [t.nx, t.ny, t.nz], v = [t.ix, t.iy, t.iz];
  let hit = null; // the c to apply, when the mark covers this texel
  if (mark.band) {
    const rows = bandRows(mark.rows ?? "auto", mark.band === "bottom" || mark.band === "top" ? t.ny : mark.band === "front" || mark.band === "back" ? t.nz : t.nx);
    if (rows > 0 && inBand(mark.band, rows, v, n) && onFace(mark, t.face, FACE_NAMES)) hit = mark.c;
  } else if (mark.face) {
    if ([mark.face].flat().includes(FACE_NAMES[t.face])) hit = mark.c;
  } else if (mark.inset) {
    const b = mark.border ?? 1;
    if (FACE_NAMES[t.face] === mark.inset && t.col >= b && t.row >= b && t.col < t.fw - b && t.row < t.fh - b) hit = mark.c;
  } else if (mark.spots !== undefined) {
    const s = mark.size ?? 2;
    const cell = hash4(Math.floor(t.ix / s), Math.floor(t.iy / s), Math.floor(t.iz / s), t.seed + 7) < (mark.chance ?? 0.2);
    if (cell && hash4(t.ix, t.iy, t.iz, t.seed + 8) < 0.85 && onFace(mark, t.face, [...SIDES, "top"])) hit = mark.spots;
  } else if (mark.stripes !== undefined) {
    const axis = {x: 0, y: 1, z: 2}[mark.axis ?? "z"], across = axis === 1 ? t.ix + t.iz : t.iy; // stripes wobble a texel with the other axis
    const p = v[axis] + (hash4(across >> 1, axis, 0, t.seed + 9) < 0.35 ? 1 : 0);
    if (p % (mark.period ?? 4) < (mark.width ?? 1) && onFace(mark, t.face, [...SIDES, "top"])) hit = mark.stripes;
  } else if (mark.px) {
    if (FACE_NAMES[t.face] === mark.on) {
      const w = Math.max(...mark.px.map(r => r.length)), h = mark.px.length, [x0, y0] = artOrigin(mark.at, [w, h], [t.fw, t.fh]);
      const pick = col => { const ch = mark.px[t.row - y0]?.[col - x0]; return ch && ch !== "." ? mark.pal[ch] : undefined; };
      hit = pick(t.col) ?? (mark.mirror ? pick(t.fw - 1 - t.col) : undefined);
    }
  } else if (mark.decal) {
    if (decalCovers(mark.decal, v, n)) hit = mark.c;
  } else throw new Error(`skins: unknown mark ${JSON.stringify(mark)}`);
  if (hit === undefined || hit === null) return cur;
  if (typeof hit === "number") return {rgb: cur.rgb, dL: cur.dL + hit, abs: cur.abs};
  return {rgb: hexRgb(hit), dL: cur.dL, abs: true};
}

/* ---------- painting a box ---------- */

/**
 * Pure function (cached ramps). Paints the six faces of one box.
 *
 * @param {number[]} rgb - base colour, sRGB 0..255
 * @param {number[]} dims - [nx, ny, nz] texels
 * @param {{coat: string, amount: number, marks: object[]}} skin - a resolved part skin (skins/index.js `partSkin`)
 * @param {number} seed - per part (kind and part name)
 * @returns {Array<{w: number, h: number, rgba: Uint8Array, mean: number[]}>} per face in FACE_NAMES order; rgba is sRGB row by row, mean is linear
 *
 * @example const f = paintBox([200, 150, 100], [2, 3, 2], {coat: "flat", amount: 1, marks: []}, 1); [f.length, f[0].w, f[0].h, f[0].rgba[0]] // [6, 2, 3, 200]
 * @example paintBox([200, 150, 100], [4, 6, 4], {coat: "flat", amount: 1, marks: [{band: "bottom", rows: 1, c: "#202020"}]}, 1)[1].rgba.slice(-4, -1) // [31, 31, 32] (the lowest row of the left side is the hoof colour, less the side gradient)
 */
export function paintBox(rgb, [nx, ny, nz], skin, seed) {
  const coat = COATS[skin.coat];
  if (!coat) throw new Error(`skins: no coat "${skin.coat}" (have ${Object.keys(COATS).join(", ")})`);
  return faceSizes(nx, ny, nz).map(([fw, fh], face) => {
    const rgba = new Uint8Array(fw * fh * 4), mean = [0, 0, 0];
    for (let row = 0; row < fh; row++) for (let col = 0; col < fw; col++) {
      const [ix, iy, iz] = voxelOf(face, col, row, nx, ny, nz);
      const t = {ix, iy, iz, nx, ny, nz, face, col, row, fw, fh, seed};
      const grain = coat(t) * skin.amount;
      const side = face !== 2 && face !== 3 && ny > 2 ? SIDE_GRADIENT * (iy / (ny - 1) - 0.5) : 0;
      let cur = {rgb, dL: 0, abs: false};
      for (const mark of skin.marks) cur = applyMark(mark, t, cur);
      const c = shadeBy(cur.rgb, cur.dL + (cur.abs ? grain * MARK_GRAIN : grain) + (skin.coat === "flat" ? 0 : side));
      const o = (row * fw + col) * 4;
      for (let k = 0; k < 3; k++) { rgba[o + k] = Math.round(c[k]); mean[k] += toLinear(c[k]); }
      rgba[o + 3] = COAT_ALPHA[skin.coat] ?? MATT_ALPHA;
    }
    return {w: fw, h: fh, rgba, mean: mean.map(m => m / (fw * fh))};
  });
}
