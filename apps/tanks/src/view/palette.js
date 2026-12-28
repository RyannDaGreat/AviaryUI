/**
 * Colours of each terrain theme: the sky, the far layers and the ground materials. Terrain pixels are coloured from the
 * mask byte and position alone (see `paintTerrain`), so a saved game needs no pixels.
 */
import {AIR, DIRT, GRASS, BRICK, STONE, SAND, ICE, RUBBER, SCORCH, material} from "../game/terrain.js";

/** Sky and scenery per theme. `sky`: top to horizon; `far`: colours of two distant layers; `star`: night sky with stars. */
export const PALETTES = {
  hills: {sky: ["#3f8fe0", "#8cc8f5", "#e6f5ff"], sun: "#fff6c8", sunAt: [0.78, 0.2], far: ["#7fb59a", "#5f9a7d"], dirt: ["#8a6a45", "#4a3322"], grass: "#63c24d", sand: "#d9b97a", brick: "#a5503f", stone: "#3b3f4d", ink: "#233"},
  canyon: {sky: ["#3a2a6e", "#d66a5a", "#ffc47a"], sun: "#ffe7a0", sunAt: [0.2, 0.32], far: ["#b0583c", "#8a3f33"], dirt: ["#c4693e", "#6e3626"], grass: "#d9a04a", sand: "#e7c58b", brick: "#a5503f", stone: "#3b2f3a", ink: "#312"},
  islands: {sky: ["#1b64b0", "#63b8ee", "#c9f1ff"], sun: "#ffffff", sunAt: [0.5, 0.12], far: ["#9fd3f2", "#7cbbe8"], dirt: ["#8f6f48", "#55402a"], grass: "#4fd480", sand: "#e8d49a", brick: "#a5503f", stone: "#3b3f4d", ink: "#124"},
  caves: {sky: ["#1b1233", "#40285f", "#7a4aa5"], sun: "#c9a0ff", sunAt: [0.82, 0.08], far: ["#2e1f4a", "#241a3d"], dirt: ["#6a5a7c", "#2c2339"], grass: "#4cb596", sand: "#b6a1d0", brick: "#8a4a5a", stone: "#18141f", ink: "#212", stars: true},
  ruins: {sky: ["#2a2e3d", "#9a5f58", "#f0a05e"], sun: "#ffd08a", sunAt: [0.7, 0.46], far: ["#34323f", "#26252f"], dirt: ["#766a5e", "#3d3731"], grass: "#7c9150", sand: "#bfae8a", brick: "#b0553f", stone: "#262630", ink: "#222"},
  glacier: {sky: ["#0f2d5c", "#4f86c0", "#cdeeff"], sun: "#eaf7ff", sunAt: [0.25, 0.22], far: ["#9bc3dd", "#7aa9c8"], dirt: ["#a5d9ee", "#5b93b8"], grass: "#f5fbff", sand: "#e9f4fa", brick: "#8fb2c6", stone: "#34465f", ink: "#134", aurora: true},
  plains: {sky: ["#58a8ea", "#a9dcf8", "#e8f7ff"], sun: "#fff6c8", sunAt: [0.7, 0.18], far: ["#86bf9c", "#6aa884"], dirt: ["#80613f", "#46321f"], grass: "#69c850", sand: "#d9b97a", brick: "#a5503f", stone: "#3b3f4d", ink: "#233"},
};

const NOISE_SPAN = 0.1;        // how far a pixel's lightness varies around its material colour (share of 255)
const DEPTH_SCALE = 650;       // pixels over which dirt darkens from its top colour to its deep colour
const LIP_LIGHTEN = 0.22;      // exposed surface pixels (air above) are this much lighter
const SIDE_DARKEN = 0.12;      // pixels with air to the side are this much darker (a sense of volume)
const SCORCH_MIX = 0.72;       // how far a scorched pixel moves to burnt colour
const SCORCH_COLOR = [34, 22, 16];
const ICE_COLOR = [170, 222, 246];     // ice: pale blue, with bright cracks
const ICE_CRACK_COLOR = [240, 252, 255];
const ICE_CRACK_ODDS = 0.05;           // share of ice pixels that are bright flecks
const RUBBER_COLOR = [255, 88, 176];   // rubber: hot pink with darker diagonal bands
const RUBBER_BAND = 9;                 // width of one band in pixels
const RUBBER_BAND_DARKEN = 0.22;
const BRICK_ROW = 7;           // brick course height
const BRICK_LEN = 18;          // brick length
const MORTAR_DARKEN = 0.28;
const HOLLOW_DARKEN = 0.5;      // the back wall of a hole in the ground is this much darker than ground at that depth
const HOLLOW_NOISE = 0.5;       // its speckle is this much of the ground's

/** Pure function. "#rrggbb" to [r, g, b]. @example hexRgb("#ff8000") // [255, 128, 0] */
export const hexRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Pure function. Mixes two colours. @example mix([0, 0, 0], [255, 255, 255], 0.5) // [128, 128, 128] */
export const mix = (a, b, f) => a.map((v, i) => Math.round(v + (b[i] - v) * f));

/** Pure function. Packs r, g, b into the little-endian RGBA integer of an ImageData Uint32 view. @example pack([255, 0, 0]) // 4278190335 */
export const pack = ([r, g, b]) => ((255 << 24) | (clampByte(b) << 16) | (clampByte(g) << 8) | clampByte(r)) >>> 0;
/** Pure function. Rounds and limits a number to a byte. @example clampByte(300.4) // 255 */
const clampByte = (v) => Math.max(0, Math.min(255, Math.round(v)));

/** Pure function. A repeatable 0..1 value from a pixel position. @example hash(3, 4) // the same number every time */
export function hash(x, y) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Pure function. Lightens (f > 0) or darkens (f < 0) a colour. @example shade([100, 100, 100], 0.5) // [178, 178, 178] */
const shade = (c, f) => (f >= 0 ? mix(c, [255, 255, 255], f) : mix(c, [0, 0, 0], -f));

/**
 * Pure function. The colour of one ground pixel, as a packed integer.
 *
 * @param {object} pal - an entry of PALETTES
 * @param {number} v - mask byte
 * @param {number} x
 * @param {number} y
 * @param {boolean} airAbove - the pixel above is air (it is a surface pixel)
 * @param {boolean} airSide - the pixel left or right is air
 * @returns {number} 0 for air
 */
export function groundColor(pal, v, x, y, airAbove, airSide) {
  if (v === AIR) return 0;
  const mat = material(v), n = hash(x, y), jitter = (n - 0.5) * 2 * NOISE_SPAN * 255 / 4;
  let c;
  if (mat === GRASS) c = hexRgb(pal.grass);
  else if (mat === BRICK) {
    const row = Math.floor(y / BRICK_ROW), offset = row % 2 ? BRICK_LEN / 2 : 0;
    const mortar = y % BRICK_ROW === 0 || (x + offset) % BRICK_LEN === 0;
    c = shade(hexRgb(pal.brick), mortar ? -MORTAR_DARKEN : (hash(row, Math.floor((x + offset) / BRICK_LEN)) - 0.5) * 0.25);
  } else if (mat === STONE) c = hexRgb(pal.stone);
  else if (mat === SAND) c = hexRgb(pal.sand);
  else if (mat === ICE) c = hash(x >> 1, y >> 1) < ICE_CRACK_ODDS ? ICE_CRACK_COLOR : ICE_COLOR;
  else if (mat === RUBBER) c = shade(RUBBER_COLOR, (x + y) % (RUBBER_BAND * 2) < RUBBER_BAND ? 0 : -RUBBER_BAND_DARKEN);
  else c = mix(hexRgb(pal.dirt[0]), hexRgb(pal.dirt[1]), Math.min(1, y / DEPTH_SCALE));
  if (mat === DIRT && n > 0.985) c = shade(c, 0.35);       // pebbles
  c = c.map((ch) => ch + jitter);
  if (airAbove) c = shade(c, LIP_LIGHTEN);
  else if (airSide) c = shade(c, -SIDE_DARKEN);
  if (v & SCORCH) c = mix(c, SCORCH_COLOR, SCORCH_MIX);
  return pack(c);
}

/**
 * Pure function. The colour of an air pixel that was ground once: the dark back wall of a hole.
 *
 * @returns {number} packed colour
 */
export function hollowColor(pal, x, y) {
  const c = mix(hexRgb(pal.dirt[0]), hexRgb(pal.dirt[1]), Math.min(1, y / DEPTH_SCALE)), jitter = (hash(x, y) - 0.5) * 2 * NOISE_SPAN * 255 / 4 * HOLLOW_NOISE;
  return pack(shade(c, -HOLLOW_DARKEN).map((ch) => ch + jitter));
}

/**
 * Command. Paints a rectangle of the terrain mask into a Uint32 pixel buffer (the view's ImageData).
 *
 * @param {object} pal
 * @param {Uint8Array} mask - w * h mask bytes
 * @param {Uint8Array} back - w * h flags: 1 where the pixel was ground when the world was made
 * @param {Uint32Array} pix - w * h packed colours, written
 * @param {number} w
 * @param {number} h
 * @param {{x0:number, y0:number, x1:number, y1:number}} box - inclusive pixel rectangle
 */
export function paintTerrain(pal, mask, back, pix, w, h, box) {
  const x0 = Math.max(0, box.x0), x1 = Math.min(w - 1, box.x1), y0 = Math.max(0, box.y0), y1 = Math.min(h - 1, box.y1);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * w + x, v = mask[i];
    if (v === AIR) { pix[i] = back[i] ? hollowColor(pal, x, y) : 0; continue; }
    const above = y > 0 ? mask[i - w] === AIR : true;
    const side = (x > 0 && mask[i - 1] === AIR) || (x < w - 1 && mask[i + 1] === AIR);
    pix[i] = groundColor(pal, v, x, y, above, side);
  }
}
