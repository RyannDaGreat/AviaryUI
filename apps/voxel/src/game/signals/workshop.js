/**
 * The Signal Workshop: a demo pad of four stations, a decor corner and a concrete pool. It is a build of the light engine's demo builder
 * (light/workshop.js `BUILDS`), registered from here by `registerSignalBuild()`.
 *
 *   door      a pressure plate sends a beam north along a row of air to a door servo in the wall; the servo opens the oak door beside it
 *   bridge    a lever sends a beam down a shaft into a pit; two splitters and a conduit feed three pistons that raise a row of planks to the floor
 *   sorter    a crate of mixed items, a hopper under it, a sorter under that: planks go ahead into one crate, everything else to the side
 *   tune      a button sends a beam along a bus; splitters feed six note blocks and delay relays space them; a lamp lights at the end
 *   corner    signs, a hanging sign, banners, item frames, flower pots, a scaffold tower, and powder that falls into a pool and turns to concrete
 *
 * Coordinates below are relative to the build origin (x east, z south, y up; y 0 is the first air cell above the floor).
 */
import {blocks, ID} from "../blocks.js";
import {ITEM} from "../items.js";
import {partsOf} from "../multiblock/define.js";
import {BUILDS, levelPad, placePart} from "../light/workshop.js";
import {insertSlots} from "./logic.js";
import {CONCRETE_COLORS} from "./constants.js";

/** Light-engine facings: north, east, south, west, up, down. */
const N = 0, E = 2, S = 4, UP = 8, DOWN = 9;
/** Where the player starts (east, south of the origin) and looks (north, level). The demo check wants 14 free blocks ahead, and looking down hits the ground sooner, so the start is more than 14 blocks from the arch of the door station (at z -3). */
const START = {x: 3.5, z: 12.5, pitch: 0};
/** The bridge row (z) and the first and last pit column (x). The pit is three wide in z and four deep. */
const BRIDGE = {z: -2, x0: 14, x1: 16, depth: 4};
/** The tune: stage count, the stage pitch in cells, and the note settings (semitones from F sharp 4): C4 E4 G4 C5 G4 E4. */
const TUNE_NOTES = [-6, -2, 1, 6, 1, -2], TUNE_STEP = 2, TUNE_Z = 14, TUNE_RELAY_SETTING = 1;
/** What the sorter crate holds: item key, count. */
const SORTER_STOCK = [["oak_planks", 24], ["stone", 16], ["coal", 12], ["pebble", 12], ["oak_planks", 12], ["iron_ingot", 4]];
/** The pool: ring corner, ring size, and the height the powder starts falling from. */
const POOL = {x: 24, z: 6, size: 5, drop: 6};
/** Height of the wall of the door station. */
const WALL_HEIGHT = 4;

/** Command. Fills a box of cells (inclusive) with one block id. */
function fill(world, [x0, y0, z0], [x1, y1, z1], id) {
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) world.setBlock(x, y, z, id);
}

/** Command. Puts a block and fills its container slots from a list of [item key, count]. */
function stockCrate(g, at, stock) {
  g.world.setBlock(...at, ID.crate);
  const slots = Array(27).fill(null);
  for (const [key, n] of stock) insertSlots(slots, ITEM[key], n, g.signals.stackOf(key));
  g.containers.set(at.join(","), slots);
}

/** Command. Puts a decor block (sign, banner, frame, pot) and sets its data. */
function putDecor(g, key, at, data) {
  g.world.setBlock(...at, ID[key]);
  const entry = g.signals.decor.entry(...at, blocks[ID[key]]);
  Object.assign(entry, data);
  g.signals.decor.touch(...at);
}

/** Command. The door station: wall, door, servo, plate. */
function buildDoor(light, p) {
  const g = light.g, w = g.world;
  fill(w, p(-5, 0, -6), p(6, WALL_HEIGHT - 1, -6), ID.stone_brick);
  fill(w, p(1, 0, -6), p(1, 1, -6), 0);
  for (const [x, y, z, id] of partsOf("door_oak", ...p(1, 0, -6), 2)) g.sim.set(x, y, z, id);
  placePart(light, "servo", p(0, 0, -6), E);
  placePart(light, "plate_stone", p(0, 0, -1), N);
  stockCrate(g, p(1, 0, -9), [["sunstone", 2], ["gnome_coin", 12]]);
  fill(w, p(-5, 0, -10), p(6, WALL_HEIGHT - 1, -10), ID.stone_brick);
  fill(w, p(-5, 0, -9), p(-5, WALL_HEIGHT - 1, -7), ID.stone_brick);
  fill(w, p(6, 0, -9), p(6, WALL_HEIGHT - 1, -7), ID.stone_brick);
  fill(w, p(-4, WALL_HEIGHT, -10), p(5, WALL_HEIGHT, -6), ID.oak_planks);
  putDecor(g, "sign_wall_s", p(-2, 1, -5), {lines: ["STEP ON THE", "PLATE. THE", "SERVO OPENS", "THE DOOR."]});
  putDecor(g, "item_frame_s", p(3, 1, -5), {item: "sunstone"});
  putDecor(g, "banner_wall_s", p(5, 1, -5), {base: "red", layers: [{p: "cross", c: "yellow"}]});
  // an arch over the walk with a hanging sign
  fill(w, p(-1, 0, -3), p(-1, 2, -3), ID.oak_log);
  fill(w, p(4, 0, -3), p(4, 2, -3), ID.oak_log);
  fill(w, p(-1, 3, -3), p(4, 3, -3), ID.oak_planks);
  putDecor(g, "sign_hang_s", p(1, 2, -3), {lines: ["", "WELCOME TO", "THE SIGNAL", "WORKSHOP"]});
}

/** Command. The bridge station: a pit, three pistons with a row of planks above, the lever, the shaft, splitters and a conduit. */
function buildBridge(light, p) {
  const g = light.g, w = g.world, z = BRIDGE.z, {x0, x1, depth} = BRIDGE;
  fill(w, p(x0, -depth, z - 1), p(x1, -1, z + 1), 0);
  fill(w, p(x0, -depth - 1, z - 1), p(x1, -depth - 1, z + 1), ID.stone);
  for (let x = x0; x <= x1; x++) {
    placePart(light, "block_piston", p(x, -3, z), UP);
    w.setBlock(...p(x, -2, z), ID.oak_planks);
  }
  fill(w, p(x0 - 1, -2, z - 1), p(x0 - 1, -1, z - 1), 0); // the shaft the beam goes down
  placePart(light, "lever", p(x0 - 2, 0, z - 1), E);
  placePart(light, "conduit", p(x0 - 1, 0, z - 1), DOWN);
  placePart(light, "conduit", p(x0 - 1, -3, z - 1), E);
  placePart(light, "splitter", p(x0, -3, z - 1), 1);
  placePart(light, "splitter", p(x0 + 1, -3, z - 1), 1);
  placePart(light, "conduit", p(x1, -3, z - 1), S);
  putDecor(g, "sign_post_s", p(x0 - 3, 0, z + 1), {lines: ["PULL LEVER.", "3 PISTONS", "RAISE THE", "BRIDGE."]});
}

/** Command. The sorter station: crate, hopper, sorter, three crates. */
function buildSorter(light, p) {
  const g = light.g, at = [12, 0, 6];
  stockCrate(g, p(at[0], 1, at[2]), SORTER_STOCK);
  placePart(light, "hopper_sig", p(at[0], 0, at[2]), S);
  placePart(light, "sorter", p(at[0], 0, at[2] + 1), S, 0, {f: "oak_planks"});
  stockCrate(g, p(at[0], 0, at[2] + 2), []);
  stockCrate(g, p(at[0] - 1, 0, at[2] + 1), []);
  stockCrate(g, p(at[0] + 1, 0, at[2] + 1), []);
  putDecor(g, "sign_post_s", p(at[0] + 3, 0, at[2] + 1), {lines: ["PLANKS GO", "AHEAD. THE", "REST GO", "TO THE SIDE."]});
}

/** Command. The tune: button, a bus of splitters and relays, six note blocks on planks, a lamp at the end. */
function buildTune(light, p) {
  const g = light.g, z = TUNE_Z;
  placePart(light, "button_stone", p(0, 0, z), E);
  TUNE_NOTES.forEach((setting, i) => {
    const x = 2 + i * TUNE_STEP;
    placePart(light, "splitter", p(x, 0, z), 1);
    placePart(light, "relay", p(x + 1, 0, z), E, 0, {b: TUNE_RELAY_SETTING});
    g.world.setBlock(...p(x, -1, z + 1), ID.oak_planks);
    placePart(light, "note", p(x, 0, z + 1), N, 0, {b: setting});
  });
  placePart(light, "lamp_block", p(2 + TUNE_NOTES.length * TUNE_STEP, 0, z), N);
  putDecor(g, "sign_post_s", p(-1, 0, z + 1), {lines: ["PRESS THE", "BUTTON FOR", "A TUNE."]});
}

/** Command. The corner: banners, frames, pots, a scaffold tower and the concrete pool. */
function buildCorner(light, p) {
  const g = light.g, w = g.world;
  putDecor(g, "banner_post_s", p(22, 0, -3), {base: "blue", layers: [{p: "stripe_h", c: "yellow"}, {p: "border", c: "black"}]});
  putDecor(g, "banner_post_s", p(24, 0, -3), {base: "green", layers: [{p: "diag", c: "orange"}]});
  putDecor(g, "banner_post_s", p(26, 0, -3), {base: "pink", layers: [{p: "checks", c: "purple"}]});
  putDecor(g, "flower_pot", p(22, 0, 0), {plant: "flower_sunpoppy"});
  putDecor(g, "flower_pot", p(24, 0, 0), {plant: "flower_bluebell"});
  putDecor(g, "flower_pot", p(26, 0, 0), {plant: "flower_pinkwhorl"});
  for (let y = 0; y < 5; y++) w.setBlock(...p(30, y, -3), ID.scaffold);
  // the pool: a ring of brick, water inside, powder far above
  const {x, z, size} = POOL, inner = size - 2;
  fill(w, p(x, 0, z), p(x + size - 1, 0, z + size - 1), ID.stone_brick);
  fill(w, p(x + 1, 0, z + 1), p(x + inner, 0, z + inner), ID.water_8);
  CONCRETE_COLORS.slice(0, inner).forEach(([key], i) => {
    g.sim.set(...p(x + 1 + i, POOL.drop, z + 2), ID[`concrete_powder_${key}`]); // sim.set wakes the block, so it starts to fall
  });
  putDecor(g, "sign_post_s", p(x + 1, 1, z + size + 1), {lines: ["POWDER", "FALLS INTO", "WATER AND", "SETS HARD."]});
}

/**
 * Command. The Signal Workshop (see the top of this file).
 *
 * @param {import("../light/index.js").Light} light
 * @param {{x: number, y: number, z: number}} o - origin
 */
export function buildSignalWorkshop(light, o) {
  const p = (dx, dy, dz) => [o.x + dx, o.y + dy, o.z + dz];
  levelPad(light.g.world, o);
  buildDoor(light, p);
  buildBridge(light, p);
  buildSorter(light, p);
  buildTune(light, p);
  buildCorner(light, p);
  const pl = light.g.player;
  pl.teleport(o.x + START.x, o.y, o.z + START.z);
  pl.yaw = 0; pl.pitch = START.pitch;
}

/** Command. Adds the Signal Workshop to the light engine's demo builds (`spec.build: "signal_workshop"`). */
export function registerSignalBuild() { BUILDS.signal_workshop = buildSignalWorkshop; }
