/**
 * Visible age on a village home: roof patches in another material, mended wall cells, a little moss. An old house in a real village has been
 * re-roofed in parts and patched where the weather got in, so no two roofs on a lane are one colour all over. Everything is chosen from the
 * house's own seed, so every column that draws part of the house agrees.
 */
import {ID, blocks} from "../../blocks.js";
import {rng} from "../../noise.js";
import {pick} from "../kit.js";
import {STOREY} from "./homes.js";
import {PITCHED_FAMILIES} from "./vocab.js";

/** Patches on a roof for age 1 and age 2 houses: a base count plus this many per age step. */
const ROOF_PATCH_BASE = 2, ROOF_PATCH_PER_AGE = 2;
/** Cells in a roof patch along u (a mended strip), and tries per patch (a try misses when it lands on air or a gable end). */
const PATCH_LENGTH = 3, PATCH_TRIES = 12;
/** Wall repairs on a house of age 2, and the materials a wall is mended with. */
const WALL_REPAIRS = 4, REPAIR_KEYS = ["oak_planks", "mossy_brick", "cobble", "logwall_oak"];

/**
 * Pure function. The block key of the same shape in another roof family, or null when `key` does not belong to the family.
 *
 * @param {string} key - block key such as "slate_tile_stair_n"
 * @param {string} from - family key ("slate_tile")
 * @param {string} to - family key to move to ("thatch")
 * @returns {string|null}
 *
 * @example swapFamily("slate_tile_stair_n", "slate_tile", "thatch") // "thatch_stair_n"
 * @example swapFamily("slate_tile", "slate_tile", "thatch") // "thatch"
 * @example swapFamily("stone_brick", "slate_tile", "thatch") // null
 */
export function swapFamily(key, from, to) {
  if (key === from || key.startsWith(`${from}_stair_`) || key.startsWith(`${from}_slab`)) return to + key.slice(from.length);
  return null;
}

/**
 * Command. Weathers a drawn home: patches of another roof family and, on the oldest houses, mended wall cells. Does nothing for age 0.
 *
 * @param {object} f - frame made by homeFrame (the house already drawn through it)
 * @param {object} h - placed home: L, hw, d, storeys, shapes, roof, walls, age (0 new, 1 patched, 2 old), seed
 */
export function weather(f, h) {
  if (!h.age) return;
  const r = rng(h.seed), n = h.storeys, top = h.shapes[n - 1], topY = h.L + STOREY * (n - 1) + STOREY - 1;
  const patchFamily = pick(PITCHED_FAMILIES.filter(k => k !== h.roof.family), Math.floor(r() * 1000));
  if (h.roof.kind !== "flat") {
    const patches = ROOF_PATCH_BASE + ROOF_PATCH_PER_AGE * (h.age - 1);
    for (let p = 0, done = 0; p < PATCH_TRIES * patches && done < patches; p++) {
      const k = Math.floor(r() * (top.hw + 2)), y = topY + k;
      const u = top.du - top.hw - 1 + Math.floor(r() * (2 * top.hw + 3)), v = top.v0 - 1 + Math.floor(r() * (top.d + 2));
      let hit = false;
      for (let i = 0; i < PATCH_LENGTH; i++) {
        if (!f.inside(u + i, v)) continue;
        const key = blocks[f.get(u + i, y, v)]?.key, to = key && swapFamily(key, h.roof.family, patchFamily);
        if (to && ID[to] !== undefined) { f.set(u + i, y, v, ID[to]); hit = true; }
      }
      if (hit) done++;
    }
  }
  if (h.age < 2) return;
  const wallId = ID[h.walls[0]];
  for (let i = 0; i < WALL_REPAIRS; i++) {
    const side = Math.floor(r() * 4), along = Math.floor(r() * 2 * h.hw + 1) - h.hw, y = h.L + 1 + Math.floor(r() * (STOREY - 1));
    const u = side < 2 ? along : (side === 2 ? -h.hw : h.hw), v = side < 2 ? (side === 0 ? 0 : h.d - 1) : Math.floor(r() * h.d);
    if (!f.inside(u, v) || (u === 0 && v === 0) || f.get(u, y, v) !== wallId) continue;
    f.set(u, y, v, ID[pick(REPAIR_KEYS, Math.floor(r() * 1000))]);
  }
}
