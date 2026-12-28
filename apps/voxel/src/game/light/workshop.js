/**
 * Builders for demo worlds: `spec.build` names one, and the light engine runs it once the world is playable. A builder levels a pad
 * around the player, places part blocks and registers the parts with their facings, then moves the player to the viewing spot.
 * Other agents can add their own builds to BUILDS (a function `(light, origin) => void`).
 */
import {ID} from "../blocks.js";
import {MAX_Y} from "../constants.js";
import {PARTS} from "./parts.js";
import {buildMillYard} from "./poweryard.js";
import {buildRecHall} from "../leisure/hall.js";
import {buildLabyrinth} from "../labyrinth/build.js";
import {BUILD_PLACE_RADIUS} from "../bestiary/places.js";
import {gradeSite, worldPainter} from "../structures/grounding.js";

/** Pad around the origin (the lantern row), in blocks: west, east, north, south. The workshop fits inside it. */
const PAD = {west: 7, east: 32, north: 15, south: 20};
/** Air cleared above the pad floor, so trees and hills do not hide the machines. */
const PAD_HEIGHT = 16;
/** Where the player stands, relative to the origin (east, south), and the look direction: north, a little down. */
const VIEW = {x: 12.5, z: 15.5, pitch: -0.12};

/**
 * Pure function. The rectangle [x0, z0, x1, z1] of the pad round an origin.
 * @example levelPadRect({x: 100, z: 50}) // [93, 35, 132, 70]
 */
export const levelPadRect = o => [o.x - PAD.west, o.z - PAD.north, o.x + PAD.east, o.z + PAD.south];

/**
 * Command. Levels a pad into the land (structures/grounding.js: filled down to the real ground, the hill cut, an apron ramped out to the land)
 * and clears the air above it. Writes blocks through the world so the edits are saved.
 *
 * @param {object} world - World (getBlock, setBlock)
 * @param {{x: number, y: number, z: number}} o - origin; y is the first air cell above the floor
 * @returns {void}
 */
export function levelPad(world, o) {
  const rect = levelPadRect(o);
  gradeSite(worldPainter(world), (x, z) => world.terrain.surfaceY(x, z), {rect, level: o.y - 1, ground: ID.dirt, top: ID.grass, clearTo: Math.min(MAX_Y - 2, o.y + PAD_HEIGHT - 1)});
}

/**
 * Command. Places a part: its block (drawn by the part views) and its record with the facing.
 *
 * @param {import("./index.js").Light} light
 * @param {string} kind - part kind
 * @param {number[]} at - [x, y, z]
 * @param {number} [facing]
 * @param {number} [a] - initial state `a` (shutter mode)
 * @param {object} [extra] - more part fields (machine buffers: `{inv: {in: [{key, n}], out: []}}`)
 */
export function placePart(light, kind, at, facing, a = 0, extra = undefined) {
  light.g.world.setBlock(at[0], at[1], at[2], ID[PARTS.get(kind).block]);
  const part = light.net.addPart(kind, at[0], at[1], at[2], facing, a);
  if (extra) Object.assign(part, extra);
}

/**
 * Command. The steam factory: a beam into a rotor, a row of gearboxes along a shaft, a saw (logs to planks) with a belt, and a millstone,
 * mixing basin and steam oven in a line (grain to flour to dough to bread). Hoppers over the saw and the millstone start full.
 *
 * @param {import("./index.js").Light} light
 * @param {{x: number, y: number, z: number}} o - the workshop origin
 */
export function buildFactory(light, o) {
  const p = (dx, dy, dz) => [o.x + dx, o.y + dy, o.z + dz];
  const EAST = 2, WEST = 6, NORTH = 0, SOUTH = 4, HOPPER_LOGS = 6, HOPPER_GRAIN = 8;
  placePart(light, "lantern", p(21, 0, 9), NORTH);
  placePart(light, "rotor", p(21, 0, 3), 0);
  placePart(light, "shaft", p(22, 0, 3), EAST);
  for (const x of [23, 24, 25, 26]) placePart(light, "gearbox", p(x, 0, 3), 0);
  // the saw and its belt: planks run east along the belt (belts face west because the gearbox corner reverses the turning) and fall off the end
  placePart(light, "saw", p(23, 0, 4), EAST);
  placePart(light, "hopper", p(23, 1, 4), 0, 0, {inv: {in: [{key: "oak_log", n: HOPPER_LOGS}], out: []}});
  for (const x of [24, 25, 26]) placePart(light, "conveyor", p(x, 0, 4), WEST);
  // flour and bread: millstone -> mixing basin -> oven, with a belt out
  placePart(light, "millstone", p(23, 0, 2), EAST);
  placePart(light, "hopper", p(23, 1, 2), 0, 0, {inv: {in: [{key: "grain", n: HOPPER_GRAIN}], out: []}});
  placePart(light, "mixer", p(24, 0, 2), EAST);
  placePart(light, "oven", p(25, 0, 2), EAST);
  placePart(light, "lantern", p(25, 0, -4), SOUTH);
  placePart(light, "conveyor", p(26, 0, 2), WEST);
  buildContraptions(light, p);
}

/**
 * Command. Two moving contraptions on the factory's shaft row: an elevator (a planks platform on a drive that points up, at the east end
 * of the row) and a drawbridge (a strip of planks hinged at a drive that points north, west of the rotor). A drive beside the rotor or
 * at the end of a straight shaft turns forward; one on a gearbox corner turns backward and would only lower its load. They are plain
 * blocks until a shaft turns them.
 *
 * @param {import("./index.js").Light} light
 * @param {(dx: number, dy: number, dz: number) => number[]} p - cell relative to the workshop origin
 */
function buildContraptions(light, p) {
  const world = light.g.world, plank = ID.oak_planks, UP_FACING = 8, NORTH = 0, BRIDGE_LENGTH = 6;
  placePart(light, "shaft", p(27, 0, 3), 2);
  placePart(light, "drive", p(28, 0, 3), UP_FACING);
  for (let dx = 27; dx <= 29; dx++) for (let dz = 2; dz <= 4; dz++) world.setBlock(...p(dx, 1, dz), plank);
  placePart(light, "drive", p(20, 0, 3), NORTH);
  for (let dx = 19; dx <= 21; dx++) for (let dz = 2; dz > 2 - BRIDGE_LENGTH; dz--) world.setBlock(...p(dx, 0, dz), plank);
}

/**
 * Command. The Beam Workshop: one lantern, a splitter that feeds three branches, a shutter, a red filter, a rotor with a mirror on top
 * sweeping a second beam across three lamps, a lift and a piston, and beside it the steam factory (buildFactory).
 *
 *   east:   lantern (0) -> splitter (4) -> shutter blinking (8) -> mirror (12) turns north -> rotor (12, z -5)
 *   rotor:  turns the mirror above it; a second lantern (7, y+1, z -5) sends a red beam (filter) at that mirror; lamps at north, south, east
 *   south:  splitter (4, z 4) -> lift (z 9) and, west, a piston
 *
 * @param {import("./index.js").Light} light
 * @param {{x: number, y: number, z: number}} o - lantern row origin
 */
export function buildWorkshop(light, o) {
  const p = (dx, dy, dz) => [o.x + dx, o.y + dy, o.z + dz];
  const EAST = 2, NORTH = 0;
  const SPLIT_SOUTH_PLANE = 1, SPLIT_WEST_PLANE = 3, MIRROR_EAST_TO_NORTH = 7;
  const SHUTTER_BLINK = 2;
  levelPad(light.g.world, o);
  buildFactory(light, o);
  placePart(light, "lantern", p(0, 0, 0), EAST);
  placePart(light, "splitter", p(4, 0, 0), SPLIT_SOUTH_PLANE);
  placePart(light, "shutter", p(8, 0, 0), 0, SHUTTER_BLINK);
  placePart(light, "mirror", p(12, 0, 0), MIRROR_EAST_TO_NORTH);
  placePart(light, "rotor", p(12, 0, -5), 0);
  placePart(light, "mirror", p(12, 1, -5), MIRROR_EAST_TO_NORTH);
  placePart(light, "lantern", p(7, 1, -5), EAST);
  placePart(light, "filter_red", p(9, 1, -5), 0);
  placePart(light, "lamp", p(12, 1, -11), 0);
  placePart(light, "lamp", p(12, 1, -1), 0);
  placePart(light, "lamp", p(17, 1, -5), 0);
  placePart(light, "splitter", p(4, 0, 4), SPLIT_WEST_PLANE);
  placePart(light, "lift", p(4, 0, 9), 0);
  placePart(light, "piston", p(0, 0, 4), NORTH);
  const g = light.g;
  g.player.teleport(o.x + VIEW.x, o.y, o.z + VIEW.z);
  g.player.yaw = 0; g.player.pitch = VIEW.pitch;
}

/** @type {Record<string, (light: object, origin: {x: number, y: number, z: number}) => void>} Builds by `spec.build` name. */
export const BUILDS = {beam_workshop: buildWorkshop, mill_yard: buildMillYard, rec_hall: buildRecHall, labyrinth: buildLabyrinth};

/**
 * Command. Runs a named build around the player's feet.
 *
 * @param {import("./index.js").Light} light
 * @param {string} name - key of BUILDS
 */
export function runBuild(light, name) {
  const build = BUILDS[name];
  if (!build) throw new Error(`unknown build "${name}"`);
  const b = light.g.player.body;
  light.g.bestiary?.addPlace({id: name, name: light.g.spec.name, x: b.x, z: b.z, radius: BUILD_PLACE_RADIUS}); // the demo's ground is one place: no region banners inside it (bestiary/places.js)
  build(light, {x: Math.floor(b.x) - Math.floor(VIEW.x), y: Math.floor(b.y), z: Math.floor(b.z) - Math.floor(VIEW.z)});
}
