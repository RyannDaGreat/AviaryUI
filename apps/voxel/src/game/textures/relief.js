/**
 * Surface detail (the Graphics setting of that name): a second tile array holding the slope of every texel, so a block face is lit
 * texel by texel instead of as one flat plane. The array has one 16 x 16 layer for every layer of the colour array (paintTileArray:
 * base tiles, then the block-variety variants) and is baked once when the atlas is built, never per frame.
 *
 * Bytes of one texel (tangent space of the face: u along the tile's x, v along its y, rows top to bottom as in the colour tile):
 *   R: slope along u, G: slope along v, both as height change per texel: byte = 128 + 127 * slope / SLOPE_RANGE
 *   B: 0 (spare; the metal and smoothness of a texel are in the material array, textures/materials.js)
 *   A: 255 (spare)
 * The surface normal of a texel is normalize(N - slope.u * T - slope.v * B), with N the face normal and T, B the face's u and v
 * directions (shaders/detail.js). A slope, not a unit normal, is stored so that the strength slider is one multiply and the mip levels
 * average to flat ground. A texel's normal is constant over the texel (the array is sampled with nearest filtering up close), so the
 * pixel-art look stays hard-edged.
 *
 * The height is the tile's luminance (bright is high), plus authored features for the blocks where luminance alone is a poor guess:
 * craterlets in moon dust, seams in planks, ridges in bark, ripples in sand. Tiles that are not fully opaque (cutouts, glass, water)
 * get no relief: their pixels are shapes, not a surface.
 */
import {PX, TILE_BYTES, TILE_SIZE as N, clamp, hashString, makeRng, noise, wrap} from "./core.js";
import {familyOf} from "./families.js";
import {variantSeedName} from "./variants.js";

/**
 * Largest slope a byte holds (about 63 degrees): the byte holds 127 steps each way. Hard limit of the 8 bit format; the strength
 * slider multiplies after decoding, so it is not limited by this.
 */
export const SLOPE_RANGE = 2;
/** Height change per texel that a luminance step of 1 across 8 texels (the Sobel sum below) gives at strength 1: how bold a tile's own shading reads as relief. */
export const BASE_SLOPE = 6;
/** Strength of a family (see families.js) or an unclassified tile: a multiplier of BASE_SLOPE. Rock and brick are bold, soft ground and wool shallow. */
const FAMILY_STRENGTH = {stone: 1.3, shapes: 1.4, grain: 0.8, soft: 0.3, rings: 0.8, capped: 0.8, snowcap: 0.4, planks: 1, bark: 1.2, leaves: 0.6, wool: 0.6, ore: 1.1, prop: 0.5, free: 0.7};
/** Per tile overrides of the family strength, first match wins. */
const NAME_STRENGTH = [[/regolith/, 1.5], [/^(sand|redsand)$/, 0.7], [/^(cobble|mat_cobble|mat_flagstone|rubble)/, 1.5]];
/**
 * Tiles drawn as pictures, not as a surface (text, maps, screens, glass, flames and light): they stay flat. Long words match anywhere in a
 * name, short ones only as a whole word between underscores ("ice" must not catch "police").
 */
const FLAT_NAME = /book|chart|screen|console|display|banner|painting|poster|window|glass|lamp|lantern|glow|lava|torch|crystal|portal|(^|_)(sign|label|map|flag|ice|eye|face|light|cursor|water)(_|$)/;

/**
 * Pure function. Luminance 0..1 of every pixel of one 16 x 16 RGBA tile (row-major, top row first).
 *
 * @param {Uint8Array|Uint8ClampedArray} data - RGBA bytes, one or more tiles
 * @param {number} offset - byte offset of the tile
 * @returns {Float32Array} 256 values
 *
 * @example tileLuma(new Uint8Array(1024).fill(255), 0)[0] // 1
 * @example tileLuma(Uint8Array.from({length: 1024}, (_, i) => i % 4 === 3 ? 255 : 0), 0)[7] // 0
 */
export function tileLuma(data, offset) {
  const h = new Float32Array(PX);
  for (let i = 0; i < PX; i++) {
    const o = offset + i * 4;
    h[i] = (0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2]) / 255;
  }
  return h;
}

/**
 * Pure function. Per-texel slope of a height field that wraps at the tile edges (Sobel: each texel's slope reads its 8 neighbours,
 * so one noisy pixel does not make a spike), as height change per texel.
 *
 * @param {Float32Array} h - 256 heights, row-major
 * @returns {{du: Float32Array, dv: Float32Array}} slope along x (columns) and along y (rows, top to bottom), 256 values each
 *
 * @example const h = Float32Array.from({length: 256}, (_, i) => (i % 16) * 0.1); // a ramp rising to the right (wraps once)
 * @example sobelSlopes(h).du[5 * 16 + 5] // 0.1 (height rises 0.1 per texel)
 * @example sobelSlopes(h).dv[5 * 16 + 5] // 0
 */
export function sobelSlopes(h) {
  const du = new Float32Array(PX), dv = new Float32Array(PX), at = (x, y) => h[wrap(y) * N + wrap(x)];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const right = at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1), left = at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1);
    const down = at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1), up = at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1);
    du[y * N + x] = (right - left) / 8; // 4 weights a side, two texels apart
    dv[y * N + x] = (down - up) / 8;
  }
  return {du, dv};
}

/**
 * Pure function. A slope as a byte (128 is flat), clamped to +-SLOPE_RANGE.
 *
 * @example encodeSlope(0) // 128
 * @example encodeSlope(SLOPE_RANGE) // 255
 * @example encodeSlope(-9) // 1
 */
export const encodeSlope = s => Math.round(clamp(128 + 127 * s / SLOPE_RANGE, 1, 255));

/**
 * Pure function. The slope a byte stands for (the shader's decode: (byte - 128) / 127 * SLOPE_RANGE).
 *
 * @example decodeSlope(128) // 0
 * @example decodeSlope(encodeSlope(1)) // 1 (to within one byte step, about 0.016)
 */
export const decodeSlope = byte => (byte - 128) / 127 * SLOPE_RANGE;

/**
 * Pure function. Whether every pixel of a tile is fully opaque (only those have relief).
 *
 * @example isSolidTile(new Uint8Array(1024).fill(255), 0) // true
 * @example isSolidTile(new Uint8Array(1024), 0) // false
 */
export function isSolidTile(data, offset) {
  for (let i = 3; i < TILE_BYTES; i += 4) if (data[offset + i] !== 255) return false;
  return true;
}

/**
 * Pure function. How bold the relief of a tile is (a multiplier of BASE_SLOPE), 0 for a tile that is a picture.
 *
 * @example tileStrength("stone") // 1.3
 * @example tileStrength("space_regolith") // 1.5
 * @example tileStrength("door_book_page") // 0
 */
export function tileStrength(name) {
  if (FLAT_NAME.test(name)) return 0;
  return NAME_STRENGTH.find(([re]) => re.test(name))?.[1] ?? FAMILY_STRENGTH[familyOf(name)];
}

/* ---------------------------------------------------------------------------------------------------------- authored features */

/**
 * Near-pure function (advances r). Craterlets on a torus: a bowl with a low raised rim each, in height units of luminance.
 *
 * @param {Function} r - seeded random generator
 * @param {number} count - craterlets in the tile
 * @param {number} rMin - smallest radius in texels
 * @param {number} rMax - largest radius in texels
 * @param {number} depth - depth of a bowl
 * @returns {Float32Array} 256 heights (0 where no crater reaches, negative in bowls, a little positive on rims)
 *
 * @example craterField(makeRng(1), 3, 2, 4, 0.3).some(v => v < -0.05) // true
 */
export function craterField(r, count, rMin, rMax, depth) {
  const f = new Float32Array(PX), RIM = 0.35, RIM_WIDTH = 0.3;
  for (let k = 0; k < count; k++) {
    const cx = r() * N, cy = r() * N, rad = rMin + r() * (rMax - rMin);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let dx = Math.abs(x + 0.5 - cx), dy = Math.abs(y + 0.5 - cy);
      dx = Math.min(dx, N - dx); dy = Math.min(dy, N - dy);
      const d = Math.hypot(dx, dy) / rad;
      if (d < 1) f[y * N + x] -= depth * (1 - d * d);
      f[y * N + x] += depth * RIM * Math.exp(-(((d - 1) / RIM_WIDTH) ** 2));
    }
  }
  return f;
}

/**
 * Pure function. Grooves where the boards of a plank tile meet: every 4th row (wood.js planks: four boards, seam on the bottom row of each).
 *
 * @param {number} depth - how deep a seam is
 * @returns {Float32Array} 256 heights
 *
 * @example plankSeams(0.3)[3 * 16] // -0.3 (row 3 is a seam)
 * @example plankSeams(0.3)[0] // 0
 */
export const plankSeams = depth => Float32Array.from({length: PX}, (_, i) => (i >> 4) % 4 === 3 ? -depth : 0);

/**
 * Near-pure function (advances r). Streaks of grain: tileable noise stretched along one axis.
 *
 * @param {Function} r - seeded random generator
 * @param {boolean} vertical - streaks run up and down (bark) rather than across (planks)
 * @param {number} amp - height range
 * @returns {Float32Array} 256 heights, 0 to amp
 *
 * @example grainField(makeRng(2), true, 0.2).every(v => v >= 0 && v <= 0.2) // true
 */
export function grainField(r, vertical, amp) {
  const n = vertical ? noise(r, 8, 2) : noise(r, 2, 8);
  return n.map(v => v * amp);
}

/**
 * Pure function. Slow diagonal ripples (wind in sand): a sine over the diagonal, one and a half periods a tile.
 *
 * @example sandRipples(0.1)[0] // 0
 */
export const sandRipples = amp => Float32Array.from({length: PX}, (_, i) => amp * Math.sin((((i & 15) + (i >> 4)) / N) * Math.PI * 3));

/**
 * Near-pure function (advances r). Extra height for the blocks that need more than their luminance, or null.
 *
 * @param {string} name - tile name
 * @param {Function} r - seeded random generator (the tile's own seed, so its variants differ)
 * @returns {Float32Array|null} 256 heights in luminance units
 */
function authoredHeight(name, r) {
  const family = familyOf(name);
  if (/regolith/.test(name)) return craterField(r, 4, 2, 4.5, 0.18);
  if (family === "planks") { const g = grainField(r, false, 0.08), s = plankSeams(0.15); return g.map((v, i) => v + s[i]); }
  if (family === "bark") return grainField(r, true, 0.18);
  if (name === "sand" || name === "redsand") return sandRipples(0.03);
  return null;
}

/**
 * Pure function. The 16 x 16 relief texels of one tile: slope along u and v from its heights, two spare bytes.
 *
 * @param {Float32Array} height - 256 heights
 * @param {number} strength - multiplier of BASE_SLOPE (0 = flat)
 * @returns {Uint8Array} TILE_BYTES RGBA bytes
 *
 * @example reliefTexels(new Float32Array(256), 1)[0] // 128 (flat ground: no slope)
 * @example reliefTexels(new Float32Array(256), 1)[3] // 255
 */
export function reliefTexels(height, strength) {
  const {du, dv} = sobelSlopes(height), out = new Uint8Array(TILE_BYTES), k = BASE_SLOPE * strength;
  for (let i = 0; i < PX; i++) {
    out[i * 4] = encodeSlope(du[i] * k); out[i * 4 + 1] = encodeSlope(dv[i] * k); out[i * 4 + 3] = 255;
  }
  return out;
}

/**
 * Command (allocates). Bakes the relief array of a colour tile array.
 *
 * @param {Uint8Array} colour - RGBA bytes of the colour array (paintTileArray().data)
 * @param {{total: number, variants: Array<{name: string, base: number, k: number, layer: number}>}} layout - its layout (textures/variants.js)
 * @param {string[]} names - tile names of the base layers (TILES)
 * @returns {Uint8Array} layout.total * TILE_BYTES bytes, layer for layer like the colour array
 */
export function paintRelief(colour, layout, names) {
  const out = new Uint8Array(layout.total * TILE_BYTES);
  const layerName = new Array(layout.total).fill(null), layerK = new Array(layout.total).fill(0);
  names.forEach((name, layer) => { layerName[layer] = name; });
  for (const v of layout.variants) { layerName[v.layer] = v.name; layerK[v.layer] = v.k; }
  for (let layer = 0; layer < layout.total; layer++) {
    const name = layerName[layer], offset = layer * TILE_BYTES;
    const strength = isSolidTile(colour, offset) ? tileStrength(name) : 0;
    const height = tileLuma(colour, offset);
    const extra = strength > 0 ? authoredHeight(name, makeRng(hashString(`relief:${variantSeedName(name, layerK[layer])}`))) : null;
    if (extra) for (let i = 0; i < PX; i++) height[i] += extra[i];
    out.set(reliefTexels(height, strength), offset);
  }
  return out;
}
