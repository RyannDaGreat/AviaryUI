/**
 * Blocks and items of the belt. `registerSpaceBlocks(def, blocks, ID)` is called once from blocks.js after every other registration (ids are
 * appended, older ids never move); `defineSpaceItems(item, blocks)` once at the very end of items.js (item ids appended, older saved ids never
 * move). Every block here is `late` and `noItem` for the two block-item loops of items.js (a block item made there would shift the ids of
 * later items in old saves); the items are made in `defineSpaceItems` instead, flagged by `spaceItem`.
 *
 * PALETTE DISCIPLINE: regolith only on the Moon, starfruit only on the Garden Cube, pearls on the Tide Cube's reefs, ember ore on the Ember
 * Cube, rime crystal on the Frost Cube; pillar blocks only in world pillars; ship blocks only on spaceships and landing stations.
 */
import {CUBE_WORLDS, ORIGINAL_WORLDS} from "./worlds.js";

/** The blocks world pillars are made of: unbreakable twins of these blocks (same tiles), so a pillar cannot be dug through. */
const PILLAR_SOURCES = [...new Set(CUBE_WORLDS.flatMap(w => [w.pillar.wall, w.pillar.trim, w.pillar.glow]))];
/** Pure function. Key of a pillar block made from a source block. @example pillarKey("basalt_brick") // "pillar_basalt_brick" */
export const pillarKey = key => `pillar_${key}`;

/** Light of the unique finds: enough to spot a moon glass patch or an ember vein from a few blocks away at night. */
const FIND_LIGHT = 9;

/**
 * Command. Registers every block of the belt.
 *
 * @param {Function} def - the registry's def(key, name, tiles, options)
 * @param {object[]} blocks - the registry so far (pillar twins copy their source's tiles)
 * @param {Record<string, number>} ID - key to id
 */
export function registerSpaceBlocks(def, blocks, ID) {
  const own = {late: true, noItem: true, spaceItem: true};
  def("regolith", "Regolith", "space_regolith", {...own, hardness: 0.7, tool: "spade", sound: "gravel", color: "#a8a8a2", cat: "nature", desc: "Grey moon dust packed hard. Footprints stay in it."});
  def("regolith_dark", "Dark Regolith", "space_regolith_dark", {...own, hardness: 0.9, tool: "spade", sound: "gravel", color: "#5c5c62", cat: "nature", desc: "The dark dust of the Moon's plain of basalt."});
  def("starfruit", "Starfruit", "space_starfruit", {...own, shape: "box", boxes: [[4, 4, 4, 12, 13, 12]], solid: false, opaque: false, alpha: "cutout", hardness: 0.2, tool: "any", sound: "leaves", color: "#ffe27a", light: FIND_LIGHT, cat: "plants", desc: "A glowing fruit of the Garden Cube's blossom trees."});
  def("pearl_block", "Pearl Block", "space_pearl", {...own, hardness: 1.2, tool: "pick", sound: "glass", color: "#f2ece0", light: 4, cat: "build", desc: "Pearl grown in layers on the reefs of the Tide Cube."});
  def("ember_ore", "Ember Ore", "space_ember_ore", {...own, hardness: 2.4, tool: "pick", tier: 1, sound: "stone", color: "#ff7a2a", light: FIND_LIGHT, cat: "stone", desc: "Glowing basalt from the Ember Cube's lava shores."});
  def("rime_crystal", "Rime Crystal", "space_rime", {...own, opaque: false, alpha: "blend", lightBlock: 2, hardness: 1, tool: "pick", sound: "glass", color: "#bfe8ff", light: FIND_LIGHT, cat: "light", shiny: true, desc: "Cold blue crystal from under the snow of the Frost Cube."});
  // world pillars: unbreakable twins of their source blocks
  for (const key of PILLAR_SOURCES) {
    const src = blocks[ID[key]];
    if (!src) throw new Error(`space: pillar source block ${key} does not exist`);
    const [px, nx, py, ny, pz, nz] = src.tileNames, tiles = {"+x": px, "-x": nx, "+y": py, "-y": ny, "+z": pz, "-z": nz}; // blocks.js FACE_NAMES order
    def(pillarKey(key), `World Pillar (${src.name})`, tiles, {late: true, noItem: true, hardness: -1, drop: null, sound: src.sound, color: src.color, light: src.light, opaque: src.opaque, alpha: src.alpha, lightBlock: src.lightBlock, shiny: src.shiny, cat: "build", desc: "Part of a world pillar. Nothing breaks it."});
  }
  // the spaceship
  def("ship_thruster", "Thruster", {top: "hull_dark", bottom: "hull_dark", side: "hull_dark", "+z": "space_thruster", "-z": "hull_dark"}, {...own, hardness: 3, sound: "metal", color: "#ff9a3a", light: 12, cat: "function", desc: "The back of a spaceship's engine. It glows while the ship flies."});
  def("pilot_seat", "Pilot Console", {top: "space_console_top", bottom: "hull_dark", side: "hull_panel"}, {...own, shape: "box", boxes: [[1, 0, 1, 15, 10, 15], [1, 10, 9, 15, 15, 15]], opaque: false, hardness: 2, sound: "metal", color: "#4ad0ff", light: 6, cat: "function", helm: true, desc: "Right click to fly the spaceship. Hold Space to climb."});
  def("ship_glass", "Canopy Glass", "space_canopy", {...own, opaque: false, alpha: "blend", lightBlock: 0, hardness: 0.6, tool: "any", sound: "glass", color: "#8fd8f0", cat: "build", shiny: true, desc: "Thick tinted glass for a spaceship's canopy."});
  def("ship_kit", "Spaceship Keel", {top: "space_console_top", bottom: "hull_dark", side: "hull_plate"}, {...own, hardness: 1, sound: "metal", color: "#9aa4b4", cat: "function", shipKit: true, desc: "Place it on open ground and a spaceship is built around it."});
  // linking books on lecterns, one per cube world (the home book is the Ages' own link_book_home)
  for (const w of CUBE_WORLDS.slice(0, ORIGINAL_WORLDS)) defineLinkBook(def, w);
}

/** Command. The linking book block of a cube world (a lectern with the book). */
const defineLinkBook = (def, w) => def(`link_book_${w.id}`, `Linking Book: ${w.name}`, {top: `space_book_${w.id}`, bottom: "oak_planks", side: "age_lectern_side"},
  {late: true, noItem: true, hardness: -1, drop: null, sound: "wood", cat: "function", shape: "box", boxes: [[2, 0, 2, 14, 10, 14]], opaque: false, color: w.cover, ageUse: "book", ageTo: w.id});

/**
 * Command. The linking book blocks of the cube worlds added after the first five (worlds.js ORIGINAL_WORLDS): called at the very end of blocks.js, so their ids come after every
 * other block (the ids of older blocks never move: tests/registry_ids.mjs).
 *
 * @param {Function} def - the registry's def(key, name, tiles, options)
 */
export function registerFarWorldBlocks(def) {
  for (const w of CUBE_WORLDS.slice(ORIGINAL_WORLDS)) defineLinkBook(def, w);
}

/**
 * Command. The linking book items of the cube worlds added after the first five: called at the very end of items.js (item ids are appended).
 *
 * @param {Function} item - the registry's item(key, name, kind, options)
 */
export function registerFarWorldItems(item) {
  for (const w of CUBE_WORLDS.slice(ORIGINAL_WORLDS)) defineBookItem(item, w);
}

/** Command. The linking book item of a cube world. */
const defineBookItem = (item, w) => item(`book_${w.id}`, `Linking Book: ${w.name}`, "book", {stack: 1, age: w.id, icon: {kind: "age_book", c1: w.cover, c2: w.trim}});

/**
 * Command. Registers the items of the belt: one per block flagged `spaceItem`, and one linking book per cube world; and the keel's recipe (a
 * shuttle is iron, copper, glass and light: a forge job worth a trip underground).
 *
 * @param {Function} item - the registry's item(key, name, kind, options)
 * @param {object[]} blocks - the block registry
 * @param {Function} R - the registry's recipe(out, n, ins, station)
 */
export function defineSpaceItems(item, blocks, R) {
  for (const b of blocks) if (b.spaceItem) item(b.key, b.name, "block", {block: b.id, cat: b.cat, desc: b.desc});
  for (const w of CUBE_WORLDS.slice(0, ORIGINAL_WORLDS)) defineBookItem(item, w);
  R("ship_kit", 1, [["iron_ingot", 24], ["copper_ingot", 8], ["glass", 8], ["lumen", 4]], "forge");
  R("ship_glass", 4, [["glass", 4], ["iron_ingot", 1]], "bench");
}
