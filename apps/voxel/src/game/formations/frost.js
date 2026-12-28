/**
 * Frost fringe of a freshly generated cold column: icicles where ice forms in real life. They hang from roof eaves and under bridges, from the lip of
 * a cliff overhang or a ledge, and at cave mouths; falling water freezes into sheets and spikes beside it. How many and how long follows the climate
 * (`snowiness` 0..1), and a warm column gets none (coverSnow's caller only runs this for snowy columns). Everything is deterministic per cell.
 * The rules are written up in agents/reports/voxel2-transparency.md ("Placement").
 */
import {ID, blocks} from "../blocks.js";
import {CS, NO_GROUND, colIndex, flatHeight} from "../constants.js";
import {columnContext, growCluster, growSpike} from "./gen.js";

const AIR = 0;
/** Local steps to the four neighbours in (x, z). */
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
/** Chance per edge cell (scaled by snowiness) that an icicle hangs there: from a roof or bridge edge, from natural overhang rock, at a cave mouth. */
const EAVE_CHANCE = 0.5, OVERHANG_CHANCE = 0.4, MOUTH_CHANCE = 0.3;
/** Longest icicle in blocks (reached at snowiness 1): from a roof or bridge edge, from natural overhang rock. */
const EAVE_LENGTH = 3, OVERHANG_LENGTH = 7;
/** A cell this far below the ground or less counts as a cave mouth (deeper cave ceilings are decorated by decorateCaves). */
const MOUTH_DEPTH = 5;
/** Falling water: chance per side cell of an ice sheet (scaled by snowiness) and of an ice spike on the floor next to the fall, and the longest spike. */
const SHEET_CHANCE = 0.55, SPIKE_CHANCE = 0.3, SPIKE_LENGTH = 3;
/** Salt of the per-cell rolls, so they never repeat the other snow rolls. */
const SALT = 90;
/** Block keys that are natural ground and rock: overhangs of these are cliffs, anything else solid is a building. */
const NATURAL = /^(stone|deepstone|basalt|slate|rustrock|mesa_|dirt|snow|packedsnow|ice|gravel|clay|grass|turf|humus|mud|peat|sand|redsand)/;

/** Pure function. Whether a block can hold a formation: opaque, solid, not a leaf. */
const isHost = id => id > AIR && blocks[id].opaque && blocks[id].solid && !blocks[id].leaf;

/**
 * Pure function. Longest icicle for a host and a snowiness.
 *
 * @param {boolean} natural - the host is cliff rock or ground, not a building
 * @param {number} snowiness - 0..1
 * @returns {number} blocks, at least 1
 *
 * @example icicleReach(false, 1) // 3 (a roof edge in deep winter)
 * @example icicleReach(true, 1) // 7 (a cliff overhang in deep winter)
 * @example icicleReach(true, 0.2) // 2
 */
export const icicleReach = (natural, snowiness) => Math.max(1, Math.round((natural ? OVERHANG_LENGTH : EAVE_LENGTH) * snowiness));

/**
 * Command. Icicles under roof edges, overhangs and cave mouths, and frozen spray beside falling water, in one column.
 *
 * @param {Uint16Array} out - column blocks from y = 0, CS * CS per layer (the column's own height)
 * @param {Int32Array} surf - ground height per (x, z), index z * CS + x (NO_GROUND = none)
 * @param {Uint8Array} biomes - biome per (x, z)
 * @param {number} x0 - world x of the column's first cell
 * @param {number} z0 - world z of the column's first cell
 * @param {{snowiness: Function, roll: (wx: number, wz: number, salt: number) => number}} field - see snow.js coverSnow
 */
export function frostFringe(out, surf, biomes, x0, z0, field) {
  const colH = flatHeight(out), ctx = columnContext(out, colIndex, CS, colH);
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const wx = x0 + x, wz = z0 + z, ground = surf[z * CS + x];
    if (ground === NO_GROUND) continue;
    for (let y = Math.max(2, ground - MOUTH_DEPTH); y < colH - 2; y++) {
      const here = out[colIndex(x, y, z)];
      const snowiness = field.snowiness(wx, wz, y, biomes[z * CS + x]);
      if (snowiness <= 0) continue;
      let salt = SALT + y * 4;
      const rnd = () => field.roll(wx, wz, salt++);
      if (here === AIR) hangFromEdge(ctx, x, y, z, ground, snowiness, rnd);
      else if (blocks[here].liquid === "water") freezeFall(ctx, x, y, z, snowiness, rnd);
    }
  }
}

/** Command. An icicle cluster under the host above an air cell, when that host ends at an open edge beside it. */
function hangFromEdge(ctx, x, y, z, ground, snowiness, rnd) {
  const above = ctx.get(x, y + 1, z);
  if (!isHost(above)) return;
  const edge = SIDES.some(([dx, dz]) => ctx.get(x + dx, y, z + dz) === AIR && !isHost(ctx.get(x + dx, y + 1, z + dz)));
  if (!edge) return;
  const natural = NATURAL.test(blocks[above].key), mouth = y < ground;
  const chance = (mouth ? MOUTH_CHANCE : natural ? OVERHANG_CHANCE : EAVE_CHANCE) * snowiness;
  if (rnd() >= chance) return;
  const reach = icicleReach(natural || mouth, snowiness);
  growCluster(ctx, x, y, z, {material: "ice", down: true, length: 1 + Math.floor(rnd() * reach), rnd, wet: false});
}

/** Command. Ice sheets on the open side cells of falling water that touch rock, and an ice spike on the floor beside the fall. */
function freezeFall(ctx, x, y, z, snowiness, rnd) {
  if (ctx.get(x, y - 1, z) !== AIR && blocks[ctx.get(x, y - 1, z)]?.liquid !== "water") return; // only where the water falls (or lands)
  for (const [dx, dz] of SIDES) {
    const side = ctx.get(x + dx, y, z + dz);
    if (side !== AIR) continue;
    const sx = x + dx, sz = z + dz;
    const backed = isHost(ctx.get(sx, y - 1, sz)) || SIDES.some(([ex, ez]) => isHost(ctx.get(sx + ex, y, sz + ez))); // rock under it or beside it
    if (backed && rnd() < SHEET_CHANCE * snowiness) ctx.set(sx, y, sz, ID.ice);
    else if (isHost(ctx.get(sx, y - 1, sz)) && rnd() < SPIKE_CHANCE * snowiness)
      growSpike(ctx, sx, y, sz, {material: "ice", down: false, length: 1 + Math.floor(rnd() * SPIKE_LENGTH), root: 8});
  }
}
