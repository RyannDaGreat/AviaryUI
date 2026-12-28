/**
 * The forest floor under a tree: humus or needle floor on the ground, and leaf litter, needles, petals or moss lying on it.
 * Each cell decides from its own world position, so two columns that both see the same tree agree on every cell.
 */
import {ID, blocks} from "../blocks.js";
import {CS, NO_GROUND, colIndex} from "../constants.js";
import {isGrassGround} from "./flora.js";

/** Blocks from the trunk base the floor changes, by kind (default UNDERSTORY_DEFAULT_RADIUS). Kinds not listed here leave the ground alone. */
const RADIUS = {oak: 4, maple: 4, ember: 4, cloud: 3, orchard: 3, blossom: 4, willow: 4, cypress: 3, bog: 3, pine: 3, spruce: 3, redwood: 5, juniper: 2, krummholz: 2};
/** Share of cells next to the trunk that change, falling off linearly to zero at the radius. */
const CENTRE_GROUND_SHARE = 0.9, CENTRE_CARPET_SHARE = 0.55;
const NEEDLE_KINDS = new Set(["pine", "spruce", "redwood", "juniper", "krummholz"]);
const WET_KINDS = new Set(["willow", "cypress", "bog"]);
/** Autumn value above which leaf litter turns red and gold. */
const AUTUMN_FROM = 0.5;

/**
 * Pure function. The carpet block that lies under a kind of tree, or 0 for none.
 *
 * @param {string} kind - tree kind
 * @param {{tint: number, autumn: number}} ctx - grove values in 0..1
 * @param {number} u - roll in [0, 1) choosing between two colours
 * @returns {number} block id
 *
 * @example carpetFor("pine", {tint: 0, autumn: 0}, 0) === ID.pine_needles // true
 * @example carpetFor("oak", {tint: 0, autumn: 0.9}, 0.2) === ID.litter_maple // true (autumn oak: red or gold litter)
 */
export function carpetFor(kind, ctx, u) {
  if (NEEDLE_KINDS.has(kind)) return ID.pine_needles;
  if (WET_KINDS.has(kind)) return ID.moss_patch;
  if (kind === "blossom") return ID.petals_pink;
  if (kind === "orchard") return ID.petals_white;
  if (kind === "maple") return u < 0.5 ? ID.litter_maple : ID.litter_gold;
  if (kind === "oak" || kind === "ember" || kind === "cloud") return ctx.autumn > AUTUMN_FROM ? (u < 0.5 ? ID.litter_maple : ID.litter_gold) : kind === "cloud" ? ID.litter_gold : ID.litter_oak;
  return 0;
}

/**
 * Command. Changes the ground and ground cover around one tree, inside this column only.
 *
 * @param {Uint16Array} out - column blocks from y = 0, CS * CS per layer
 * @param {Int32Array} surf - ground height per (x, z), index z * CS + x (NO_GROUND = none)
 * @param {number} x0 - world x of the column's first cell
 * @param {number} z0 - world z of the column's first cell
 * @param {number} bx - world x of the trunk
 * @param {number} bz - world z of the trunk
 * @param {string} kind - tree kind
 * @param {{tint: number, autumn: number}} ctx - grove values
 * @param {(wx: number, wz: number, salt: number) => number} roll - deterministic roll in [0, 1) per world cell
 */
export function understory(out, surf, x0, z0, bx, bz, kind, ctx, roll) {
  const radius = RADIUS[kind];
  if (!radius) return;
  const floor = NEEDLE_KINDS.has(kind) ? ID.needle_floor : WET_KINDS.has(kind) ? 0 : ID.humus;
  for (let dz = -radius; dz <= radius; dz++) for (let dx = -radius; dx <= radius; dx++) {
    const lx = bx + dx - x0, lz = bz + dz - z0;
    if (lx < 0 || lx >= CS || lz < 0 || lz >= CS) continue;
    const near = 1 - Math.hypot(dx, dz) / radius;
    if (near <= 0) continue;
    const y = surf[lz * CS + lx];
    if (y === NO_GROUND) continue;
    const wx = bx + dx, wz = bz + dz;
    const ground = out[colIndex(lx, y, lz)], above = out[colIndex(lx, y + 1, lz)];
    if (!(isGrassGround(ground) || ground === ID.dirt || ground === ID.humus || ground === ID.needle_floor)) continue;
    if (above !== 0 && !(blocks[above].replaceable && blocks[above].liquid === null && !blocks[above].leaf)) continue;
    if (floor && roll(wx, wz, 61) < near * CENTRE_GROUND_SHARE) out[colIndex(lx, y, lz)] = floor;
    if (roll(wx, wz, 62) < near * CENTRE_CARPET_SHARE) {
      const carpet = carpetFor(kind, ctx, roll(wx, wz, 63));
      if (carpet) out[colIndex(lx, y + 1, lz)] = carpet;
    }
  }
}
