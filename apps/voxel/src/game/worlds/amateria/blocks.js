/**
 * Blocks and the book item of Amateria. `registerAmateriaBlocks(def)` is called once at the END of blocks.js and `defineAmateriaItems(item)` at
 * the end of items.js, so no older id moves (tests/registry_ids.mjs). A block flag `ageUse` names what the right button does; the runtime
 * (runtime.js `use`) decodes the block by its place in the layout.
 */
import {AMATERIA_AGE} from "./age.js";
import {rampVariants, rampKey, rampBoxes} from "./ramp.js";
import {amateriaModels, faces} from "./shapes.js";

/** Box lists in sixteenths of a block. The rail is a low bed with a lip each side; the lips run along the groove. */
const RAIL_X = [[0, 0, 0, 16, 6, 16], [0, 6, 0, 16, 10, 3], [0, 6, 13, 16, 10, 16]];
const RAIL_Z = [[0, 0, 0, 16, 6, 16], [0, 6, 0, 3, 10, 16], [13, 6, 0, 16, 10, 16]];
const LECTERN = [[2, 0, 2, 14, 10, 14]];
const DIAL = [[2, 0, 2, 14, 12, 14]];
const SLOT = [[1, 0, 1, 15, 8, 15]];
const LEVER = [[6, 0, 6, 10, 14, 10]];

/**
 * Command. Registers every Amateria block.
 *
 * @param {Function} def - the registry's `def(key, name, tiles, options)`
 */
export function registerAmateriaBlocks(def) {
  const fixed = {hardness: -1, drop: null, noItem: true, sound: "wood", cat: "function"};
  const lit = (o, light) => ({...o, light});
  def("link_book_amateria", `Linking Book: ${AMATERIA_AGE.name}`, {top: "amt_book_top", bottom: "oak_planks", side: "age_lectern_side"},
    {late: true, ...fixed, shape: "box", boxes: LECTERN, opaque: false, color: AMATERIA_AGE.cover, ageUse: "book", ageTo: AMATERIA_AGE.id});
  // the track
  const rail = {...fixed, sound: "wood", cat: "build", shape: "box", opaque: false, color: "#4a342a"};
  def("amt_rail_x", "Orb Rail", {top: "amt_rail_top", bottom: "amt_rail_side", side: "amt_rail_side"}, {...rail, boxes: RAIL_X});
  def("amt_rail_z", "Orb Rail", {top: "amt_rail_top", bottom: "amt_rail_side", side: "amt_rail_side"}, {...rail, boxes: RAIL_Z});
  def("amt_lacquer", "Red Lacquer", "amt_lacquer", {...fixed, sound: "wood", cat: "build", color: "#96282a"});
  def("amt_gold", "Gold Trim", "amt_gold", {...fixed, sound: "metal", cat: "build", color: "#deac48"});
  def("amt_board", "Machine Board", "amt_board", {...fixed, sound: "metal", cat: "build", color: "#3a3e4e"});
  def("amt_seal", "Sealed Door", "amt_seal", {...fixed, sound: "stone", color: "#60547a"});
  // the tower's switchboard, the cradle and the blue lamp that starts the ride
  def("amt_cradle", "Orb Cradle", "amt_cradle", {...lit(fixed, 8), sound: "glass", color: "#60e8cc"});
  def("amt_ride_lamp", "Blue Lamp", "amt_ride_lamp", {...lit(fixed, 12), sound: "glass", color: "#6eaaff", ageUse: "ride"});
  for (const [k, name] of [["l", "left"], ["s", "straight"], ["r", "right"]]) {
    def(`amt_dial_${k}`, `Fork Dial (${name})`, {top: "amt_dial_top", bottom: "amt_gold", side: `amt_dial_${k}`}, {...fixed, shape: "box", boxes: DIAL, opaque: false, sound: "metal", color: "#deac48", ageUse: "dial"});
  }
  // glyphs: dark until the machine is solved, then a glowing arrow
  def("amt_glyph_off", "Dark Glyph", "amt_glyph_off", {...fixed, sound: "stone", color: "#1a1a26"});
  for (const [k, name] of [["l", "left"], ["s", "straight"], ["r", "right"]]) def(`amt_glyph_${k}`, `Glyph (${name})`, `amt_glyph_${k}`, {...lit(fixed, 11), sound: "glass", color: "#60e8cc"});
  // the Weighbridge: pan slots (empty, wood, bronze, lead), the hook wheel (1..3 arms) and the pan itself
  ["empty", "wood", "bronze", "lead"].forEach((n, k) => def(`amt_slot_${k}`, `Pan Slot (${n})`, {top: `amt_slot_${k}`, bottom: "oak_planks", side: "age_lectern_side"}, {...fixed, shape: "box", boxes: SLOT, opaque: false, color: "#8a6a4a", ageUse: "slot"}));
  [1, 2, 3].forEach(k => def(`amt_hook_${k}`, `Hook Wheel (${k})`, {top: `amt_hook_${k}`, bottom: "oak_planks", side: "age_lectern_side"}, {...fixed, shape: "box", boxes: SLOT, opaque: false, sound: "metal", color: "#deac48", ageUse: "hook"}));
  def("amt_pan", "Weight Pan", "amt_pan", {...fixed, sound: "metal", color: "#b07840"});
  // the Chime Run: tuning pegs (low, middle, high), the hoops and the music drum
  ["low", "middle", "high"].forEach((n, k) => def(`amt_peg_${k}`, `Tuning Peg (${n})`, {top: `amt_peg_${k}`, bottom: "oak_planks", side: "age_lectern_side"}, {...fixed, shape: "box", boxes: SLOT, opaque: false, sound: "metal", color: "#ecd678", ageUse: "peg"}));
  def("amt_hoop", "Singing Hoop", "amt_hoop", {...fixed, sound: "metal", cat: "build", color: "#96282a"});
  def("amt_hoop_lit", "Singing Hoop (ringing)", "amt_hoop_lit", {...lit(fixed, 12), sound: "metal", color: "#ffe090"});
  def("amt_hoop_bad", "Singing Hoop (wrong note)", "amt_hoop_bad", {...lit(fixed, 8), sound: "metal", color: "#c8322c"});
  def("amt_drum", "Music Drum", {top: "amt_drum_top", bottom: "amt_drum_side", side: "amt_drum_side"}, {...fixed, shape: "box", boxes: DIAL, opaque: false, color: "#96282a", ageUse: "drum"});
  // the Tumble Board: flippers pointing left and right
  def("amt_flip_l", "Flipper (left)", "amt_flip_l", {...fixed, sound: "metal", color: "#deac48", ageUse: "flip"});
  // the lever that starts an orb on the Chime Run and the Tumble Board, and the glass weight that hangs on the Weighbridge's beam
  def("amt_lever", "Machine Lever", "amt_gold", {...fixed, shape: "box", boxes: LEVER, opaque: false, sound: "metal", color: "#deac48", ageUse: "lever"});
  def("amt_orb_weight", "Glass Weight", "amt_orb_glass", {...lit(fixed, 6), alpha: "blend", opaque: false, sound: "glass", color: "#60e8cc"}); // its tile is see-through: a blend block, not an opaque one
  def("amt_flip_r", "Flipper (right)", "amt_flip_r", {...fixed, sound: "metal", color: "#deac48", ageUse: "flip"});
}

/**
 * Command. Registers the book item of Amateria: a linking book in the pack opens its linking panel.
 *
 * @param {Function} item - the registry's `item(key, name, kind, options)`
 */
export function defineAmateriaItems(item) {
  item("book_amateria", `Linking Book: ${AMATERIA_AGE.name}`, "book", {stack: 1, age: AMATERIA_AGE.id, icon: {kind: "age_book", c1: AMATERIA_AGE.cover, c2: AMATERIA_AGE.trim}});
}

/** A box that fills the whole cell: what stops a player at a sealed door whatever its leaf looks like. */
const FULL_CELL = [[0, 0, 0, 16, 16, 16]];
/** Blocks that were cubes and are thin things now: the light passes them and the mesher draws their neighbours' faces. */
const THIN = {opaque: false, lightBlock: 0};

/**
 * Command. The second pass over Amateria's blocks, called once at the END of blocks.js (so every new id is appended and no older id moves):
 * the machine blocks that were textured cubes get real box models (shapes.js), the rails get their sloped variants (ramp.js), and the new
 * blocks come in (a pulled lever, a dark lamp, the gong, the chime stand). It reuses tiles that exist: no new tile layer.
 *
 * @param {Function} def - the registry's `def(key, name, tiles, options)`
 * @param {object[]} blocks - the registry (read for tile layers, edited for the reshaped blocks)
 * @param {Record<string, number>} ID - key to id
 */
export function upgradeAmateriaBlocks(def, blocks, ID) {
  const layers = new Map();
  for (const d of blocks) d.tileNames.forEach((n, i) => { if (n && !layers.has(n)) layers.set(n, d.faceTiles[i]); });
  const layerOf = tile => { const l = layers.get(tile); if (l === undefined) throw new Error(`amateria: no tile layer for ${tile}`); return l; };
  const fixed = {hardness: -1, drop: null, noItem: true, sound: "wood", cat: "function"};
  const lacquer = faces(layerOf, "amt_lacquer"), gold = faces(layerOf, "amt_gold"), board = faces(layerOf, "amt_board");
  const models = amateriaModels(layerOf);

  // new blocks: a pulled lever, a dark lamp, the gong and the chime stand
  models.amt_gong = [
    [0, 0, 6, 2, 16, 10, lacquer], [14, 0, 6, 16, 16, 10, lacquer], [0, 14, 6, 16, 16, 10, lacquer],
    [4, 10, 8, 5, 14, 9, board], [11, 10, 8, 12, 14, 9, board],
    [3, 3, 7, 13, 12, 9, gold], [2, 5, 7, 14, 10, 9, gold], [6, 6, 6, 10, 9, 7, lacquer],
  ];
  models.amt_chimes = [
    [5, 0, 5, 11, 2, 11, lacquer], [7, 2, 7, 9, 13, 9, lacquer], [3, 13, 3, 13, 14, 13, gold],
    [3, 3, 3, 4, 13, 4, gold], [12, 5, 3, 13, 13, 4, gold], [3, 7, 12, 4, 13, 13, gold], [12, 4, 12, 13, 13, 13, gold], [7, 6, 3, 9, 13, 4, gold],
  ];
  def("amt_lever_down", "Machine Lever", "amt_gold", {...fixed, ...THIN, shape: "box", boxes: models.amt_lever_down, sound: "metal", color: "#deac48", ageUse: "lever"});
  def("amt_ride_lamp_off", "Blue Lamp (dark)", "amt_glyph_off", {...fixed, ...THIN, shape: "box", boxes: models.amt_ride_lamp_off, collide: [[4, 0, 4, 12, 15, 12]], sound: "glass", color: "#2a3a5a", ageUse: "ride"});
  def("amt_gong", "Bronze Gong", "amt_gold", {...fixed, ...THIN, shape: "box", boxes: models.amt_gong, collide: [[0, 0, 6, 16, 16, 10]], sound: "metal", color: "#deac48", ageUse: "gong"});
  def("amt_chimes", "Wind Chimes", "amt_gold", {...fixed, ...THIN, shape: "box", boxes: models.amt_chimes, collide: [[5, 0, 5, 11, 14, 11]], sound: "metal", color: "#ecd678", ageUse: "chimes"});

  // the sloped rails: one block for each axis and pair of end heights
  for (const {axis, a, b} of rampVariants()) {
    def(rampKey(axis, a, b), "Orb Rail", {top: "amt_rail_top", bottom: "amt_rail_side", side: "amt_rail_side"},
      {...fixed, ...THIN, cat: "build", shape: "box", boxes: rampBoxes(axis, a, b), ramp: {axis, a, b}, amtRail: true, color: "#4a342a"});
  }
  for (const key of ["amt_rail_x", "amt_rail_z"]) blocks[ID[key]].amtRail = true;

  // the old cubes that are not cubes: same ids, a real model, and something to do when touched
  const reshape = (key, o) => Object.assign(blocks[ID[key]], {shape: "box", boxes: models[key], ...o});
  reshape("amt_seal", {opaque: false, collide: FULL_CELL, ageUse: "seal"});
  reshape("amt_cradle", {opaque: false, ageUse: "cradle"});
  reshape("amt_ride_lamp", {...THIN, collide: [[4, 0, 4, 12, 15, 12]]});
  for (const key of ["amt_hoop", "amt_hoop_lit", "amt_hoop_bad"]) reshape(key, {...THIN, ageUse: "hoop"});
  for (const key of ["amt_flip_l", "amt_flip_r"]) reshape(key, {...THIN, collide: []}); // a flipper is a paddle on the board's face: nothing to walk into
  for (const key of ["amt_pan", "amt_orb_weight"]) reshape(key, {...THIN, ageUse: "weight"});
  for (const k of ["l", "s", "r"]) reshape(`amt_dial_${k}`, {});
  reshape("amt_lever", {});
  for (let k = 0; k < 3; k++) reshape(`amt_peg_${k}`, {});
  for (let k = 0; k < 4; k++) reshape(`amt_slot_${k}`, {});
  for (let k = 1; k <= 3; k++) reshape(`amt_hook_${k}`, {});
  reshape("amt_drum", {});
  for (const key of ["amt_glyph_off", "amt_glyph_l", "amt_glyph_s", "amt_glyph_r"]) blocks[ID[key]].ageUse = "glyph";
}
