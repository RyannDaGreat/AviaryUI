/**
 * Blocks of Undermere at full scale. They reuse existing tiles (the Ages' brass, lamp, paper and lectern tiles, the teal crystal): the city
 * is the Wickfolk's, and the Ages' books came from them, so the same craft shows. PALETTE DISCIPLINE: placed only in Undermere (and the one
 * book in the Library of Ages that leads there).
 *
 * Function flags (read by vast/undermere/runtime.js): `umUse` names what the right button does.
 */

/** Lectern box (the Ages' lectern size) and a low reading stand. */
const LECTERN = [[2, 0, 2, 14, 10, 14]];
/** Light of a woken street lamp, of a woken ceiling crystal, of the few that still glow, and of a lit well. */
const LAMP_LIGHT = 13, CRYSTAL_LIGHT = 12, DIM_LIGHT = 4, WELL_LIGHT = 14;

/**
 * Command. Registers Undermere's blocks (ids appended in this order).
 *
 * @param {Function} def - the registry's def(key, name, tiles, options)
 */
export function registerUndermereBlocks(def) {
  const fixed = {hardness: -1, drop: null, noItem: true, cat: "function"};
  const metal = {sound: "metal", color: "#be9248"};
  def("um_lamp_dark", "Wickfolk Lamp", "age_lamp_off", {...fixed, ...metal, color: "#7c5430", umUse: "lamp"});
  def("um_lamp_lit", "Wickfolk Lamp", "age_lamp_on", {...fixed, ...metal, color: "#ffd66e", light: LAMP_LIGHT, umUse: "lamp"});
  def("um_well_dark", "Wick Well", {top: "age_lamp_off", bottom: "age_brass", side: "age_brass"}, {...fixed, ...metal, umUse: "well"});
  def("um_well_lit", "Wick Well", {top: "age_lamp_on", bottom: "age_brass", side: "age_brass"}, {...fixed, ...metal, light: WELL_LIGHT, umUse: "well"});
  const gem = {opaque: false, alpha: "blend", lightBlock: 0, sound: "glass"}; // the teal crystal tile is a blend tile (textures.js BLEND)
  def("um_crystal_dark", "Ceiling Lamp", "crystal_teal", {...fixed, ...gem, color: "#2c4a52"});
  def("um_crystal_dim", "Ceiling Lamp", "crystal_teal", {...fixed, ...gem, color: "#5aa8b8", light: DIM_LIGHT});
  def("um_crystal_lit", "Ceiling Lamp", "crystal_teal", {...fixed, ...gem, color: "#bff4ff", light: CRYSTAL_LIGHT});
  def("um_winch", "Winch", {top: "age_brass", bottom: "age_iron", side: "age_wheel"}, {...fixed, ...metal, umUse: "winch"});
  def("um_weight", "Counterweight", "age_iron", {hardness: 1.2, sound: "metal", color: "#4e5460", cat: "function"});
  def("um_weight_plate", "Weight Plate", "age_grate", {...fixed, sound: "metal", opaque: false, alpha: "cutout", color: "#464a54", umUse: "plate"}); // the grate tile has holes (ages/blocks.js iron_grating)
  def("um_rest_empty", "Reading Stand", {top: "age_paper", bottom: "oak_planks", side: "age_lectern_side"}, {...fixed, sound: "wood", shape: "box", boxes: LECTERN, opaque: false, color: "#d8c8a0", umUse: "rest"});
  def("um_rest_full", "Reading Stand", {top: "age_book_home", bottom: "oak_planks", side: "age_lectern_side"}, {...fixed, sound: "wood", shape: "box", boxes: LECTERN, opaque: false, color: "#7a5a3a", umUse: "rest"});
  def("um_stacks_door", "Stacks Door", "keep_trim", {...fixed, sound: "stone", color: "#5a5048", umUse: "door"});
  def("um_page", "Half-written Page", {top: "age_paper", bottom: "oak_planks", side: "age_lectern_side"}, {...fixed, sound: "wood", shape: "box", boxes: LECTERN, opaque: false, color: "#e8dcc0", umUse: "page"});
  def("um_notice", "Notice", {top: "age_paper", bottom: "oak_planks", side: "age_lectern_side"}, {...fixed, sound: "wood", shape: "box", boxes: LECTERN, opaque: false, color: "#e8dcc0", umUse: "notice"});
  def("um_book", "Book: Undermere", {top: "age_book_gloam", bottom: "oak_planks", side: "age_lectern_side"}, {...fixed, sound: "wood", shape: "box", boxes: LECTERN, opaque: false, color: "#3a5a6a", umUse: "book_city"});
  def("um_book_home", "Book: the Library", {top: "age_book_home", bottom: "oak_planks", side: "age_lectern_side"}, {...fixed, sound: "wood", shape: "box", boxes: LECTERN, opaque: false, color: "#7a5a3a", umUse: "book_library"});
}

/** A letter: a sheet on a table (flat) or a page on a low reading stand. */
const SHEET = [[2, 0, 2, 14, 1, 14]];
/** Supper left on a table: a bowl and bread (low); the vote tokens: a little heap of clay pieces. */
const SUPPER = [[3, 0, 3, 13, 3, 13]], TOKENS = [[2, 0, 2, 7, 3, 7], [8, 0, 6, 13, 4, 12], [4, 0, 9, 9, 2, 14]];
/** A lever: its base plate and the handle, down (off) and thrown (on). */
const LEVER_OFF = [[4, 0, 4, 12, 2, 12], [7, 2, 7, 9, 11, 9]], LEVER_ON = [[4, 0, 4, 12, 2, 12], [7, 2, 7, 9, 6, 9], [7, 6, 7, 9, 8, 14]];
/** Daylight down Pell's shaft: bright motes of dust (one-texel boxes) in a cell that gives full light and blocks nothing. */
const MOTES = [[3, 4, 5, 4, 5, 6], [11, 9, 2, 12, 10, 3], [6, 13, 10, 7, 14, 11], [13, 2, 12, 14, 3, 13]];
/** Light of the Heart's core when it wakes, and of daylight. */
const HEART_LIGHT = 15, DAY_LIGHT = 15;
/** The script's digits (script.js BASE) and words. */
const DIGITS = 8, WORD_NAMES = {sky: "Sky", shut: "Closed Sky", flame: "Flame", up: "Up"};

/**
 * Command. Registers the blocks of Undermere 2 (agents/plans/undermere2.md): numerals and word glyphs of the Wickfolk script, the Heart's dials,
 * letters, supper, vote tokens, the water gate's wheel, the Heart's core and lever, the Skyglass hatch and daylight. Called after every other
 * block (the end of blocks.js), so no older id moves: saves store raw ids.
 *
 * @param {Function} def - the registry's def(key, name, tiles, options)
 */
export function registerUndermere2Blocks(def) {
  const fixed = {hardness: -1, drop: null, noItem: true, cat: "function"};
  const plaque = {...fixed, sound: "stone", color: "#3a3e48"};
  for (let d = 0; d < DIGITS; d++) def(`um_num_${d}`, "Wickfolk Numeral", {top: "slate_tile", bottom: "slate_tile", side: `um_num_${d}`}, {...plaque, umDigit: d});
  for (const [w, name] of Object.entries(WORD_NAMES)) def(`um_word_${w}`, `Wickfolk Glyph: ${name}`, {top: "slate_tile", bottom: "slate_tile", side: `um_word_${w}`}, {...plaque, umWord: w});
  for (let d = 0; d < DIGITS; d++) def(`um_dial_${d}`, "Heart Dial", {top: "age_brass", bottom: "age_brass", side: `um_dial_${d}`}, {...fixed, sound: "metal", color: "#ce9e52", umUse: "dial", umDigit: d});
  const paper = {top: "age_paper", bottom: "oak_planks", side: "age_lectern_side"};
  def("um_letter", "Letter", paper, {...fixed, sound: "wood", shape: "box", boxes: SHEET, opaque: false, lightBlock: 0, color: "#e8dcc0", umUse: "letter"});
  def("um_letter_stand", "Letter", paper, {...fixed, sound: "wood", shape: "box", boxes: LECTERN, opaque: false, lightBlock: 0, color: "#e8dcc0", umUse: "letter"});
  def("um_supper", "Supper, Left Out", {top: "um_supper_top", bottom: "oak_planks", side: "oak_planks"}, {...fixed, sound: "wood", shape: "box", boxes: SUPPER, opaque: false, lightBlock: 0, color: "#8c5a34"});
  def("um_token", "Vote Tokens", "um_token", {...fixed, sound: "stone", shape: "box", boxes: TOKENS, opaque: false, lightBlock: 0, color: "#ded0b0"});
  def("um_gate_wheel", "Gate Wheel", {top: "age_brass", bottom: "age_iron", side: "age_wheel"}, {...fixed, sound: "metal", color: "#be9248", umUse: "gate"});
  def("um_heart_cold", "Heart Core", "um_heart_cold", {...fixed, sound: "metal", color: "#4a4e58"});
  def("um_heart_lit", "Heart Core", "um_heart_lit", {...fixed, sound: "metal", color: "#ffaa46", light: HEART_LIGHT});
  def("um_lever_off", "Lever", "age_iron", {...fixed, sound: "metal", shape: "box", boxes: LEVER_OFF, opaque: false, lightBlock: 0, color: "#4e5460", umUse: "lever"});
  def("um_lever_on", "Lever", "age_iron", {...fixed, sound: "metal", shape: "box", boxes: LEVER_ON, opaque: false, lightBlock: 0, color: "#4e5460", umUse: "lever"});
  def("um_hatch", "Skyglass Hatch", {top: "age_iron", bottom: "age_iron", side: "age_iron"}, {...fixed, sound: "metal", color: "#4e5460"});
  def("um_daylight", "Daylight", "lumen", {...fixed, shape: "box", boxes: MOTES, solid: false, opaque: false, lightBlock: 0, replaceable: false, color: "#fff4c8", light: DAY_LIGHT});
}
