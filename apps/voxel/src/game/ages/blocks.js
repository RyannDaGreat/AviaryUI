/**
 * Blocks and items of the Ages. `registerAgeBlocks(def)` is called once from blocks.js (ids are appended, older ids never move);
 * `defineAgeItems(item)` from items.js. A block flag `ageUse` names what the right button does (handled by ages/manager.js).
 *
 * Block keys are the contract with the generators: look them up in `ID`.
 */
import {AGES, HOME} from "./catalog.js";

const BOX_LECTERN = [[2, 0, 2, 14, 10, 14]];
const FULL = [[0, 0, 0, 16, 16, 16]];
/**
 * Up speed (blocks per second) a steam vent gives anyone who lands on it (block flag `steamLift`, read by player.js). A fixed speed, not a
 * bounce: landing back on the vent from the top lifts you the same height again instead of higher each time, and the landing after a vent
 * lift does not hurt. 33 with gravity 30 rises 18 blocks: from the Kettle boiler's pad (top y 35.4) to y 53.5, two blocks over the rim of
 * the boiler roof (y 51), so you can steer onto the roof in the air.
 */
const VENT_LIFT = 33;

/**
 * Command. Registers every Age block.
 *
 * @param {Function} def - the registry's `def(key, name, tiles, options)`
 */
export function registerAgeBlocks(def) {
  const fixed = {hardness: -1, drop: null, noItem: true, sound: "wood", cat: "function"};
  // linking books on lecterns: one block per destination, so the destination lives in the world and saves for free
  for (const a of [...AGES, HOME]) def(`link_book_${a.id}`, `Linking Book: ${a.name}`, {top: `age_book_${a.id}`, bottom: "oak_planks", side: "age_lectern_side"}, {...fixed, shape: "box", boxes: BOX_LECTERN, opaque: false, color: a.cover, ageUse: "book", ageTo: a.id});
  def("journal_stand", "Journal Stand", {top: "age_paper", bottom: "oak_planks", side: "age_lectern_side"}, {...fixed, shape: "box", boxes: BOX_LECTERN, opaque: false, color: "#d8c8a0", ageUse: "note"});

  // metal and steam (Kettle Isles)
  const metal = {sound: "metal", cat: "build", hardness: 3};
  def("brass_plate", "Brass Plate", "age_brass", {...metal, color: "#be9248"});
  def("copper_hull", "Copper Hull", "age_hull", {...metal, color: "#408e82"});
  def("brass_pipe", "Brass Pipe", "age_pipe", {...metal, color: "#be9248"});
  def("brass_pipe_hot", "Hot Pipe", "age_pipe_hot", {...metal, color: "#ff9646", light: 6});
  def("iron_plate", "Iron Plate", "age_iron", {...metal, color: "#4e5460"});
  def("iron_grating", "Iron Grating", "age_grate", {...metal, opaque: false, alpha: "cutout", color: "#464a54"});
  def("turntable_floor", "Turntable Floor", "age_turntable", {...metal, color: "#707c8c", hardness: -1, noItem: true});
  for (const k of [0, 1, 2, 3]) def(`steam_dial_${k}`, `Selector Dial ${k + 1}`, {top: "age_brass", bottom: "age_brass", side: "age_brass", "+x": `age_dial_${k}`, "-x": `age_dial_${k}`, "+z": `age_dial_${k}`, "-z": `age_dial_${k}`},
    {...fixed, sound: "metal", color: "#be9248", ageUse: "dial", ageIndex: k});
  def("release_wheel", "Release Wheel", {top: "age_brass", bottom: "age_brass", side: "age_wheel"}, {...fixed, sound: "metal", color: "#d64c3c", ageUse: "release"});
  def("lever_off", "Lever", {top: "age_lever_off", bottom: "age_iron", side: "age_lever_off"}, {...fixed, sound: "metal", color: "#c83c32", ageUse: "lever"});
  def("lever_on", "Lever", {top: "age_lever_on", bottom: "age_iron", side: "age_lever_on"}, {...fixed, sound: "metal", color: "#46be5a", ageUse: "lever"});
  def("steam_lamp_off", "Steam Lamp", "age_lamp_off", {...metal, hardness: -1, noItem: true, color: "#7c5430"});
  def("steam_lamp_on", "Steam Lamp", "age_lamp_on", {...metal, hardness: -1, noItem: true, color: "#ffd66e", light: 12});
  def("steam_vent", "Steam Vent", {top: "age_vent", side: "age_iron", bottom: "age_iron"}, {...metal, shape: "box", boxes: [[0, 0, 0, 16, 6, 16]], opaque: false, steamLift: VENT_LIFT, color: "#4e5460", cat: "function", hardness: -1, noItem: true});
  def("rail_x", "Rail", {top: "age_rail_x", side: "age_iron", bottom: "age_iron"}, {...metal, shape: "plate", boxes: [[0, 12, 0, 16, 16, 16]], opaque: false, alpha: "cutout", color: "#96707a", hardness: -1, noItem: true});
  def("rail_z", "Rail", {top: "age_rail_z", side: "age_iron", bottom: "age_iron"}, {...metal, shape: "plate", boxes: [[0, 12, 0, 16, 16, 16]], opaque: false, alpha: "cutout", color: "#96707a", hardness: -1, noItem: true});
  def("iron_gate", "Iron Gate", "cage_bars", {shape: "cube", opaque: false, alpha: "cutout", hardness: -1, noItem: true, sound: "metal", color: "#8f959f", cat: "build"});

  // sap (Greatbough)
  def("sap_dim", "Sap Channel", "age_sap_dim", {hardness: -1, noItem: true, sound: "wood", color: "#684c34"});
  def("sap_lit", "Lit Sap Channel", "age_sap_lit", {hardness: -1, noItem: true, sound: "wood", color: "#ffc246", light: 10});
  def("sap_wheel_a", "Sap Wheel", "age_sap_wheel_a", {...fixed, sound: "wood", color: "#96683a", ageUse: "sapwheel", ageIndex: 0});
  def("sap_wheel_b", "Sap Wheel", "age_sap_wheel_b", {...fixed, sound: "wood", color: "#96683a", ageUse: "sapwheel", ageIndex: 1});

  // marble and the sundial (Noonwatch)
  def("marble", "Marble", "age_marble", {hardness: 1.8, sound: "stone", color: "#e2ded4", cat: "build"});
  def("marble_dial", "Dial Marble", "age_marble_dial", {hardness: -1, noItem: true, sound: "stone", color: "#e2ded4"});
  def("marble_shadow", "Shadow Tile", "age_marble_shadow", {hardness: -1, noItem: true, sound: "stone", color: "#4a5470"});
  def("marble_notch", "Notch", "age_notch_off", {hardness: -1, noItem: true, sound: "stone", color: "#78695e"});
  def("marble_notch_lit", "Lit Notch", "age_notch_on", {hardness: -1, noItem: true, sound: "stone", color: "#ffd870", light: 9});
  def("gold_plate", "Gold Plate", "age_gold", {...metal, color: "#d8aa42"});
  def("dial_door", "Dial Door", "age_door", {hardness: -1, noItem: true, sound: "stone", color: "#e2ded4"});
  def("age_crank", "Crank", {top: "age_crank", bottom: "age_brass", side: "age_brass"}, {...fixed, sound: "metal", shape: "box", boxes: [[3, 0, 3, 13, 14, 13]], opaque: false, color: "#be9248", ageUse: "crank"});
}

/** Thin glowing beam cells of Mirrormere (16ths of a block): a bar along x and one along z, both through the cell's middle. */
const BEAM_X = [[0, 6, 6, 16, 10, 10]], BEAM_Z = [[6, 6, 0, 10, 10, 16]];

/**
 * Command. Registers the blocks of the seven Ages built after the first three (Gloam Orchard, Tallow Moor, Kilnglass, Hushbell,
 * Ropeway, Mirrormere, Saltcellar). Called once at the END of blocks.js, so these ids come after every older block and no saved id moves.
 *
 * @param {Function} def - the registry's `def(key, name, tiles, options)`
 */
export function registerAgePlaceBlocks(def) {
  const fixed = {hardness: -1, drop: null, noItem: true, sound: "wood", cat: "function"};
  const lit = (o, light) => ({...o, light});
  // Gloam Orchard: lantern stands, the three sleeper buds in their three states, the dark caps of the sleeping orchard
  def("gloam_lamp_off", "Orchard Lantern", "age_gloam_lamp_off", {...fixed, sound: "glass", color: "#3a3350", ageUse: "gloamlamp"});
  def("gloam_lamp_on", "Orchard Lantern", "age_gloam_lamp_on", lit({...fixed, sound: "glass", color: "#9ff0e0", ageUse: "gloamlamp"}, 13));
  def("gloam_bud", "Sleeper Bud", "age_gloam_bud", lit({...fixed, color: "#5a4a8a"}, 3));
  def("gloam_bud_swell", "Swelling Bud", "age_gloam_bud_swell", lit({...fixed, color: "#7ff0d0"}, 10));
  def("gloam_bud_scorch", "Scorched Bud", "age_gloam_bud_scorch", {...fixed, color: "#6a4434"});
  def("gloam_cap_dark", "Sleeping Cap", "age_gloam_cap_dark", {...fixed, color: "#3a2f5a"});
  // Tallow Moor: the lamp in each cairn's niche, and heather
  def("tallow_lamp_off", "Cairn Lamp", "age_tallow_off", {...fixed, sound: "stone", color: "#6e6a64", ageUse: "cairn"});
  def("tallow_lamp_on", "Cairn Lamp", "age_tallow_on", lit({...fixed, sound: "stone", color: "#e0a050", ageUse: "cairn"}, 13));
  def("heather", "Heather", {top: "age_heather_top", bottom: "peat", side: "age_heather_side"}, {hardness: 0.6, tool: "spade", sound: "grass", color: "#6e5a6a", drop: "dirt", noItem: true});
  // Kilnglass: the kiln's fire grates, and the hot spot the roof lens throws on the sand
  def("kiln_grate_cold", "Kiln Grate", "age_kiln_cold", {...fixed, sound: "metal", color: "#3a2e2a", ageUse: "stoke"});
  def("kiln_grate_hot", "Kiln Grate", "age_kiln_hot", lit({...fixed, sound: "metal", color: "#ff8a3a", ageUse: "stoke"}, 13));
  def("kiln_spot", "Burning Sand", "age_kiln_spot", lit({...fixed, sound: "sand", color: "#fff0b0"}, 12));
  // Hushbell: shutters with one to four open slats (the note of a tower), the bells, the listening horn
  for (const k of [0, 1, 2, 3]) def(`hush_shutter_${k}`, `Bell Shutter (${k + 1} open)`, `age_shutter_${k}`, {...fixed, color: "#46587e", ageUse: "shutter", ageIndex: k});
  def("hush_bell", "Bell", "age_bell", {...fixed, sound: "metal", color: "#c8cedc"});
  def("hush_bell_lit", "Ringing Bell", "age_bell_lit", lit({...fixed, sound: "metal", color: "#e8f2ff"}, 11));
  def("hush_horn", "Listening Horn", {top: "age_horn", bottom: "slate_tile", side: "age_horn"}, {...fixed, sound: "metal", color: "#b8c4d8", ageUse: "horn"});
  // Mirrormere: turning mirrors ("/" and "\" seen from above), the beam, its source and the lock it opens
  def("mere_mirror_a", "Mirror", {top: "age_mirror_a", bottom: "age_mirror_frame", side: "age_mirror_frame"}, {...fixed, sound: "glass", color: "#d8d0e8", ageUse: "mirror"});
  def("mere_mirror_b", "Mirror", {top: "age_mirror_b", bottom: "age_mirror_frame", side: "age_mirror_frame"}, {...fixed, sound: "glass", color: "#d8d0e8", ageUse: "mirror"});
  const beam = {...fixed, sound: "glass", shape: "box", solid: false, opaque: false, color: "#ffd0e8", light: 10};
  def("mere_beam_x", "Light Beam", "age_beam", {...beam, boxes: BEAM_X});
  def("mere_beam_z", "Light Beam", "age_beam", {...beam, boxes: BEAM_Z});
  def("mere_sun", "Dawn Stone", "age_mere_sun", lit({...fixed, sound: "glass", color: "#ffd890"}, 15));
  def("mere_lock_off", "Sluice Lock", "age_mere_lock_off", {...fixed, sound: "stone", color: "#5a4a70"});
  def("mere_lock_on", "Sluice Lock", "age_mere_lock_on", lit({...fixed, sound: "stone", color: "#ffc8e0"}, 12));
  // Saltcellar: brine valves and the channels the brine lights
  def("salt_valve_shut", "Brine Valve", {top: "age_valve_shut", bottom: "salt_brick", side: "age_valve_shut"}, {...fixed, sound: "metal", color: "#9a5a6a", ageUse: "valve"});
  def("salt_valve_open", "Brine Valve", {top: "age_valve_open", bottom: "salt_brick", side: "age_valve_open"}, {...fixed, sound: "metal", color: "#ffc8d8", ageUse: "valve"});
  def("brine_dim", "Brine Channel", "age_brine_dim", {...fixed, sound: "stone", color: "#8a8080"});
  def("brine_lit", "Lit Brine Channel", "age_brine_lit", lit({...fixed, sound: "stone", color: "#ffd8e6"}, 9));
}

/**
 * Command. Registers the book items: one per Age and one for home. A book in the pack opens its linking panel.
 *
 * @param {Function} item - the registry's `item(key, name, kind, options)`
 */
export function defineAgeItems(item) {
  for (const a of [...AGES, HOME]) item(`book_${a.id}`, `Linking Book: ${a.name}`, "book", {stack: 1, age: a.id, icon: {kind: "age_book", c1: a.cover, c2: a.trim}});
}

export { FULL };
