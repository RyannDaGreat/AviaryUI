/**
 * Loot of the chests in wild places (the tables are in tables.js). The chests are plain vault chests in the world (no new block); `wildTableAt` names the table of
 * the one at a position by the wild place it stands in, and game.js lootTable asks it before it falls back to the block's own table.
 */
import {planAt} from "../structures.js";

/** Grid cell of the wild places (wild/index.js WILD_GRID.cell; repeated here so the tables file stays data only). */
const CELL = 144;

/** The table of the chests of each wild place type that holds one. */
export const TABLE_OF_TYPE = {trapper_camp: "wild_camp", beached_wreck: "wild_wreck", ruin_field: "wild_ruin", crashed_ship: "wild_ship", tree_village: "wild_camp", hermit_hut: "wild_camp", watch_line: "wild_ruin", abandoned_mine: "wild_ruin", wreck_beach: "wild_wreck", monastery: "wild_ruin", alpine_hut: "wild_camp", ruined_convoy: "wild_camp"};

/**
 * Query. The wild loot table of a chest at a position: the table of the wild place whose rectangle holds it, or null (an ordinary chest).
 *
 * @param {object} gen - terrain @param {number} x @param {number} z
 * @returns {string|null}
 */
export function wildTableAt(gen, x, z) {
  const type = wildTypeAt(gen, x, z);
  return type ? TABLE_OF_TYPE[type] ?? null : null;
}

/**
 * Query. The type of the wild place whose rectangle holds a position (a key of TABLE_OF_TYPE and of wild/index.js WILD), or null.
 *
 * @param {object} gen - terrain @param {number} x @param {number} z
 * @returns {string|null}
 */
export function wildTypeAt(gen, x, z) {
  const plan = planAt(gen, "wild", Math.floor(x / CELL), Math.floor(z / CELL));
  return plan && x >= plan.rect[0] && x <= plan.rect[2] && z >= plan.rect[1] && z <= plan.rect[3] ? plan.type : null;
}
