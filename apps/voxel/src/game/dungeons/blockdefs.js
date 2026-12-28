/**
 * Blocks of the dungeons. blocks.js calls `registerDungeonBlocks({def, registerTile})` once, at its end, so no older block id moves.
 *
 * Per kind (kinds.js; key prefix `dg_<short>_`): the building set (wall, brick, carved frieze, floor, pillar, trim, lamp, stairs, slab) and the
 * trap set (plate, crumbling floor, spike trap, dart wall x4 facings, blade pivot x2 axes, boulder gate x4 facings, idol plinth, hidden lever,
 * sliding stone, false wall, keyhole door). The trap set is painted from the kind's palette, so a dart wall is that kind's own wall with holes.
 * Shared: old spikes, bones, a skull, the vine anchor and vine, the blade parts, the relic case and three chests.
 *
 * `trap` on a block tells the trap works (traps/works.js) what it is: {type, facing?, axis?, kind, down?, state?}. Every trap block is `late`
 * (nature/items.js gives it an item) and has a one-line `desc` (the tooltip).
 */
import {CORE_KINDS, LATE_KINDS} from "./kinds.js";
import {FACINGS} from "./geometry.js";

/** Hardness of temple walls (stone is 1.5): slow to dig, never locked by a rule (a player may dig round a trap, at the cost of time). */
const WALL_HARDNESS = 4;
/** Hardness of trap blocks: a little softer, so a player can also break a trap they hate. */
const TRAP_HARDNESS = 3;
/** Light of the kinds' lamps (torches are 14): a little dimmer, so dungeons keep their shadows. */
const LAMP_LIGHT = 12;
/** Item that a chest's loot table is named after, by tier: the table names live in loot.js (dungeons/loot.js). */
export const CHESTS = [["dg_chest_old", "Old Chest", "dungeon_1"], ["dg_chest_gilded", "Gilded Chest", "dungeon_2"], ["dg_chest_relic", "Relic Chest", "dungeon_3"], ["dg_chest_key", "Key Chest", "dungeon_key"]];
/** A full cell, in 16ths. */
const C = 16;

/** Pure function. A CSS colour from [r, g, b]. @example css([255, 0, 16]) // "#ff0010" */
const css = c => "#" + c.map(v => Math.round(v).toString(16).padStart(2, "0")).join("");

/** Face name (blocks.js FACE_NAMES) of each facing 0 n, 1 e, 2 s, 3 w: the side of the cell that facing looks out of. */
const FACE_OF = ["-z", "+x", "+z", "-x"];

/**
 * Pure function. A tile spec with one face (the facing's side) painted `front` and the rest `rest`.
 *
 * @example frontTiles("w", "f", 1) // {all: "w", "+x": "f"}
 */
export const frontTiles = (rest, front, facing) => ({all: rest, [FACE_OF[facing]]: front});

/**
 * Pure function. The trap facing a click places: out of the wall face that was clicked, or toward the player when placed on a floor or ceiling.
 *
 * @param {{nx: number, ny: number, nz: number}} hit - face normal of the clicked block
 * @param {number} facing - the player's facing (0 n .. 3 w)
 * @returns {number}
 * @example placeFacing({nx: 1, ny: 0, nz: 0}, 0) // 1 (out of an east face)
 * @example placeFacing({nx: 0, ny: 1, nz: 0}, 0) // 2 (on a floor, toward a player looking north)
 */
export function placeFacing(hit, facing) {
  if (hit.ny === 0) return FACINGS.findIndex(([dx, dz]) => dx === hit.nx && dz === hit.nz);
  return (facing + 2) % 4;
}

/**
 * Command. Registers every dungeon block (appends to the registry).
 *
 * @param {{def: Function, registerTile: Function}} helpers - blocks.js def and registerTile
 * @param {Record<string, number>} ID - block ids by key (read when a block is placed, so the variants are found)
 */
export function registerDungeonBlocks({def, registerTile}, ID) {
  for (const kind of CORE_KINDS) registerKind(def, registerTile, ID, kind);
  registerShared(def, registerTile, ID);
}

/** Command. The building and trap blocks of one kind. */
function registerKind(def, registerTile, ID, kind) {
  const s = kind.short, p = `dg_${s}_`, color = css(kind.pal.stone), tile = role => `dg_${s}_${role}`, k = kind.id, N = kind.name;
  const wall = {hardness: WALL_HARDNESS, tool: "pick", sound: "stone", cat: "build", color, late: true, dungeon: k};
  const trap = {...wall, hardness: TRAP_HARDNESS, cat: "build"};
  def(`${p}wall`, `${N} Stone`, tile("wall"), {...wall, desc: `Carved stone of a ${N.toLowerCase()}.`});
  def(`${p}brick`, `${N} Brick`, tile("brick"), {...wall, color: css(kind.pal.brick), desc: `Old bricks of a ${N.toLowerCase()}.`});
  def(`${p}carved`, `Carved ${N} Stone`, tile("carved"), {...wall, desc: "A frieze of signs nobody reads any more."});
  def(`${p}floor`, `${N} Floor`, tile("floor"), {...wall, color: css(kind.pal.floor), desc: "Worn floor tiles. Watch for the ones that differ."});
  def(`${p}pillar`, `${N} Pillar`, {top: tile("pillar_top"), bottom: tile("pillar_top"), side: tile("pillar")}, {...wall, desc: "A pillar holding up a great weight of earth."});
  def(`${p}trim`, `${N} Trim`, tile("trim"), {...wall, color: css(kind.pal.metal), desc: "An inlaid band of precious colour."});
  def(`${p}lamp`, `${N} Lamp`, tile("lamp"), {...wall, light: LAMP_LIGHT, color: css(kind.pal.glow), desc: "A lamp that has burned for longer than it should."});
  const slab = {...wall, shape: "slab", opaque: false, lightBlock: 0, place: "slab"};
  def(`${p}slab`, `${N} Slab`, tile("floor"), {...slab, boxes: [[0, 0, 0, C, 8, C]], variant: "bottom", desc: "Half a floor tile."});
  for (let f = 0; f < 4; f++) {
    const hi = [[0, 8, 0, C, C, 8], [8, 8, 0, C, C, C], [0, 8, 8, C, C, C], [0, 8, 0, 8, C, C]][f]; // the tall back on the facing side, as blocks.js family()
    def(`${p}stair_${"nesw"[f]}`, `${N} Stairs`, tile("brick"), {...slab, shape: "stair", place: "stair", facing: f, boxes: [[0, 0, 0, C, 8, C], hi], item: `${p}stair`, desc: "Steps worn hollow in the middle."});
  }

  // traps
  def(`${p}plate`, `${N} Trap Plate`, {all: tile("floor"), top: tile("plate")}, {...trap, trap: {type: "plate", kind: k}, desc: "A raised tile. Something waits for weight on it."});
  def(`${p}plate_down`, `${N} Trap Plate`, {all: tile("floor"), top: tile("plate_down")}, {...trap, shape: "box", opaque: false, lightBlock: 15, boxes: [[0, 0, 0, C, 15, C]], trap: {type: "plate", kind: k, down: true}, drop: `${p}plate`, noItem: true, desc: "A plate with weight on it."});
  def(`${p}crumble`, `${N} Crumbling Floor`, tile("crumble"), {...trap, trap: {type: "crumble", kind: k}, drop: null, desc: "Cracked tiles. They will not hold you for long."});
  def(`${p}spikes`, `${N} Spike Trap`, {all: tile("floor"), top: tile("spikes")}, {...trap, trap: {type: "spikes", kind: k}, desc: "Holes in the floor. Something sharp lives in them."});
  const facingPlace = key => (hit, facing) => ID[`${key}_${"nesw"[placeFacing(hit, facing)]}`];
  for (let f = 0; f < 4; f++) {
    def(`${p}dart_${"nesw"[f]}`, `${N} Dart Wall`, frontTiles(tile("wall"), tile("dart"), f), {...trap, facing: f, trap: {type: "dart", facing: f, kind: k}, item: `${p}dart`, placeVia: facingPlace(`${p}dart`), desc: "Wall holes that fire darts at anything in their line."});
  }
  for (const axis of ["x", "z"]) {
    def(`${p}blade_${axis}`, `${N} Blade Pivot`, {all: tile("wall"), bottom: "dg_blade_hub"}, {...trap, trap: {type: "blade", axis, kind: k}, item: `${p}blade`, placeVia: (hit, facing) => ID[`${p}blade_${facing % 2 ? "z" : "x"}`], desc: "An iron hub in a ceiling. A blade swings under it."});
  }
  for (let f = 0; f < 4; f++) {
    def(`${p}boulder_${"nesw"[f]}`, `${N} Boulder Gate`, frontTiles(tile("carved"), tile("socket"), f), {...trap, facing: f, trap: {type: "boulder", facing: f, kind: k}, item: `${p}boulder`, placeVia: facingPlace(`${p}boulder`), desc: "A carved socket. A great stone rolls out when something passes."});
  }
  const plinth = [[2, 0, 2, 14, 2, 14], [4, 2, 4, 12, 8, 12], [3, 8, 3, 13, 10, 13]];
  const plinthTiles = (top) => plinth.map((b, i) => [...b, Array(6).fill(registerTile(i === 2 ? top : tile("brick"), color))]);
  const idol = [[6, 10, 6, 10, 14, 10], [5, 14, 5, 11, 16, 11]].map(b => [...b, Array(6).fill(registerTile("dg_gold", "#e0b040"))]);
  const bag = [[5, 10, 5, 11, 14, 11], [6, 14, 6, 10, 15, 10]].map(b => [...b, Array(6).fill(registerTile("dg_bag", "#a88a5a"))]);
  const plinthBase = {...trap, shape: "box", opaque: false, lightBlock: 0, drop: `${p}plinth`};
  def(`${p}plinth`, `${N} Plinth`, tile("brick"), {...plinthBase, boxes: plinthTiles(tile("trim")), trap: {type: "plinth", kind: k, state: "empty"}, desc: "A stone plinth. Its top dips a little, as if under weight."});
  def(`${p}plinth_idol`, `${N} Plinth`, tile("brick"), {...plinthBase, boxes: [...plinthTiles(tile("trim")), ...idol], trap: {type: "plinth", kind: k, state: "idol"}, noItem: true, desc: "A relic on a plinth that dips under its weight. Lifting it will tip something."});
  def(`${p}plinth_bag`, `${N} Plinth`, tile("brick"), {...plinthBase, boxes: [...plinthTiles(tile("trim")), ...bag], trap: {type: "plinth", kind: k, state: "bag"}, noItem: true, desc: "A plinth holding a bag of sand."});
  def(`${p}lever`, `${N} Hidden Lever`, tile("lever"), {...trap, trap: {type: "lever", kind: k}, desc: "A wall stone with a worn handprint. It moves when pushed."});
  def(`${p}lever_in`, `${N} Hidden Lever`, tile("lever_in"), {...trap, trap: {type: "lever", kind: k, down: true}, drop: `${p}lever`, noItem: true, desc: "A wall stone pushed in."});
  def(`${p}slide`, `${N} Sliding Stone`, tile("wall"), {...trap, trap: {type: "slide", kind: k}, desc: "Looks like the wall. Sinks when a lever is pushed."});
  def(`${p}false`, `${N} False Wall`, tile("wall"), {...trap, solid: false, trap: {type: "false", kind: k}, desc: "Looks like the wall, but a draft comes through it."});
  def(`${p}keydoor`, `${N} Keyhole Door`, tile("keydoor"), {...trap, hardness: WALL_HARDNESS * 2, trap: {type: "keydoor", kind: k}, desc: "A sealed slab with a keyhole. A temple key opens it."});
}

/** Command. The blocks every kind shares. */
function registerShared(def, registerTile, ID) {
  const deco = {hardness: 0.4, tool: "any", sound: "stone", cat: "build", late: true, opaque: false, lightBlock: 0};
  def("dg_spikes_old", "Old Spikes", "dg_spikes", {...deco, shape: "cross", solid: false, alpha: "cutout", sound: "metal", hardness: 1.5, tool: "pick", damage: 3, color: "#8a8478", attached: "floor", desc: "Rusted spikes, still sharp. Do not land on them."});
  def("dg_bones", "Bone Pile", {top: "dg_bones", bottom: "dg_bones", side: "dg_bones_side"}, {...deco, shape: "box", solid: false, alpha: "cutout", boxes: [[0, 0, 0, C, 1, C]], color: "#d8d0b8", replaceable: true, attached: "floor", drop: "bone", desc: "Bones of someone who came before you."});
  const skull = [[5, 0, 5, 11, 5, 11], [6, 0, 4, 10, 2, 5]];
  def("dg_skull", "Old Skull", {top: "dg_skull_top", bottom: "dg_skull_top", side: "dg_skull_side", "+z": "dg_skull_face"}, {...deco, shape: "box", solid: false, boxes: skull, color: "#e0d8c0", attached: "floor", drop: "bone", desc: "A skull looking at the floor ahead. Mind where it looks."});
  def("dg_vine_anchor", "Root Knot", "dg_vine_knot", {hardness: 2, tool: "axe", sound: "wood", cat: "build", late: true, color: "#5a4a30", trap: {type: "vine"}, desc: "A knot of roots in the ceiling that holds a swinging vine."});
  def("dg_vine", "Hanging Vine", "dg_vine", {...deco, shape: "cross", solid: false, alpha: "cutout", sound: "grass", tool: "axe", hardness: 0.2, color: "#4a8a3a", replaceable: false, climb: true, drop: "fiber", desc: "A strong vine. Jump into it to swing, or climb it."});
  def("dg_blade_hub", "Blade Hub", "dg_blade_hub", {hardness: 3, tool: "pick", sound: "metal", cat: "build", late: true, color: "#5a5e66", noItem: true, desc: "Iron."});
  def("dg_blade", "Swinging Blade", "dg_blade", {hardness: 3, tool: "pick", sound: "metal", cat: "build", late: true, shape: "box", opaque: false, lightBlock: 0, boxes: [[0, 0, 7, C, C, 9]], color: "#b8bcc4", noItem: true, desc: "A heavy curved blade."});
  def("dg_blade_rod", "Blade Arm", "dg_blade_rod", {hardness: 3, tool: "pick", sound: "metal", cat: "build", late: true, shape: "box", opaque: false, lightBlock: 0, boxes: [[7, 0, 7, 9, C, 9]], color: "#4a4e56", noItem: true, desc: "An iron arm."});
  const glass = registerTile("dg_case_glass", "#c8dce8"), base = registerTile("dg_case_base", "#6a5236"), band = registerTile("dg_gold", "#e0b040");
  const caseBoxes = [[1, 0, 1, 15, 3, 15, Array(6).fill(base)], [1, 3, 1, 15, 4, 15, Array(6).fill(band)], [2, 4, 2, 14, 15, 14, Array(6).fill(glass)], [2, 15, 2, 14, 16, 14, Array(6).fill(band)]];
  def("dg_case", "Relic Case", "dg_case_base", {hardness: 1, tool: "any", sound: "glass", cat: "build", late: true, shape: "box", opaque: false, alpha: "cutout", lightBlock: 0, boxes: caseBoxes, color: "#c8dce8", relicCase: true, desc: "A glass case for one relic. Use a relic on it."});
  for (const [key, name, loot] of CHESTS) {
    def(key, name, {top: `${key}_top`, bottom: `${key}_side`, side: `${key}_side`}, {hardness: 1.5, tool: "axe", sound: "wood", cat: "build", late: true, shape: "box", opaque: false, lightBlock: 0, boxes: [[1, 0, 2, 15, 12, 14]], container: true, loot, color: "#8a6a3e", desc: "An old chest. Whatever it holds has waited a long time."});
  }
  def("dg_icicle", "Icicle", "dg_icicle", {...deco, shape: "cross", solid: false, alpha: "cutout", sound: "glass", hardness: 0.3, color: "#cfe8f8", trap: {type: "icicle"}, drop: null, desc: "A long icicle hanging from a ceiling. It cracks before it falls."});
  def("dg_sand_slot", "Sand Slot", "dg_sand_slot", {hardness: WALL_HARDNESS, tool: "pick", sound: "stone", cat: "build", late: true, color: "#c8a868", desc: "A ceiling slot. Sand pours out when the room is shut."});
  const iron = {hardness: TRAP_HARDNESS, tool: "pick", sound: "metal", cat: "build", late: true, color: "#5a5e66"};
  for (let f = 0; f < 4; f++) {
    def(`dg_grinder_${"nesw"[f]}`, "Grinding Wall", frontTiles("dg_iron_plate", "dg_grinder", f), {...iron, facing: f, trap: {type: "grinder", facing: f}, item: "dg_grinder", placeVia: (hit, facing) => ID[`dg_grinder_${"nesw"[placeFacing(hit, facing)]}`], desc: "An iron wall face. A ram grinds out of it and back."});
  }
  def("dg_grinder_ram", "Grinding Ram", "dg_grinder_ram", {...iron, noItem: true, desc: "Iron teeth."});
  def("dg_vent", "Updraft Vent", "dg_vent", {...iron, color: "#9aa4b0", trap: {type: "vent"}, desc: "A floor grille. Air rushes up out of it and lifts you."});
}

/**
 * Command. The block of the boss rooms: the Vault Seal. A boss sleeps on it and only exists while it is there; the boss's death swaps it for a Spent Seal
 * (a block edit: saved, and shared by every player online). Registered from blocks.js after every other registration, so no older block id moves.
 */
export function registerDelveBlocks(def) {
  def("seal_vault", "Vault Seal", "seal_keep", {hardness: -1, sound: "stone", color: "#d6a73a", light: 9, cat: "light", noItem: true, seal: "vault"});
}

/**
 * Command. The blocks of the later kinds (mine, fortress, sewer: kinds.js LATE_KINDS, same sets as the first six). Registered from blocks.js after every other registration, so no older block id moves.
 * Their items are made by registerLateKindItems (items.js), not by the block-item loops in the middle of items.js (an item made there would shift every later item id).
 */
export function registerLateKindBlocks({def, registerTile}, ID) {
  const held = (key, name, tiles, o) => def(key, name, tiles, o.noItem ? o : {...o, noItem: true, delveItem: true}); // their items are made by registerDelveItems, not by the block-item loops in the middle of items.js (they would shift every later item id)
  for (const kind of LATE_KINDS) registerKind(held, registerTile, ID, kind);
}
