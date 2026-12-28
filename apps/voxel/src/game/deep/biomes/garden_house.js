/**
 * The Orangery of the Crystal Garden (garden_geom.js ORANGERY_EVERY): a crystal-and-glass house 15 blocks across that you can see from the far side of the garden, because it is lit.
 *
 *  - Four walls of stained glass between posts of crystal, a door three wide in the middle of each wall, one colour of glass to a wall.
 *  - A stepped roof of stained glass in bands of colour, with a crystal spire on its cap.
 *  - Inside, on a polished floor: the Mother Tree (a tall trunk and a crown), a ring of crystal spires round it, the chest and the gardener's tools in one corner.
 * Everything is a list of cells [dx, h, dz, key] from the middle of the plot's bed and the floor, a pure function of the seed and the plot, so each slab draws its own part.
 */
import {hash3} from "../../noise.js";
import {HUES} from "../../biomes2/xtalmodels.js";
import {HOUSE, plotHues, crystalKey, spireKeys, inCrown} from "./garden_geom.js";

/** The glass colours (the Flooded Cathedral's stained panes, cathedral_blocks.js), in the order the wall and the roof bands step through. */
const PANES = ["red", "amber", "green", "teal", "blue", "violet"];
/** Posts of a wall stand at these offsets along it; the door is the middle three blocks. */
const POSTS = [-HOUSE.half, -3, 3, HOUSE.half];
/** The Mother Tree: its trunk height and the height its crown is centred at. The spires round it: [dx, dz, height]. The chest and the tools stand in the north-west corner. */
const MOTHER = {trunk: 8, crown: 8}, RING = [[4, 4, 3], [-4, 4, 3], [4, -4, 3], [5, 0, 2], [-5, 0, 2], [0, 5, 2]];
const CHEST = [-5, -5], TOOLS = [-4, -5];
const SALT = 9310;

/** Query (memoized pure function). The cells of the Orangery of a plot: [dx, h, dz, block key], from the middle of the bed and the floor. */
const MEMO = new Map();
export function houseCells(seed, px, pz) {
  const key = `${seed}:${px}:${pz}`;
  if (!MEMO.has(key)) MEMO.set(key, build(seed, px, pz));
  return MEMO.get(key);
}

/** Pure function of the seed. Builds the cell list of one Orangery. */
function build(seed, px, pz) {
  const out = [], {half, wall} = HOUSE, [main, accent] = plotHues(seed, px, pz), shift = hash3(seed + SALT, px, 0, pz) % PANES.length;
  const pane = i => `stained_${PANES[((i % PANES.length) + PANES.length) % PANES.length]}`, add = (dx, h, dz, key) => out.push([dx, h, dz, key]);
  for (let dz = -half; dz <= half; dz++) for (let dx = -half; dx <= half; dx++) {
    const ring = Math.max(Math.abs(dx), Math.abs(dz));
    if (ring === half) {
      const along = Math.abs(dz) === half ? dx : dz, side = Math.abs(dz) === half ? (dz > 0 ? 0 : 2) : (dx > 0 ? 1 : 3);
      for (let h = 1; h <= wall; h++) {
        if (POSTS.includes(along)) add(dx, h, dz, `giant_crystal_${HUES[side % 2 ? main : accent]}`);
        else if (Math.abs(along) <= HOUSE.door && h <= wall - 2) continue; // the doorway
        else add(dx, h, dz, pane(shift + side));
      }
    }
    if (ring > 0) add(dx, wall + 1 + (half - ring), dz, pane(shift + half - ring)); // the roof: a ring a block in and a block up at each step
  }
  for (let h = 0; h < HOUSE.spire; h++) add(0, HOUSE.cap + 1 + h, 0, `giant_crystal_${HUES[accent]}`);
  add(0, HOUSE.cap, 0, `giant_crystal_${HUES[main]}`);
  for (let h = 1; h <= MOTHER.trunk; h++) add(0, h, 0, crystalKey(main, "shaftL"));
  for (let h = 1; h <= MOTHER.crown + 3; h++) for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) if (inCrown(0, MOTHER.crown, dx, h, dz) && !(dx === 0 && dz === 0 && h <= MOTHER.trunk)) add(dx, h, dz, `giant_crystal_${HUES[accent]}`);
  for (const [dx, dz, n] of RING) spireKeys(main, n).forEach((k, i) => add(dx, i + 1, dz, k));
  add(CHEST[0], 1, CHEST[1], "vault_chest");
  add(TOOLS[0], 1, TOOLS[1], "fo_tools");
  return out;
}
