/**
 * The four looks of a Forge Gym plate (gyms/forge.js): the iron plate that stands, the same plate glowing red just before it sinks, the
 * half-sunk plate that is going down or coming back up, and the low swell of lava that closes over it. They are blocks of their own (not `iron_plate`) so a look at one can say what it does
 * (inspect lines in forge.js). `registerForgePlateBlocks(def)` runs once at the end of blocks.js, so no older block id moves.
 */

/** Colour of the iron (the plate tile's own) and of the red-hot plate (the heated tile's). */
const IRON_COLOR = "#4e5460", HOT_COLOR = "#ff7a2a";
/** Tiles reused from other groups: the iron of the Ages, the same plate heated red (ages/tiles.js). */
const IRON_TILE = "age_iron", HOT_TILE = "age_iron_hot";
/** Height of the half-sunk plate, in 16ths of a block. */
const LOW_HEIGHT = 8;
/** The lava swell that closes over a sunk plate: the lava tile, its colour, its height in 16ths, and the burn per second (the same as lava, blocks.js). It gives no light of its own: the lava under it already lights the hall, and a light change costs a relight. */
const SWELL_TILE = "lava", SWELL_COLOR = "#ff6a1a", SWELL_HEIGHT = 5, SWELL_DAMAGE = 4;
/** Shared fields: gym furniture, no item (the machine paints them), hard iron. */
const PLATE = {hardness: 3, tool: "pick", tier: 1, sound: "metal", cat: "build", noItem: true, late: true, drop: null, noWet: true};

/**
 * Command. Registers `forge_plate`, `forge_plate_hot`, `forge_plate_low` and `forge_plate_swell` (appends four blocks).
 *
 * @param {Function} def - blocks.js `def`
 */
export function registerForgePlateBlocks(def) {
  def("forge_plate", "Forge Plate", IRON_TILE, {...PLATE, color: IRON_COLOR, desc: "An iron plate on the lava. It holds, glows, then sinks."});
  def("forge_plate_hot", "Hot Forge Plate", HOT_TILE, {...PLATE, color: HOT_COLOR, desc: "Glowing red. It is about to sink."});
  def("forge_plate_low", "Sinking Forge Plate", IRON_TILE, {...PLATE, color: IRON_COLOR, shape: "box", opaque: false, lightBlock: 0, boxes: [[0, 0, 0, 16, LOW_HEIGHT, 16]],
    desc: "A plate half sunk in the lava, going down or up."});
  def("forge_plate_swell", "Lava Swell", SWELL_TILE, {...PLATE, color: SWELL_COLOR, shape: "box", solid: false, opaque: false, lightBlock: 0, damage: SWELL_DAMAGE, hardness: -1,
    boxes: [[0, 0, 0, 16, SWELL_HEIGHT, 16]], desc: "A wave of lava closing over a plate. It burns."});
}
