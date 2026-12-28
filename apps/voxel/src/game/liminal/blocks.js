/**
 * Blocks of the liminal places: the Yellow Rooms (an endless backrooms-style level), the seams that let you slip into it from the home world,
 * and the dead mall under the field stair. `registerLiminalBlocks(def, blocks, ID)` is called once from blocks.js after every other registration
 * (ids are appended, older ids never move). Every block is `late` and `noItem`: a block item made by the block-item loop of items.js would
 * shift the ids of later items in old saves.
 *
 * Intra-block geometry: light fittings, signs, puddles, stains, pipes, partitions, balloons, the tripod and the phone are box models in 16ths;
 * the wall-face things (outlets, vents, breaker panels, elevator doors, call buttons, the vending machine) are cubes with one front face, so a
 * wall of them still meshes as plain cubes.
 *
 * PALETTE DISCIPLINE: `lim_` blocks are placed only in the Yellow Rooms (and one seam piece in the mall's service corridor); `mall_` blocks only
 * in the mall under the field stair.
 */

/** Face names in face order, and the face each facing (0 n, 1 e, 2 s, 3 w) looks out of. */
const FACES = ["+x", "-x", "+y", "-y", "+z", "-z"], FRONT = ["-z", "+x", "+z", "-x"], LETTER = ["n", "e", "s", "w"];
/** Light of a lit panel, a dim tube, the exit sign glow, a vending machine, a seam's shimmer, the way out, a store band and the false skylight. */
const LIGHT = {panel: 14, dim: 8, sign: 7, vending: 9, seam: 4, wayOut: 15, band: 9, sky: 15};
/** Furniture that has an upside-down twin for the room whose furniture hangs from the ceiling. */
export const FLIPPED = ["chair_office_black", "table_dining_oak", "desk_pc_white", "lamp_floor_white", "sofa_gray", "trash_bin"];
/** Furniture that has a sunk twin (half swallowed by the floor), and how far it sinks in 16ths. */
export const SUNK = ["chair_office_black", "sofa_gray", "table_dining_oak", "desk_pc_white", "armchair_red"], SINK = 9;

/** Pure function. Key of a sunk furniture twin. @example sunkKey("sofa_gray") // "lim_sunk_sofa_gray" */
export const sunkKey = key => `lim_sunk_${key}`;

/**
 * Pure function. The boxes of a model sunk `by` 16ths into the floor: each box moved down and cut at the floor; boxes wholly under it dropped.
 *
 * @example sinkBoxes([[0, 0, 0, 16, 4, 16], [4, 4, 4, 12, 16, 12]], 9) // [[4, 0, 4, 12, 7, 12]]
 */
export function sinkBoxes(boxes, by) {
  return boxes.filter(b => b[4] - by > 0).map(b => [b[0], Math.max(0, b[1] - by), b[2], b[3], b[4] - by, b[5], ...b.slice(6)]);
}

/** Pure function. Key of a flipped furniture twin. @example flipKey("sofa_gray") // "lim_flip_sofa_gray" */
export const flipKey = key => `lim_flip_${key}`;

/**
 * Pure function. A box (16ths) mirrored top to bottom, with its per-face tile layers swapped up for down.
 *
 * @param {number[]} b - [x0, y0, z0, x1, y1, z1, layers?]
 * @returns {number[]}
 * @example flipBox([0, 0, 0, 16, 4, 16]) // [0, 12, 0, 16, 16, 16]
 * @example flipBox([0, 0, 0, 16, 4, 16, [1, 2, 3, 4, 5, 6]])[6] // [1, 2, 4, 3, 5, 6]
 */
export function flipBox(b) {
  const out = [b[0], 16 - b[4], b[2], b[3], 16 - b[1], b[5]];
  if (b[6]) out.push([b[6][0], b[6][1], b[6][3], b[6][2], b[6][4], b[6][5]]);
  return out;
}

/**
 * Pure function. A thin panel box along x (axis 0: spans x, thin in z) or along z (axis 1), from y0 to y1 (16ths), `thick` 16ths thick, centred.
 *
 * @example panelBox(0, 0, 16, 2) // [0, 0, 7, 16, 16, 9]
 * @example panelBox(1, 0, 16, 2) // [7, 0, 0, 9, 16, 16]
 */
export function panelBox(axis, y0, y1, thick) {
  const a = 8 - thick / 2, b = 8 + thick / 2;
  return axis === 0 ? [0, y0, a, 16, y1, b] : [a, y0, 0, b, y1, 16];
}

/**
 * Command. Registers every liminal block.
 *
 * @param {Function} def - the registry's def(key, name, tiles, options)
 * @param {object[]} blocks - the registry so far (flipped furniture copies its source's boxes and tiles)
 * @param {Record<string, number>} ID - key to id
 */
export function registerLiminalBlocks(def, blocks, ID) {
  const own = {late: true, noItem: true, cat: "build"};
  const wall = {...own, hardness: 1, sound: "wood", color: "#c4b260"};
  def("lim_wallpaper", "Yellow Wallpaper", "lim_wallpaper", wall);
  def("lim_wallpaper_damp", "Damp Wallpaper", "lim_wallpaper_damp", {...wall, color: "#a89050"});
  def("lim_wallpaper_peel", "Peeling Wallpaper", "lim_wallpaper_peel", wall);
  def("lim_wallpaper_party", "Party Wallpaper", "lim_wallpaper_party", {...wall, color: "#e8dc96"});
  def("lim_carpet", "Old Carpet", "lim_carpet", {...own, hardness: 0.6, sound: "cloth", color: "#aa985c"});
  def("lim_carpet_damp", "Wet Carpet", "lim_carpet_damp", {...own, hardness: 0.6, sound: "mud", color: "#70623c", desc: "It squelches."});
  def("lim_ceiling", "Ceiling Tile", "lim_ceiling", {...own, hardness: 0.5, sound: "cloth", color: "#d6d0ba"});
  def("lim_ceiling_stain", "Stained Ceiling Tile", "lim_ceiling_stain", {...own, hardness: 0.5, sound: "cloth", color: "#c8b890"});
  def("lim_fluoro", "Ceiling Light", "lim_fluoro", {...own, hardness: 0.4, sound: "glass", color: "#fafaec", light: LIGHT.panel});
  def("lim_fluoro_dim", "Buzzing Light", "lim_fluoro_dim", {...own, hardness: 0.4, sound: "glass", color: "#d6d6c4", light: LIGHT.dim});
  def("lim_fluoro_dead", "Dead Light", "lim_fluoro_dead", {...own, hardness: 0.4, sound: "glass", color: "#80807a"});
  def("lim_ceiling_half", "Low Ceiling", "lim_ceiling", {...own, hardness: 0.5, sound: "cloth", color: "#d6d0ba", shape: "box", boxes: [[0, 8, 0, 16, 16, 16]], opaque: false});
  def("lim_pool_tile", "Pool Tile", "lim_pool_tile", {...own, hardness: 1.5, sound: "stone", color: "#e2e8ea"});
  def("lim_pool_trim", "Pool Tile Stripe", "lim_pool_trim", {...own, hardness: 1.5, sound: "stone", color: "#3c8cbe"});
  def("lim_drywall", "Plasterboard", "lim_drywall", {...wall, color: "#d6d2c4"});
  def("lim_hotel_carpet", "Hotel Carpet", "lim_hotel_carpet", {...own, hardness: 0.6, sound: "cloth", color: "#702228"});
  def("lim_hotel_wall", "Hotel Wallpaper", "lim_hotel_wall", {...wall, color: "#c4b296"});
  def("lim_void", "Nothing", "lim_void", {...own, hardness: 4, sound: "cloth", color: "#08080a"});
  def("lim_seam", "Wrong Wallpaper", "lim_seam", {...own, hardness: -1, drop: null, solid: false, opaque: false, color: "#c4b260", light: LIGHT.seam, liminal: "in",
    desc: "The picture of this wall slipped. Walk into it."});
  def("lim_way_out", "Way Out", "lim_way_out", {...own, hardness: -1, drop: null, solid: false, opaque: false, color: "#f4f4ee", light: LIGHT.wayOut, liminal: "out",
    desc: "White light. Walk into it."});

  const thin = {...own, shape: "box", opaque: false, hardness: 0.4};
  def("lim_puddle", "Puddle", "lim_puddle", {...own, shape: "carpet", boxes: [[0, 0, 0, 16, 1, 16]], solid: false, opaque: false, alpha: "blend", replaceable: true, hardness: 0, drop: null, sound: "water", color: "#788488"});
  def("lim_stain", "Stain", "lim_stain", {...own, shape: "carpet", boxes: [[0, 0, 0, 16, 1, 16]], solid: false, opaque: false, alpha: "cutout", replaceable: true, hardness: 0, drop: null, color: "#5a4c2c"});
  def("lim_streamer", "Streamer", "lim_streamer", {...own, shape: "carpet", boxes: [[0, 15, 0, 16, 16, 16]], carpetY: 0.97, solid: false, opaque: false, alpha: "cutout", hardness: 0, drop: null, color: "#e650a0"});
  for (const axis of [0, 1]) {
    const k = axis ? "z" : "x";
    def(`lim_exit_sign_${k}`, "Exit Sign", axis ? {all: "lim_dark_metal", "+x": "lim_exit_sign_m", "-x": "lim_exit_sign"} : {all: "lim_dark_metal", "+z": "lim_exit_sign", "-z": "lim_exit_sign_m"},
      {...thin, solid: false, boxes: [panelBox(axis, 6, 16, 2)], light: LIGHT.sign, sound: "metal", color: "#46e678"});
    def(`lim_partition_${k}`, "Office Partition", "lim_drywall", {...thin, boxes: [panelBox(axis, 0, 16, 2)], sound: "cloth", color: "#d6d2c4"});
    def(`lim_grille_${k}`, "Shutter Grille", "lim_grille", {...thin, boxes: [panelBox(axis, 0, 16, 1)], alpha: "cutout", sound: "metal", color: "#a0a6ac"});
    def(`lim_rail_${k}`, "Handrail", "lim_rail", {...thin, boxes: [panelBox(axis, 0, 16, 2)], alpha: "cutout", sound: "metal", color: "#a0a6ac"});
    def(`lim_pipe_${k}`, "Pipe", "lim_pipe", {...thin, boxes: [axis ? [5, 5, 0, 11, 11, 16] : [0, 5, 5, 16, 11, 11]], sound: "metal", color: "#808480"});
  }
  def("lim_pipe_y", "Pipe", "lim_pipe", {...thin, boxes: [[5, 0, 5, 11, 16, 11]], sound: "metal", color: "#808480"});
  for (const c of ["red", "blue", "yellow"]) def(`lim_balloon_${c}`, "Balloon", `lim_balloon_${c}`, {...thin, solid: false, hardness: 0, drop: null, sound: "cloth", boxes: [[4, 6, 4, 12, 15, 12], [5, 5, 5, 11, 6, 11], [8, 0, 8, 9, 5, 9]], color: {red: "#d6343c", blue: "#3c6ed6", yellow: "#f0c83c"}[c]});
  def("lim_cake", "Cake", {top: "lim_cake_top", bottom: "lim_cake_side", side: "lim_cake_side"}, {...thin, hardness: 0.2, sound: "cloth", boxes: [[3, 0, 3, 13, 6, 13]], color: "#f6ece2"});
  def("lim_tripod", "Camcorder on a Tripod", {all: "lim_dark_metal", "-z": "lim_camera"}, {...thin, sound: "metal", color: "#2c2e32",
    boxes: [[2, 0, 2, 4, 10, 4], [12, 0, 2, 14, 10, 4], [7, 0, 12, 9, 10, 14], [6, 10, 6, 10, 12, 10], [5, 12, 3, 11, 16, 12]]});
  def("lim_phone", "Desk Phone", "lim_phone", {...thin, hardness: 0.2, sound: "wood", boxes: [[3, 0, 4, 13, 3, 12], [3, 3, 4, 13, 6, 7]], color: "#d2c8b0", ageUse: "phone", desc: "Right click to answer."});

  const face = (key, name, sideTile, frontTile, o) => { for (const f of [0, 1, 2, 3]) def(`${key}_${LETTER[f]}`, name, {all: sideTile, [FRONT[f]]: frontTile}, {...own, facing: f, ...o}); };
  face("lim_outlet", "Wall Outlet", "lim_wallpaper", "lim_outlet", wall);
  face("lim_vent", "Air Vent", "lim_wallpaper", "lim_vent", wall);
  face("lim_call", "Call Button", "lim_wallpaper", "lim_call", {...wall, light: 3});
  face("lim_elevator", "Elevator Door", "lim_wallpaper", "lim_elevator", {...wall, sound: "metal", hardness: 3});
  face("lim_breaker", "Breaker Panel", "lim_dark_metal", "lim_breaker", {...own, hardness: 2, sound: "metal", color: "#84888a"});
  face("lim_vending_lo", "Vending Machine", "lim_vending_side", "lim_vending_lo", {...own, hardness: 2, sound: "metal", color: "#aa282c", light: LIGHT.vending});
  face("lim_vending_hi", "Vending Machine", "lim_vending_side", "lim_vending_hi", {...own, hardness: 2, sound: "metal", color: "#aa282c", light: LIGHT.vending});

  for (const key of FLIPPED) {
    const src = blocks[ID[key]];
    if (!src?.boxes) throw new Error(`liminal: no furniture "${key}" to turn upside down`);
    const tiles = Object.fromEntries(FACES.map((f, i) => [f, src.tileNames[i === 2 ? 3 : i === 3 ? 2 : i]]));
    def(flipKey(key), `Upside-Down ${src.name}`, tiles, {...own, shape: "box", opaque: false, boxes: src.boxes.map(flipBox), hardness: src.hardness, sound: src.sound, color: src.color, drop: null});
  }

  for (const key of SUNK) {
    const src = blocks[ID[key]];
    if (!src?.boxes) throw new Error(`liminal: no furniture "${key}" to sink`);
    def(sunkKey(key), `Swallowed ${src.name}`, Object.fromEntries(FACES.map((f, i) => [f, src.tileNames[i]])), {...own, shape: "box", opaque: false, boxes: sinkBoxes(src.boxes, SINK), hardness: src.hardness, sound: src.sound, color: src.color, drop: null});
  }
  def("lim_shoes", "Shoes in the Floor", "lim_shoe", {...thin, solid: false, hardness: 0.2, sound: "cloth", color: "#342c28", boxes: [[3, 0, 4, 6, 3, 9], [9, 0, 6, 12, 3, 11]]});
  def("lim_stop_post", "Sign Post", "lim_pipe", {...thin, boxes: [[7, 0, 7, 9, 16, 9]], sound: "metal", color: "#808480"});
  def("lim_figure_lo", "Still Figure", "lim_plaster", {...thin, hardness: 0.6, sound: "cloth", color: "#ece8de", boxes: [[3, 0, 3, 5, 8, 5], [11, 0, 3, 13, 8, 5], [3, 0, 11, 5, 8, 13], [11, 0, 11, 13, 8, 13], [3, 8, 3, 13, 10, 13], [5, 10, 4, 11, 16, 12]]});
  def("lim_figure_hi", "Still Figure", "lim_plaster", {...thin, hardness: 0.6, sound: "cloth", color: "#ece8de", boxes: [[5, 0, 4, 11, 4, 12], [6, 4, 6, 10, 11, 11]]});
  def("lim_red_lamp", "Red Street Lamp", "lim_red_lamp", {...own, hardness: 0.6, sound: "glass", color: "#ec3c24", light: LIGHT.sign + 5});
  for (const axis of [0, 1]) {
    const k = axis ? "z" : "x";
    def(`lim_stop_sign_${k}`, "Stop Sign", "lim_stop", {...thin, solid: false, alpha: "cutout", boxes: [panelBox(axis, 2, 16, 1)], sound: "metal", color: "#c81e24"});
    def(`lim_standee_lo_${k}`, "Cardboard Figure", "lim_standee_lo", {...thin, solid: false, alpha: "cutout", boxes: [panelBox(axis, 0, 16, 1)], sound: "cloth", color: "#3c96dc"});
    def(`lim_standee_hi_${k}`, "Cardboard Figure", "lim_standee_hi", {...thin, solid: false, alpha: "cutout", boxes: [panelBox(axis, 0, 16, 1)], sound: "cloth", color: "#f0c8a0", ageUse: "standee"});
  }
  face("lim_tally", "Marked Wallpaper", "lim_wallpaper", "lim_tally", wall);
  face("lim_hands", "Marked Wallpaper", "lim_wallpaper", "lim_hands", wall);
  face("lim_drawing", "Marked Wallpaper", "lim_wallpaper", "lim_drawing", wall);

  const mall = {...own, hardness: 1.5, sound: "stone"};
  def("mall_terrazzo", "Mall Terrazzo", "mall_terrazzo", {...mall, color: "#ded4be"});
  def("mall_steel", "Brushed Steel", "mall_steel", {...mall, sound: "metal", color: "#a0a6ac"});
  def("mall_band_teal", "Store Sign (teal)", "mall_band_teal", {...mall, sound: "glass", color: "#48a096", light: LIGHT.band});
  def("mall_band_coral", "Store Sign (coral)", "mall_band_coral", {...mall, sound: "glass", color: "#de7864", light: LIGHT.band});
  def("mall_band_gold", "Store Sign (gold)", "mall_band_gold", {...mall, sound: "glass", color: "#c49646", light: LIGHT.band});
  def("mall_sky", "False Skylight", "mall_sky", {...mall, sound: "glass", color: "#d6e8f6", light: LIGHT.sky, desc: "Daylight, thirty blocks under the grass."});
  def("mall_planter", "Planter", {top: "dirt", bottom: "mall_planter", side: "mall_planter"}, {...mall, color: "#b09674"});
  face("mall_directory", "Mall Directory", "mall_steel", "mall_directory", {...mall, sound: "metal", color: "#282e36", light: 5});
}
