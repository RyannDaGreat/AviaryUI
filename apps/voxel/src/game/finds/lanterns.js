/**
 * Lantern and bulb models for blocks: stacks of small boxes (in 16ths of a block, with a tile for each box), not plain boxes. blocks.js calls
 * `lanternBoxes` for the standing lantern and `registerLanternBlocks` after the fairy lights; the town's lamp posts carry the same lantern.
 *
 * Styles: iron (a black frame), brass (a brass frame), paper (a stepped paper orb). Standing ones have a handle ring; hanging ones a chain to the
 * top of the cell. The glass core is a lit tile, so the flame shows through the frame.
 */

/** Tiles of the frames and chains (all exist: furniture/tiles.js metals and shapes/define.js chain). */
const FRAME_TILES = {iron: ["fm_black", "#44464e"], brass: ["fm_brass", "#c9a24a"]};
const CHAIN = ["chain_link", "#7c808c"];
/** The glass core tile of each lantern (lit tiles that exist). */
const CORE_TILES = {warm: ["lumen", "#fff1b0"], red: ["plaster_red", "#ff6a5a"], green: ["plaster_green", "#6aff8a"], blue: ["plaster_blue", "#7aa0ff"]};

/**
 * Query. Six tile layers (one per face) for a tile; registers the tile when it is new.
 * @param {Function} registerTile - blocks.js `registerTile(name, colour)`
 * @param {[string, string]} tile - [name, colour]
 * @returns {number[]} six layer indices
 */
const faces = (registerTile, [name, colour]) => Array(6).fill(registerTile(name, colour));

/**
 * Query. The boxes of a lantern of a metal style: a foot, four corner posts round a glowing core, a two-step cap and either a handle ring
 * (standing) or a chain to the top of the cell (hanging).
 *
 * @param {Function} registerTile
 * @param {"iron"|"brass"} metal @param {boolean} hanging
 * @param {keyof CORE_TILES} [glass] - colour of the glass core
 * @returns {number[][]} boxes [x0, y0, z0, x1, y1, z1, layers]
 *
 * @example lanternBoxes((n, c) => 1, "iron", false).length // 11
 * @example lanternBoxes((n, c) => 1, "brass", true).length // 9
 */
export function lanternBoxes(registerTile, metal, hanging, glass = "warm") {
  const frame = faces(registerTile, FRAME_TILES[metal]), core = faces(registerTile, CORE_TILES[glass]), chain = faces(registerTile, CHAIN);
  const boxes = [
    [5, 0, 5, 11, 1, 11, frame], // foot plate
    [5, 1, 5, 6, 8, 6, frame], [10, 1, 5, 11, 8, 6, frame], [5, 1, 10, 6, 8, 11, frame], [10, 1, 10, 11, 8, 11, frame], // corner posts
    [6, 1, 6, 10, 8, 10, core], // glass with the flame
    [4, 8, 4, 12, 9, 12, frame], [5, 9, 5, 11, 10, 11, frame], // cap, two steps
  ];
  if (hanging) boxes.push([7, 10, 7, 9, 16, 9, chain]);
  else boxes.push([6, 10, 7, 7, 14, 9, frame], [9, 10, 7, 10, 14, 9, frame], [6, 14, 7, 10, 15, 9, frame]); // the handle: two uprights and a bar
  return boxes;
}

/**
 * Query. The boxes of a paper lantern: a stepped orb of paper (the lit glass tile), a dark cap, a ring at the top and a tassel; it hangs from the top of the cell.
 *
 * @example paperLanternBoxes((n, c) => 1, "red").length // 7
 */
export function paperLanternBoxes(registerTile, glass) {
  const dark = faces(registerTile, FRAME_TILES.iron), paper = faces(registerTile, CORE_TILES[glass]), chain = faces(registerTile, CHAIN);
  return [
    [7, 14, 7, 9, 16, 9, chain], [6, 13, 6, 10, 14, 10, dark],
    [5, 11, 5, 11, 13, 11, paper], [4, 7, 4, 12, 11, 12, paper], [5, 5, 5, 11, 7, 11, paper],
    [6, 4, 6, 10, 5, 10, dark], [7, 1, 7, 9, 4, 9, dark],
  ];
}

/**
 * Query. The boxes of a fairy light bulb: a socket and a stepped teardrop hanging from the top of the cell.
 *
 * @example bulbBoxes((n, c) => 1, "red").length // 5
 */
export function bulbBoxes(registerTile, glass) {
  const dark = faces(registerTile, FRAME_TILES.iron), lit = faces(registerTile, CORE_TILES[glass]);
  return [[7, 14, 7, 9, 16, 9, dark], [6, 11, 6, 10, 14, 10, lit], [5, 7, 5, 11, 11, 11, lit], [6, 5, 6, 10, 7, 10, lit], [7, 3, 7, 9, 5, 9, lit]];
}

/** The glass colours with their names and the block colour (particles). */
export const GLASS = {warm: ["Warm", "#ffd78a"], red: ["Red", "#ff6a5a"], green: ["Green", "#6aff8a"], blue: ["Blue", "#7aa0ff"]};

/**
 * Command. Registers the new lantern blocks: brass standing lantern, iron and brass hanging lanterns (a chain to the ceiling or a rope), and
 * paper lanterns in four colours.
 *
 * @param {{def: Function, registerTile: Function}} api - blocks.js `def`, `registerTile`
 */
export function registerLanternBlocks({def, registerTile}) {
  const LANTERN = {opaque: false, hardness: 0.4, tool: "any", sound: "metal", color: "#f0b84a", light: 14, cat: "light"};
  def("lantern_brass", "Brass Lantern", "lumen", {...LANTERN, shape: "box", boxes: lanternBoxes(registerTile, "brass", false), attached: "floor", color: "#d8b050"});
  def("lantern_chained", "Chained Lantern", "lumen", {...LANTERN, shape: "box", solid: false, alpha: "cutout", boxes: lanternBoxes(registerTile, "iron", true), place: "hang", attached: "ceiling_or_rope"});
  def("lantern_brass_chained", "Chained Brass Lantern", "lumen", {...LANTERN, shape: "box", solid: false, alpha: "cutout", boxes: lanternBoxes(registerTile, "brass", true), place: "hang", attached: "ceiling_or_rope", color: "#d8b050"});
  for (const [key, [name, colour]] of Object.entries(GLASS)) {
    def(`lantern_paper_${key}`, `${name} Paper Lantern`, CORE_TILES[key][0], {opaque: false, solid: false, alpha: "cutout", boxes: paperLanternBoxes(registerTile, key), hardness: 0.2, tool: "any", sound: "cloth", color: colour, light: 12, cat: "light", shape: "box", place: "hang", attached: "ceiling_or_rope"});
  }
}
