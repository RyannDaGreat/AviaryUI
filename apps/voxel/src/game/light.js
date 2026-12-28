/**
 * Light: sky light and block light flood fill over a 3 x 3 column region (the centre column's values are exact, because
 * light travels at most 15 blocks and a column is 16 wide). Block light has three channels, red, green and blue (rgblight.js), packed
 * r << 8 | g << 4 | b per cell; one flood carries all three, each falling on its own.
 *
 * A region holds a vertical slice of the columns (a mesh job's sections plus a margin of one section above and below).
 * The sky light that falls in through the region's top comes with the job (`skyIn`, per (x, z), worked out from the whole
 * column on the main thread), so a slice deep in a tall column is lit the same as if the whole column were here: light
 * that spreads sideways from above the slice fades out within the margin before it reaches the meshed sections.
 */
import {LIGHT_BLOCK, LIGHT_RGB} from "./blocks.js";
import {scratch} from "./memory.js";

/** Region width and depth in blocks: three columns. */
export const RW = 48;
/** Y stride of a region array. */
export const RSY = RW * RW;
/** Brightest light level. */
const MAX_LIGHT = 15;
/** Queue room per region cell: a cell can be queued again when a brighter path reaches it later. */
const QUEUE_PER_CELL = 4;

/** The sky flood's queue, and the block light flood's ring of cells to visit (one slot per cell) and which cells are in it (a cell is never in it twice, so it never overflows): views of the thread's scratch arrays (memory.js), set by computeLight. */
let queue = new Int32Array(0), ring = new Int32Array(0), queued = new Uint8Array(0);
const NEIGHBOURS = [1, -1, RW, -RW, RSY, -RSY];

/**
 * Command. Fills `light` (an array of the region's size) with the result of spreading emitters outward by flood fill.
 * Mutates `light` and the module's scratch queue.
 *
 * @param {Uint16Array} region - block ids, index (y * RW + z) * RW + x
 * @param {Uint8Array} light - in/out levels 0..15; seeds must be already written
 * @param {number} tail - number of seed cell indices already in the queue
 */
function flood(region, light, tail) {
  let head = 0;
  const size = light.length;
  while (head < tail) {
    const i = queue[head++];
    const level = light[i];
    if (level <= 1) continue;
    for (let d = 0; d < 6; d++) {
      const j = i + NEIGHBOURS[d];
      if (j < 0 || j >= size) continue;
      const block = LIGHT_BLOCK[region[j]];
      if (block >= MAX_LIGHT) continue;
      const next = level - (block > 1 ? block : 1);
      if (next > light[j]) { light[j] = next; queue[tail++] = j; }
    }
  }
}

/**
 * The block light flood works on "spaced" cells: r << 10 | g << 5 | b, each level in a 5-bit field whose top bit (GUARDS) stays free. Setting
 * the guards before a subtraction keeps a field from borrowing from the next one, and afterwards a guard still set means that field did not
 * go below 0; so "each channel minus the fall, not below 0" and "the brighter of two, per channel" are a few integer operations for all
 * three channels at once (SIMD within a register).
 */
const GUARDS = 0x4210, ONES = 0x0421;
/** Bits 1..3 of each spaced field: all clear means every channel is at 1 or 0 (nothing more to give). */
const ABOVE_ONE = 0x39ce;

/**
 * Pure function. A packed r << 8 | g << 4 | b cell in the spaced form (r << 10 | g << 5 | b), and back.
 *
 * @example spaced(0xf80) // 15872 (15 << 10 | 8 << 5)
 * @example unspaced(spaced(0xa3c)) // 0xa3c
 */
export const spaced = v => ((v & 0xf00) << 2) | ((v & 0x0f0) << 1) | (v & 0x00f);
export const unspaced = v => ((v >> 2) & 0xf00) | ((v >> 1) & 0x0f0) | (v & 0x00f);
/** Spaced emission per block id (LIGHT_RGB). */
const EMIT_SPACED = Uint16Array.from(LIGHT_RGB, spaced);

/**
 * Command. Spreads spaced red, green and blue block light outward from the seeds by flood fill: each channel falls by the block's light
 * block value (at least 1) a step and keeps the brighter of what reaches a cell. Mutates `light` and the module's ring.
 *
 * @param {Uint16Array} region - block ids, index (y * RW + z) * RW + x
 * @param {Uint16Array} light - in/out spaced levels; seeds must be already written
 * @param {number} tail - number of seed cell indices already in the ring (each marked in `queued`)
 */
function floodRgb(region, light, tail) {
  const size = light.length, cap = ring.length;
  let head = 0, count = tail;
  if (tail === cap) tail = 0;
  while (count > 0) {
    const i = ring[head];
    head = head + 1 === cap ? 0 : head + 1; count--;
    queued[i] = 0;
    const v = light[i];
    if ((v & ABOVE_ONE) === 0) continue;
    const vg = v | GUARDS, xa = vg - ONES; // per field 16 + level - 1: guard set where the level is at least 1
    const open = xa & (((xa & GUARDS) >> 4) * 15); // each channel minus 1 (the fall into an open cell), 0 where it fell below
    for (let d = 0; d < 6; d++) {
      const j = i + NEIGHBOURS[d];
      if (j < 0 || j >= size) continue;
      const block = LIGHT_BLOCK[region[j]];
      let sub = open;
      if (block > 1) { // leaves, water: the same with a bigger fall
        if (block >= MAX_LIGHT) continue;
        const x = vg - block * ONES;
        sub = x & (((x & GUARDS) >> 4) * 15);
      }
      const w = light[j], ge = ((((sub | GUARDS) - w) & GUARDS) >> 4) * 15; // fields where the new light is at least the old
      const n = (sub & ge) | (w & ~ge);
      if (n === w) continue;
      light[j] = n;
      if (!queued[j]) { queued[j] = 1; ring[tail] = j; tail = tail + 1 === cap ? 0 : tail + 1; count++; }
    }
  }
}

/**
 * Command (uses the module's scratch queue and ring). Computes sky and block light of a region.
 *
 * @param {Uint16Array} region - RW * h * RW block ids, index (y * RW + z) * RW + x
 * @param {number} h - layers in the region
 * @param {Uint8Array|null} skyIn - sky level falling in through the top per (x, z), index z * RW + x; null: open sky (15) everywhere
 * @param {number} top - highest layer of the region that holds a non-air block (layers above it are air)
 * @param {Int32Array|null} [lamps] - light sources that are not blocks (fairy light strings): [region index, packed r << 8 | g << 4 | b, ...]
 * @returns {{sky: Uint8Array, blk: Uint16Array}} per region cell: sky level 0..15, block light packed r << 8 | g << 4 | b (views of the thread's scratch arrays: valid until the next call)
 */
export function computeLight(region, h, skyIn, top, lamps = null) {
  const size = RSY * h;
  const sky = scratch.get("light sky", Uint8Array, size), blk = scratch.get("light block", Uint16Array, size, {zero: true}); // sky is written in full below
  queue = scratch.get("light queue", Int32Array, size * QUEUE_PER_CELL);
  ring = scratch.get("light ring", Int32Array, size);
  queued = scratch.get("light queued", Uint8Array, size, {zero: true});
  // sky light falls straight down at full strength through clear cells and weakens in leaves and water
  for (let z = 0; z < RW; z++) for (let x = 0; x < RW; x++) {
    let level = skyIn ? skyIn[z * RW + x] : MAX_LIGHT;
    for (let y = h - 1; y >= 0; y--) {
      const i = y * RSY + z * RW + x;
      if (y > top) { sky[i] = level; continue; }
      const block = LIGHT_BLOCK[region[i]];
      if (block >= MAX_LIGHT) level = 0; else if (block > 0) level = Math.max(0, level - block);
      sky[i] = level;
    }
  }
  // seeds: bright cells that touch a dimmer, open cell sideways or below (from the air layer over `top`; the whole height when the light falling in differs)
  let tail = 0;
  const seedTop = skyIn ? h - 1 : Math.min(h - 1, top + 1);
  for (let y = seedTop; y >= 0; y--) for (let z = 1; z < RW - 1; z++) for (let x = 1; x < RW - 1; x++) {
    const i = y * RSY + z * RW + x, level = sky[i];
    if (level < 2) continue;
    const dim = level - 1;
    if (sky[i + 1] < dim || sky[i - 1] < dim || sky[i + RW] < dim || sky[i - RW] < dim || (y > 0 && sky[i - RSY] < dim)) queue[tail++] = i;
  }
  flood(region, sky, tail);
  tail = 0;
  let lo = size, hi = -1; // lowest and highest seed cell
  for (let i = 0, end = Math.min(top + 1, h) * RSY; i < end; i++) {
    const emit = EMIT_SPACED[region[i]];
    if (emit > 0) { blk[i] = emit; ring[tail++] = i; queued[i] = 1; if (i < lo) lo = i; hi = i; }
  }
  if (lamps) for (let k = 0; k < lamps.length; k += 2) { // a lamp in a cell that already gives light: the brighter of the two per channel
    const i = lamps[k], s = spaced(lamps[k + 1]), w = blk[i], ge = ((((s | GUARDS) - w) & GUARDS) >> 4) * 15;
    blk[i] = (s & ge) | (w & ~ge);
    if (!queued[i]) { queued[i] = 1; ring[tail++] = i; }
    if (i < lo) lo = i; if (i > hi) hi = i;
  }
  if (tail === 0) return {sky, blk};
  floodRgb(region, blk, tail);
  for (let i = Math.max(0, lo - MAX_LIGHT * RSY), end = Math.min(size, hi + MAX_LIGHT * RSY + 1); i < end; i++) if (blk[i] !== 0) blk[i] = unspaced(blk[i]); // light goes at most MAX_LIGHT layers up or down
  return {sky, blk};
}
