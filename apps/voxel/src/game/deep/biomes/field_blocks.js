/**
 * Blocks of the Geode Field (deep/biomes/geode_field.js), as rows [key, name, tile, options] for deep/biomes/blocks.js (batch `field294`):
 *  - Geode (three blocks, one look): a lump of agate lying on the plain. The three differ only inside: a dull one is solid, a bright one is hollow with crystal, a rich one is hollow and full.
 *    Tap one (right-click) and it tells you which; break it with a pick and it cracks open (deep/biomes/geode_crack.js), gives its loot and leaves an Open Geode of its own kind.
 *  - Open Geode (three blocks): the half that is left, a cup of agate with the crystal showing. Cut it with a pick for agate chips.
 * Every tile is matt and has no speck (field_tiles.js).
 */

/** The grades in order: [grade, hardness of the lump (a richer one is harder, so the pick works longer), colour of the crystal inside, light of the open half, light colour]. */
export const GRADES = [
  ["dull", 1.2, "#aab0ba", 0, null],
  ["bright", 1.8, "#9a62d8", 0, null],
  ["rich", 2.6, "#e8b04a", 8, "#ffc96a"],
];
/** The shape of a lump: a wide foot and a smaller dome on it (boxes in sixteenths of a block); the open half is a low cup. */
const LUMP_BOXES = [[1, 0, 1, 15, 6, 15], [3, 6, 3, 13, 11, 13]], OPEN_BOXES = [[1, 0, 1, 15, 7, 15]];
/** The block key of a lump and of its open half, by grade index: the first of each keeps the plain key, the others get a letter. */
export const lumpKey = i => i ? `geode_lump_${"abc"[i]}` : "geode_lump";
export const openKey = i => i ? `geode_open_${"abc"[i]}` : "geode_open";

/** The suffix letters used in the tile names of the open halves (field_tiles.js). */
const TILE_LETTER = "abc";

export const FIELD_BLOCKS = [
  ...GRADES.map(([grade, hardness], i) => [lumpKey(i), "Geode", "geode_lump", {
    shape: "box", boxes: LUMP_BOXES, opaque: false, hardness, tool: "pick", sound: "stone", color: "#8f8798", cat: "nature", drop: null, geode: grade, leaves: openKey(i), hideItem: i > 0,
    desc: "Cracked agate. Tap it: a ring means hollow. A pick opens it.",
  }]),
  ...GRADES.map(([grade, , color, light, lightColor], i) => [openKey(i), "Open Geode", {top: `geode_open_${TILE_LETTER[i]}`, bottom: "geode_lump", side: "geode_lump"}, {
    shape: "box", boxes: OPEN_BOXES, opaque: false, hardness: 0.7, tool: "pick", sound: "stone", color, cat: "nature", drop: "agate_chip", dropMin: 1, dropMax: 2, hideItem: i > 0, ...(light ? {light, lightColor} : {}),
    desc: `A geode cracked in half, with ${grade === "dull" ? "grey quartz" : grade === "bright" ? "violet crystal" : "golden crystal"} in the cup.`,
  }]),
];
