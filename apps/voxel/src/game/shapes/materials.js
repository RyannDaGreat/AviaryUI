/**
 * Which materials get which shapes (PALETTE DISCIPLINE: a shape only exists in the materials that a palette already uses; nothing is
 * generated for every block). Keys are block keys that exist in the registry. Existing stair and slab families (blocks.js `FAMILIES`)
 * are always included for the shapes that are new to them (upside-down stairs, vertical slabs).
 */

/** Plain blocks that gain slabs and stairs: natural stones, the castle's bricks and marble. */
export const SLAB_STAIR_STONES = ["stone", "deepstone", "basalt", "chalk", "slate", "mossstone", "marble", "keep_brick", "keep_tile"];
/** Painted blocks (plaster of each colour) that gain slabs and stairs: for houses and towns. */
export const PLASTER_COLORS = ["white", "gray", "black", "red", "orange", "yellow", "green", "teal", "blue", "purple", "pink"];
/** Blocks that gain a wall (the old `stone_wall` stays the stone-brick wall). */
export const WALL_MATERIALS = ["stone", "rubble_brick", "mossy_brick", "basalt_brick", "deep_brick", "chalk_brick", "slate_tile", "red_brick", "salt_brick", "keep_brick", "mossstone"];
/** The four woods that have planks: they get fences (oak's fence is the old `fence` block). Gates and trapdoors are multiblock kinds (doors/). */
export const PLANK_WOODS = ["oak", "pine", "cloud", "bog"];
/** Glass blocks that gain a pane. */
export const PANE_GLASS = ["glass", "glass_red", "glass_blue", "glass_green", "glass_amber"];
/**
 * Pure function. The pane block key for a glass block key (the glass key itself when that glass has no pane).
 *
 * @param {string} glassKey
 * @returns {string}
 * @example paneKeyOf("glass") // "pane_clear"
 * @example paneKeyOf("glass_amber") // "pane_amber"
 * @example paneKeyOf("moon_glass") // "moon_glass"
 */
export const paneKeyOf = glassKey => PANE_GLASS.includes(glassKey) ? `pane_${glassKey.replace(/^glass_?/, "") || "clear"}` : glassKey;
/** Logs placed along the axis of the face you click, and the stripped versions the hatchet makes. Their horizontal bark tile `_log_side_h` must exist. */
export const AXIS_LOGS = ["oak", "pine", "cloud", "bog", "redwood", "snag"];
/** Woods whose logs can be stripped (they have planks to take the colour from). */
export const STRIPPED_WOODS = ["oak", "pine", "cloud", "bog"];
/** Colours of carpets: the fluff colours. */
export const CARPET_COLORS = PLASTER_COLORS;
