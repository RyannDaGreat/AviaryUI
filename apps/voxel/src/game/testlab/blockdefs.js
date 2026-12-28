/**
 * Blocks of the test facility. blocks.js calls `registerTestlabBlocks(def)` once, appended at the end so no older block id moves.
 * Every block is `late` (the item loop in nature/items.js gives it an item) and has a one-line `desc`.
 * The devices (buttons, gates, pads, fields, bridge plates) are ordinary blocks: the runtime (runtime.js) swaps them and reads them from the plan.
 */

import {MIRROR_SUFFIX, NUMBER_COUNT} from "./tiles.js";

/**
 * Pure function. Face tiles of a block that shows text: the +x and -z faces take the mirrored copy of the tile so the text reads
 * the right way round from every side (the mesher runs texture u along +z on x faces and along +x on z faces).
 *
 * @param {string} tile - tile name of the text
 * @returns {object} face tile spec for blocks.js faceTileNames
 *
 * @example digitFaces("lab_num_2") // {all: "lab_num_2", "+x": "lab_num_2_m", "-z": "lab_num_2_m"}
 */
export function digitFaces(tile) {
  return {all: tile, "+x": tile + MIRROR_SUFFIX, "-z": tile + MIRROR_SUFFIX};
}

/** Hardness of the facility shell: tougher than rock, but not unbreakable (nothing here is locked by a rule, only by effort). */
const SHELL_HARDNESS = 12;
/** Block keys of the numbered chamber signs: lab_num_1 .. lab_num_NUMBER_COUNT (tiles.js). */
export {NUMBER_COUNT};

/**
 * Command. Registers the facility blocks (appends to the registry).
 *
 * @param {Function} def - blocks.js `def(key, name, tiles, options)`
 */
export function registerTestlabBlocks(def) {
  const shell = {hardness: SHELL_HARDNESS, tool: "pick", sound: "metal", cat: "build", late: true};
  def("lab_panel_white", "Gate Panel", "lab_panel_white", {...shell, color: "#d6dae0", desc: "White panel. A Portal Gun can open a portal here."});
  def("lab_panel_dark", "Dark Panel", "lab_panel_dark", {...shell, color: "#5c6270", desc: "Dark panel. Gates will not open on it."});
  def("lab_floor", "Lab Floor", "lab_floor", {...shell, color: "#626874", desc: "Grey floor plate."});
  def("lab_floor_white", "White Floor", "lab_floor_white", {...shell, color: "#c4cad2", desc: "White floor plate. A Portal Gun can open a portal here."});
  def("lab_ceiling", "Lab Ceiling", "lab_ceiling", {...shell, color: "#969ca8", desc: "Ceiling plate."});
  def("lab_light", "Lab Light", "lab_light", {...shell, light: 14, color: "#fff6d6", desc: "A flat ceiling light."});
  def("lab_hazard", "Hazard Stripe", "lab_hazard", {...shell, color: "#eec830", desc: "Yellow and black warning stripes."});
  def("lab_glass", "Observation Glass", "lab_glass", {...shell, hardness: 1, sound: "glass", opaque: false, alpha: "blend", lightBlock: 0, shiny: true, drop: null, color: "#b0cee2", desc: "Thick glass to watch the chambers."});
  def("lab_frost", "Frosted Glass", "lab_frost", {...shell, hardness: 1, sound: "glass", opaque: false, alpha: "blend", lightBlock: 0, drop: null, color: "#ced8e8", desc: "Frosted glass for office doors."});
  def("lab_grate", "Floor Grate", "lab_grate", {...shell, opaque: false, alpha: "cutout", lightBlock: 0, color: "#4c525e", desc: "A steel grate. Light and sight pass through."});
  def("lab_button", "Floor Button", {top: "lab_button_top", bottom: "lab_panel_dark", side: "lab_panel_dark"}, {...shell, shape: "box", opaque: false, boxes: [[1, 0, 1, 15, 3, 15]], light: 2, lightColor: "#e87c2c", color: "#e87c2c", desc: "Press it with your weight or a cube."});
  def("lab_button_down", "Pressed Button", {top: "lab_button_down_top", bottom: "lab_panel_dark", side: "lab_panel_dark"}, {...shell, shape: "box", opaque: false, boxes: [[1, 0, 1, 15, 1, 15]], light: 8, lightColor: "#42be6e", drop: "lab_button", noItem: true, color: "#42be6e", desc: "A button with weight on it. Its light is on."});
  def("lab_pad", "Launch Pad", {top: "lab_pad_top", bottom: "lab_panel_dark", side: "lab_panel_dark"}, {...shell, shape: "box", opaque: false, boxes: [[0, 0, 0, 16, 3, 16]], color: "#56cee8", desc: "Steps on it fling you along an arc."});
  def("lab_gate", "Chamber Gate", "lab_gate", {...shell, opaque: false, alpha: "cutout", lightBlock: 0, color: "#2c323e", desc: "Bars of light. Opens when its chamber is solved."});
  def("lab_field", "Reset Field", "lab_field", {...shell, solid: false, opaque: false, alpha: "blend", lightBlock: 0, light: 5, drop: null, color: "#56cee8", desc: "Wipes every gate and cube that crosses it."});
  def("lab_bridge", "Light Bridge", "lab_bridge", {...shell, sound: "crystal", shape: "box", opaque: false, alpha: "blend", boxes: [[0, 0, 0, 16, 2, 16]], lightBlock: 0, light: 6, drop: null, noItem: true, gatePass: true, color: "#56cee8", desc: "A walkable sheet of hard light."});
  def("lab_node", "Bridge Emitter", {top: "lab_node_top", bottom: "lab_node_top", side: "lab_node_side"}, {...shell, color: "#34727f", desc: "Shoots a light bridge along the floor."});
  def("lab_hatch", "Cube Hatch", {top: "lab_hatch", bottom: "lab_hatch", side: "lab_panel_dark"}, {...shell, color: "#969ca8", desc: "A hatch that hands out one cube."});
  def("lab_case", "Device Case", {top: "lab_case_top", bottom: "lab_case_side", side: "lab_case_side"}, {...shell, shape: "box", opaque: false, boxes: [[2, 0, 2, 14, 11, 14]], color: "#bcd6e8", desc: "A glass case. It holds a Portal Gun."});
  def("lab_memo", "Staff Memo", {top: "lab_memo", bottom: "lab_memo", side: "lab_memo"}, {...shell, hardness: 0.3, tool: "any", sound: "wood", shape: "box", opaque: false, boxes: [[3, 0, 3, 13, 1, 13]], color: "#e8e2ce", desc: "A paper note. Look at it to read."});
  def("lab_lift", "Lift Plate", {top: "lab_lift", bottom: "lab_lift_side", side: "lab_lift_side"}, {...shell, color: "#3a404c", noItem: true, desc: "The plate of a lift."});
  def("lab_cube", "Test Cube", {top: "lab_cube_top", bottom: "lab_cube_top", side: "lab_cube_side"}, {...shell, hardness: 2, color: "#4a505e", noItem: true, desc: "A heavy cube. Carry it onto a button."});
  for (let n = 1; n <= FIRST_SIGNS; n++) numberSign(def, n);
}

/** The signs of the 2.1 chambers (registered with the other lab blocks); the Old Annex's signs come last (registerOldAnnexSigns). */
const FIRST_SIGNS = 9;

/** Command. One numbered chamber sign. */
const numberSign = (def, n) => def(`lab_num_${n}`, `Chamber Sign ${n}`, digitFaces(`lab_num_${n}`), {hardness: SHELL_HARDNESS, tool: "pick", sound: "metal", cat: "build", late: true, color: "#d6dae0", desc: `The sign of chamber ${n}.`});

/**
 * Command. Registers the signs of the Old Annex's chambers (10 .. NUMBER_COUNT). Called from vast/blocks.js, after every block of 2.2, so
 * no saved block id moves.
 *
 * @param {Function} def - blocks.js def
 */
export function registerOldAnnexSigns(def) { for (let n = FIRST_SIGNS + 1; n <= OLD_ANNEX_LAST; n++) numberSign(def, n); }

/** The last chamber of the Old Annex: its signs are registered with the 2.2 blocks; the co-op wing's (16 on) come last (registerCoopBlocks). */
const OLD_ANNEX_LAST = 15;

/**
 * Command. Registers the blocks of the facility's ways in from the overworld (entrances.js): the corn of the cornfield round the lone door, and
 * the weed mat that hides the drop shaft in the rainforest. Called from blocks.js after every older block, so no saved block id moves.
 *
 * @param {Function} def - blocks.js def
 */
export function registerEntranceBlocks(def) {
  const crop = {shape: "cross", solid: false, opaque: false, alpha: "cutout", hardness: 0, tool: "any", sound: "grass", cat: "plants", replaceable: true, late: true};
  def("corn_stalk", "Corn Stalk", "corn_stalk", {...crop, attached: "floor", color: "#5f9a3a", boxes: [[3, 0, 3, 13, 16, 13]], drop: "fiber", desc: "The lower half of a corn plant: thick stalk, long leaves."});
  def("corn_top", "Corn Top", "corn_top", {...crop, attached: "floor", restsOn: "corn_stalk", color: "#c8b050", boxes: [[3, 0, 3, 13, 16, 13]], drop: "fiber", desc: "The top of a corn plant: a tassel and a cob."});
  // a full cell you can see and step on, but nothing holds you up: it covers the drop shaft of the rainforest entrance
  def("lab_weeds", "Weed Mat", {top: "lab_weeds_top", bottom: "lab_weeds_side", side: "lab_weeds_side"}, {solid: false, opaque: false, alpha: "cutout", hardness: 0, tool: "any", sound: "grass", cat: "plants", replaceable: true, late: true, lightBlock: 0, color: "#4f8a34", drop: "fiber", desc: "A thick mat of weeds. There is no ground under it."});
}

/** How many players a co-op chamber is for: one sign each for 1, 2 and 3 players (tiles.js lab_players_N). */
export const MOST_PLAYERS = 3;

/**
 * Command. Registers the co-op wing's blocks (coop.js): the signs of chambers 16 to NUMBER_COUNT and the players signs. Called from blocks.js
 * after every older block, so no saved block id moves.
 *
 * @param {Function} def - blocks.js def
 */
export function registerCoopBlocks(def) {
  for (let n = OLD_ANNEX_LAST + 1; n <= NUMBER_COUNT; n++) numberSign(def, n);
  for (let p = 1; p <= MOST_PLAYERS; p++) def(`lab_players_${p}`, `Players Sign ${p}`, digitFaces(`lab_players_${p}`), {hardness: SHELL_HARDNESS, tool: "pick", sound: "metal", cat: "build", late: true, color: "#d6dae0", desc: p === 1 ? "A sign: this chamber is for one player." : `A sign: this chamber needs ${p} players.`});
}
