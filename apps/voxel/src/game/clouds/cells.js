/**
 * Which cloud cells are cloud, and how tall (plan A9, owner msg 159). The cloud layer (clouds/layer.js) is a slab of box cells CELL blocks across
 * from CLOUD_BASE_Y up; a cell is cloud when its density beats the threshold the weather's cover sets there, and denser cells stand taller, in
 * whole STEP-block levels, so the tops are stepped like the rest of the world. All pure, in integer cloud-cell coordinates, so the CPU knows the
 * same clouds the GPU draws (the camera's fog inside a cloud reads them here).
 */

/**
 * Height (world y) of the bottom of the cloud layer; the weather's rain falls from here and the lightning starts here. Chosen from the generator's heights
 * (tests/terrain_heights.mjs, 4 seeds, 251001 samples each over 12000 x 12000 blocks): the ground has its 99th percentile at 106, the highest peak seen is 143,
 * sky islands top out near 115 and their trees about 40 above that. 224 is the highest peak plus a tree (40) plus 40 more for what a player builds, so the layer
 * lies over every natural height (it used to start at 105, inside the mountains and the sky islands). The beanstalk's cloud realm (giants/realm.js REALM_OVER) stands 260 over the ground,
 * so its island is at least y 285 underneath, over the layer's top (236 for the blocky layer, 248 for the volume); the stalk (190 layers) climbs through the layer on its way up.
 */
export const CLOUD_BASE_Y = 224;
/** Cloud cell size across (blocks), height of one level (blocks), and the most levels a cell stacks. */
export const CELL = 16, STEP = 4, LEVELS = 3;
/** Cells on a side of the layer's grid (a power of two keeps the torus wrap exact); both ways of drawing the clouds (layer.js, volume.js) read it as a texture. */
export const GRID = 64;
/** The layer fades out between these shares of the grid's half width (horizontal distance from the camera)... */
export const FADE_FROM = 0.55, FADE_TO = 0.95;
/** ...and as the camera climbs this high (blocks) over the cloud tops; above HIGH_TO it is not drawn. */
export const HIGH_FROM = 200, HIGH_TO = 450;
/** Grey of a rain cloud (linear rgb), and the 0..255 range of a texel byte (level x 64, rain grey, tint). */
export const RAIN_GREY = [0.34, 0.36, 0.42], BYTE = 255;
/** Density span above the threshold over which a cell grows from one level to LEVELS. */
const GROW = 0.3;
/** Cover of a fair sky (weather off): about a third of the cells are cloud. */
export const FAIR_COVER = 0.45;
/** Inside a cloud: fog density per block (a white-out in about 8 blocks). The terrain, creature and sky shaders read it too. */
export const CLOUD_FOG_DENSITY = 0.35;
/** The cover-to-threshold line the weather dome used for its deck: no cover gives (almost) no cloud, full cover a closed deck. */
const THRESHOLD_CLEAR = 0.97, THRESHOLD_SPAN = 0.88;

/**
 * Pure function. A hash of an integer cell to 0..1.
 *
 * @param {number} x @param {number} z - integers
 * @returns {number} 0 <= h < 1
 *
 * @example hash2(3, 4) === hash2(3, 4) // true
 * @example hash2(3, 4) !== hash2(4, 3) // true
 */
export function hash2(x, z) {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(z | 0, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/**
 * Pure function. Smooth value noise at a point: the hashes of the four lattice corners blended with a smoothstep.
 *
 * @param {number} x @param {number} z
 * @returns {number} 0..1
 *
 * @example valueNoise(2, 5) === hash2(2, 5) // true: on a lattice point it is that corner's hash
 * @example Math.abs(valueNoise(2.001, 5) - valueNoise(2, 5)) < 0.01 // true: it is smooth
 */
export function valueNoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sz;
}

/**
 * Pure function. Cloud density of a cell: broad billows (about 12 cells across), smaller lumps on them, and a little per-cell jitter so the edges
 * are ragged blocks. Same mix as the old sky-plane clouds.
 *
 * @param {number} cx @param {number} cz - cloud cell (integers)
 * @returns {number} 0..1
 *
 * @example cellDensity(10, -4) >= 0 && cellDensity(10, -4) <= 1 // true
 */
export const cellDensity = (cx, cz) => valueNoise(cx * 0.08, cz * 0.08) * 0.55 + valueNoise(cx * 0.21 + 5, cz * 0.21) * 0.3 + hash2(cx, cz) * 0.15;

/**
 * Pure function. The density a cell needs to be cloud under a cover (0 clear .. 1 overcast).
 *
 * @example coverThreshold(1) // 0.09 (almost every cell is cloud)
 * @example coverThreshold(0) // 0.97 (almost none)
 */
export const coverThreshold = cover => THRESHOLD_CLEAR - THRESHOLD_SPAN * cover;

/**
 * Pure function. How many levels a cell stacks: 0 (no cloud) when the density is under the threshold, then 1 to LEVELS as it gets denser.
 *
 * @param {number} density - 0..1
 * @param {number} threshold - from coverThreshold
 * @returns {number} integer 0..LEVELS
 *
 * @example cellLevel(0.5, 0.6) // 0
 * @example cellLevel(0.61, 0.6) // 1
 * @example cellLevel(0.95, 0.6) // 3
 */
export function cellLevel(density, threshold) {
  if (density < threshold) return 0;
  return Math.min(LEVELS, 1 + Math.floor((density - threshold) / GROW * LEVELS));
}

/**
 * Pure function. How thick a cell is as a smooth share of the full height: 0 under the threshold, 1 / LEVELS (the blocky layer's first level) at it, growing smoothly to 1 at GROW above it.
 * The volume (volume.js) blends this across cells (bilinear), so its clouds swell in the middle and thin out toward their edges with no steps between cells; the blocky layer's whole levels are this, rounded.
 *
 * @param {number} density - 0..1
 * @param {number} threshold - from coverThreshold
 * @returns {number} 0..1
 *
 * @example cellThickness(0.5, 0.6) // 0
 * @example cellThickness(0.6, 0.6).toFixed(3) // "0.333"
 * @example cellThickness(0.75, 0.6).toFixed(3) // "0.833"
 * @example cellThickness(0.95, 0.6) // 1
 */
export const cellThickness = (density, threshold) => density < threshold ? 0 : Math.min(1, 1 / LEVELS + (density - threshold) / GROW);

/**
 * Pure function. How deep a point is inside the cloud (blocks to the nearest open face of its cell; 0 outside). Faces shared with a cloud cell
 * at least as tall do not count as open, so flying from one cloud cell into the next stays inside.
 *
 * @param {number[]} p - [x, y, z] in cloud-space blocks (world minus the drift)
 * @param {number} baseY - the layer's bottom (world y)
 * @param {(cx: number, cz: number) => number} levelAt - the level of a cell
 * @returns {number} blocks, 0 when the point is not in a cloud
 *
 * @example cloudDepth([8, 102, 8], 100, () => 1) // 2 (2 above the bottom, the nearest open face)
 * @example cloudDepth([8, 99, 8], 100, () => 1) // 0 (under the layer)
 * @example cloudDepth([1, 103, 8], 100, (cx) => cx === 0 ? 2 : 0) // 1 (1 from the open west side)
 */
export function cloudDepth(p, baseY, levelAt) {
  const cx = Math.floor(p[0] / CELL), cz = Math.floor(p[2] / CELL), level = levelAt(cx, cz);
  const top = baseY + level * STEP;
  if (level === 0 || p[1] < baseY || p[1] > top) return 0;
  let depth = Math.min(p[1] - baseY, top - p[1]);
  const fx = p[0] - cx * CELL, fz = p[2] - cz * CELL;
  if (levelAt(cx - 1, cz) < level) depth = Math.min(depth, fx);
  if (levelAt(cx + 1, cz) < level) depth = Math.min(depth, CELL - fx);
  if (levelAt(cx, cz - 1) < level) depth = Math.min(depth, fz);
  if (levelAt(cx, cz + 1) < level) depth = Math.min(depth, CELL - fz);
  return depth;
}
