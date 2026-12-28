/**
 * Snow cover of a freshly generated column. Depth is counted in eighths of a block: 1..7 is a snow layer block, 8 and more is a full snow
 * block with layers on top. Depth follows the climate (`snowiness`), drifts against the wind and fills hollows. Roofs and leaves get a
 * thin dusting and the lowest leaves grow icicles. Terrain.js passes the world-specific fields in; everything here is deterministic.
 */
import {ID, blocks} from "../blocks.js";
import {CS, NO_GROUND, colIndex, flatHeight} from "../constants.js";
import {SNOW_LEVELS} from "./blockdefs.js";

/** Eighths of snow on flat open ground where snowiness is 1, and the spread the noise adds or removes. */
const BASE_EIGHTHS = 3, NOISE_EIGHTHS = 2;
/** Eighths added per block of height the ground rises against the wind (the windward face), and per block a hollow lies below its neighbours. */
const WINDWARD_GAIN = 1.2, HOLLOW_GAIN = 1.5;
/** Direction the wind blows towards in (x, z). Windward faces are the ones that look back into it. */
const WIND = [0.94, 0.34];
/** Deepest cover in eighths: a full block plus all layers fit in the two cells above the ground (8 + SNOW_LEVELS). Two cells is the most the generator edits above a ground cell. */
const MAX_EIGHTHS = 8 + SNOW_LEVELS;
/** Eighths on a roof or on top of leaves (a dusting), and the chance leaves or roofs carry any. */
const DUSTING_MAX_EIGHTHS = 2, LEAF_DUSTING_CHANCE = 0.6, ROOF_DUSTING_CHANCE = 0.9;
/** Chance the lowest leaf cell of a column hangs an icicle. */
const ICICLE_CHANCE = 0.16;
const AIR = 0;
const LAYER_IDS = Array.from({length: SNOW_LEVELS}, (_, k) => ID[`snow_layer_${k + 1}`]);

/**
 * Pure function. Snow depth in eighths of a block for one ground cell.
 *
 * @param {number} snowiness - 0..1, how much snow this place gets
 * @param {number} noise - -1..1 patchy variation
 * @param {number} windward - blocks the ground rises against the wind here (negative on the lee side), clamped by the caller to about -3..3
 * @param {number} hollow - blocks this cell lies below the average of its four neighbours (negative on a bump)
 * @returns {number} integer eighths, 0..MAX_EIGHTHS
 *
 * @example snowDepth(1, 0, 0, 0) // 3 (flat ground, plain)
 * @example snowDepth(1, 0, 0, 2) // 6 (a hollow two blocks deep)
 * @example snowDepth(0, 1, 2, 2) // 0 (no snow where snowiness is 0)
 */
export function snowDepth(snowiness, noise, windward, hollow) {
  if (snowiness <= 0) return 0;
  const d = snowiness * (BASE_EIGHTHS + NOISE_EIGHTHS * noise) + Math.max(-1, windward) * WINDWARD_GAIN * snowiness + hollow * HOLLOW_GAIN * snowiness;
  return Math.min(MAX_EIGHTHS, Math.max(0, Math.round(d)));
}

/**
 * Pure function. The blocks for a depth in eighths, from the first cell above the ground upwards.
 *
 * @param {number} eighths - 0..MAX_EIGHTHS
 * @returns {number[]} block ids (empty for 0)
 *
 * @example snowStack(0) // []
 * @example snowStack(3).length // 1 (a layer block of level 3)
 * @example snowStack(11).length // 2 (a snow block with a level 3 layer on top)
 */
export function snowStack(eighths) {
  if (eighths <= 0) return [];
  if (eighths < 8) return [LAYER_IDS[eighths - 1]];
  return eighths === 8 ? [ID.snow] : [ID.snow, LAYER_IDS[eighths - 9]];
}

/** Pure function. Whether a block can be built over by snow (air or a replaceable non-liquid plant). */
const isOpenCell = id => id === AIR || (blocks[id].replaceable && blocks[id].liquid === null && !blocks[id].leaf);

/**
 * Command. Lays snow over every column cell of the biomes that get it. Writes snow layers, snow blocks and icicles into `out`,
 * and raises `surf` by one where a snow block now tops the ground.
 *
 * @param {Uint16Array} out - column blocks from y = 0, CS * CS per layer (the column's own height)
 * @param {Int32Array} surf - ground height per (x, z), index z * CS + x (NO_GROUND = none)
 * @param {number} x0 - world x of the column's first cell
 * @param {number} z0 - world z of the column's first cell
 * @param {{snowiness: (wx: number, wz: number, y: number, biome: number) => number, noise: (wx: number, wz: number) => number, heightAt: (wx: number, wz: number) => number, roll: (wx: number, wz: number, salt: number) => number}} field - world fields: snow share 0..1 by place, noise -1..1, ground height (any consistent measure), roll in [0, 1)
 * @param {Uint8Array} biomes - biome per (x, z)
 */
export function coverSnow(out, surf, biomes, x0, z0, field) {
  const colH = flatHeight(out);
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const wx = x0 + x, wz = z0 + z, ground = surf[z * CS + x];
    if (ground === NO_GROUND) continue;
    let top = colH - 1;
    while (top > 0 && out[colIndex(x, top, z)] === AIR) top--;
    const topId = out[colIndex(x, top, z)];
    const def = blocks[topId];
    if (def.liquid !== null || top >= colH - SNOW_LEVELS) continue;
    const snowiness = field.snowiness(wx, wz, top, biomes[z * CS + x]);
    if (snowiness <= 0) continue;
    if (def.leaf) { dustLeaves(out, x, top, z, wx, wz, field); continue; }
    if (!def.solid || !def.opaque) continue;
    const above = out[colIndex(x, top + 1, z)];
    if (!isOpenCell(above)) continue;
    let eighths;
    if (top > ground) eighths = field.roll(wx, wz, 71) < ROOF_DUSTING_CHANCE ? 1 + Math.floor(field.roll(wx, wz, 72) * DUSTING_MAX_EIGHTHS) : 0;
    else {
      const h = field.heightAt(wx, wz);
      const upwind = field.heightAt(Math.round(wx - WIND[0] * 2), Math.round(wz - WIND[1] * 2));
      const around = (field.heightAt(wx + 1, wz) + field.heightAt(wx - 1, wz) + field.heightAt(wx, wz + 1) + field.heightAt(wx, wz - 1)) / 4;
      eighths = snowDepth(snowiness, field.noise(wx, wz), Math.min(3, h - upwind), Math.min(3, around - h));
    }
    const stack = snowStack(eighths);
    stack.forEach((id, k) => {
      const i = colIndex(x, top + 1 + k, z);
      if (isOpenCell(out[i])) out[i] = id;
    });
    if (top === ground && stack[0] === ID.snow) surf[z * CS + x] = ground + 1;
  }
}

/**
 * Command. A dusting on the topmost leaf of a column and an icicle under its lowest leaf.
 *
 * @param {Uint16Array} out - column blocks
 * @param {number} x - local x
 * @param {number} top - y of the topmost leaf
 * @param {number} z - local z
 * @param {number} wx - world x
 * @param {number} wz - world z
 * @param {object} field - see coverSnow
 */
function dustLeaves(out, x, top, z, wx, wz, field) {
  if (field.roll(wx, wz, 73) < LEAF_DUSTING_CHANCE && out[colIndex(x, top + 1, z)] === AIR)
    out[colIndex(x, top + 1, z)] = LAYER_IDS[Math.floor(field.roll(wx, wz, 74) * DUSTING_MAX_EIGHTHS)];
  let low = top;
  while (low > 1 && blocks[out[colIndex(x, low - 1, z)]].leaf) low--;
  if (low > 1 && out[colIndex(x, low - 1, z)] === AIR && field.roll(wx, wz, 75) < ICICLE_CHANCE) out[colIndex(x, low - 1, z)] = ID.icicle;
}
