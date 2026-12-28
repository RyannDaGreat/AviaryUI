/**
 * Water effect sites: where water falls and where hot rock sits under water. Runs in the world worker (`scanSites`, once per mesh
 * job) and in the mesher (`fallExtent`, to tell a falling face how long its fall is). Pure functions on the region array.
 */
import {blocks, ID} from "../blocks.js";
import {CS} from "../constants.js";
import {RW, RSY} from "../light.js";

/** What a site is. STACK is a chimney block (chimneys/blockdefs.js): its length field is PLUME.SMOKE or PLUME.STEAM. */
export const SITE = {FALL: 1, VENT: 2, FIRE: 3, LAVA: 4, STACK: 5};
/** The `length` of a STACK site: which plume the block puffs. */
export const PLUME = {SMOKE: 0, STEAM: 1};
/** Numbers per site in the array `scanSites` returns: kind, x, y, z (column-local x and z, cell centre), fall length in blocks. */
export const SITE_STRIDE = 5;
/** Level of water that falls into the cell below (the same number as FALLING_LEVEL in sim.js, which the worker cannot import). */
const FALLING_LEVEL = 7;
/** Falls shorter than this many blocks are not a site (a one block drip has no plunge). */
const MIN_FALL = 2;
/** Longest fall counted. The mesher stores the length in a byte. */
export const MAX_FALL = 250;

/** Cell classes, by block id. 1 water, 2 falling water (level 7), 3 magma rock, 4 open flame (campfire, torch), 5 lava, 6 chimney (smokestack, boiler vent). */
const CLASS = new Uint8Array(blocks.length);
for (const d of blocks) {
  if (d.liquid === "water") CLASS[d.id] = d.level === FALLING_LEVEL ? 2 : 1;
  else if (d.liquid === "lava") CLASS[d.id] = 5;
  else if (d.id === ID.magmarock) CLASS[d.id] = 3;
  else if (/^(campfire|torch)/.test(d.key)) CLASS[d.id] = 4;
  else if (d.chimney) CLASS[d.id] = 6;
}
/** Plume of each chimney block, by block id (read for class 6 cells). */
const PLUME_OF = new Uint8Array(blocks.length);
for (const d of blocks) if (d.chimney) PLUME_OF[d.id] = d.chimney === "steam" ? PLUME.STEAM : PLUME.SMOKE;
/** One lava surface cell in this many is a site (a lava lake has hundreds; the embers need only a sample), picked by a fixed hash of the cell. */
const LAVA_SAMPLE = 5;
/** Flame size by block: a campfire throws more embers and smoke than a torch. */
const FLAME_SIZE = {campfire: 1};
const isWater = c => c === 1 || c === 2;

/** Pure function. Whether the cell at region index i is water that falls: level 7 with water above it. */
const falls = (region, i) => CLASS[region[i]] === 2 && isWater(CLASS[region[i + RSY]]);

/**
 * Pure function. How many falling cells lie directly above and below a falling cell.
 *
 * @param {Uint16Array} region
 * @param {number} i - region index of a falling cell
 * @returns {number[]} [above, below]
 * @example fallExtent(region, i) // [2, 5]: two falling cells above it, five below, so the fall is 8 blocks long
 */
export function fallExtent(region, i) {
  let above = 0, below = 0;
  while (above < MAX_FALL && falls(region, i + (above + 1) * RSY)) above++;
  while (below < MAX_FALL && falls(region, i - (below + 1) * RSY)) below++;
  return [above, below];
}

/**
 * Pure function. Height in blocks of the falling column that ends in cell i (i counted): 0 when i is not falling water.
 * @example fallHeight(region, i) // 6 for the bottom cell of a six block fall, 0 for a pool cell
 */
export const fallHeight = (region, i) => falls(region, i) ? fallExtent(region, i)[0] + 1 : 0;

/**
 * Pure function. Finds the water falls and the vents in the centre column of a region.
 *
 * A fall is a run of falling cells; its site is the bottom cell (the plunge). A vent is magma rock or lava with water right above it.
 * A flame is a campfire or torch (length = flame size 0..1); a lava site is a sampled lava surface cell with air above; a stack is a chimney block
 * (y = its top face, length = PLUME.SMOKE or PLUME.STEAM). Whether a fire burns below it is asked later, on the main thread (effects/air.js), where the shaft is.
 *
 * @param {Uint16Array} region - block ids, index (y * RW + z) * RW + x, the centre column at x and z in CS..2*CS-1
 * @param {number} y0 - world y of the region's first layer (the region holds at least one layer above yHi and below yLo)
 * @param {number} yLo @param {number} yHi - world y range to scan (inclusive)
 * @returns {Float32Array} SITE_STRIDE numbers per site: [kind, x, y, z, length]; x, z column-local cell centres, y the cell's bottom in world y (a vent: the water cell above it)
 * @example scanSites(region, 0, 1, 70) // Float32Array [1, 4.5, 40, 9.5, 6,  2, 11.5, 22, 3.5, 0]: a 6 block fall and a vent
 */
export function scanSites(region, y0, yLo, yHi) {
  const out = [];
  for (let z = CS; z < 2 * CS; z++) for (let x = CS; x < 2 * CS; x++) {
    for (let wy = yHi; wy >= yLo; wy--) {
      const y = wy - y0, i = (y * RW + z) * RW + x, c = CLASS[region[i]];
      if (c === 0) continue;
      if (c === 3 || c === 5) {
        const above = region[i + RSY];
        if (isWater(CLASS[above])) out.push(SITE.VENT, x - CS + 0.5, wy + 1, z - CS + 0.5, 0);
        else if (c === 5 && above === 0 && (x * 7 + z * 13 + wy) % LAVA_SAMPLE === 0) out.push(SITE.LAVA, x - CS + 0.5, wy + 1, z - CS + 0.5, 0);
      } else if (c === 4) out.push(SITE.FIRE, x - CS + 0.5, wy, z - CS + 0.5, FLAME_SIZE[blocks[region[i]].key] ?? 0.3);
      else if (c === 6) out.push(SITE.STACK, x - CS + 0.5, wy + 1, z - CS + 0.5, PLUME_OF[region[i]]);
      else if (falls(region, i) && !falls(region, i - RSY)) {
        const length = fallExtent(region, i)[0] + 1;
        if (length >= MIN_FALL) out.push(SITE.FALL, x - CS + 0.5, wy, z - CS + 0.5, length);
      }
    }
  }
  return new Float32Array(out);
}
