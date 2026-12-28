/**
 * Recipes of the shape blocks. Their items are made by the late block-item loop (every shape block is flagged `late`), so this runs at the very
 * end of items.js and only adds recipes. All of them are made at the bench except carpets, which are sewn by hand.
 */
import {blocks} from "../blocks.js";
import {PLANK_WOODS, WALL_MATERIALS, PANE_GLASS, CARPET_COLORS} from "./materials.js";

/** Slabs, stairs, vertical slabs and walls made from one block: how many come out of how many blocks. */
const SLABS_PER_BATCH = 6, SLAB_BLOCKS = 3, STAIRS_PER_BATCH = 4, STAIR_BLOCKS = 6, WALLS_PER_BATCH = 4, WALL_BLOCKS = 3;
/** Fences per batch: planks and sticks (same as the oak fence). */
const FENCES_PER_BATCH = 3, FENCE_PLANKS = 2, FENCE_STICKS = 2;
/** Panes per batch and the glass blocks they take. */
const PANES_PER_BATCH = 8, PANE_BLOCKS = 3;
/** Carpets per batch and the fluff they take. */
const CARPETS_PER_BATCH = 3, CARPET_FLUFF = 2;

/**
 * Command. Registers the recipes of the shape blocks.
 *
 * @param {(out: string, n: number, ins: Array<[string, number]>, station?: string) => void} R - items.js recipe function
 */
export function registerShapeRecipes(R) {
  const families = blocks.filter(b => b.slabOf && b.half === "bottom").map(b => b.slabOf);
  for (const f of families) {
    if (blocks.some(b => b.late && b.key === `${f}_slab`)) { // a new family: the old ones got slab and stair recipes in items.js
      R(`${f}_slab`, SLABS_PER_BATCH, [[f, SLAB_BLOCKS]], "bench");
      R(`${f}_stair`, STAIRS_PER_BATCH, [[f, STAIR_BLOCKS]], "bench");
      R(f, 1, [[`${f}_slab`, 2]]);
    }
    R(`${f}_vslab`, SLABS_PER_BATCH, [[f, SLAB_BLOCKS]], "bench");
  }
  for (const m of WALL_MATERIALS) R(`wall_${m}`, WALLS_PER_BATCH, [[m, WALL_BLOCKS]], "bench");
  for (const w of PLANK_WOODS.slice(1)) R(`fence_${w}`, FENCES_PER_BATCH, [[`${w}_planks`, FENCE_PLANKS], ["stick", FENCE_STICKS]], "bench");
  for (const g of PANE_GLASS) R(`pane_${g.replace(/^glass_?/, "") || "clear"}`, PANES_PER_BATCH, [[g, PANE_BLOCKS]], "bench");
  for (const c of CARPET_COLORS) R(`carpet_${c}`, CARPETS_PER_BATCH, [[`fluff_${c}`, CARPET_FLUFF]]);
  R("lantern_hanging", 1, [["lantern", 1], ["rope", 1]], "bench");
}
