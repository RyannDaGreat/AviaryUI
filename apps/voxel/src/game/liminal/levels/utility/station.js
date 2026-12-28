/**
 * The Electrical Station: a brick chamber more than 120 blocks tall, east of the well, built through the decks (their floors stop at its walls).
 * Its floor is the floor of storey STATION_FLOOR_STOREY. Transformers and breaker banks stand on it; two humming coils reach up; the east third is
 * a pit that drops to black water. A brick pier with a ladder on each face stands in the middle, and grating catwalks leave it at the floors of
 * five of the decks: a bridge from each to a door in the west wall, and some on to the east: one over the pit that ends in the air, two through to
 * doors in the east wall. Lamps burn behind amber glass in the walls. Every function is a Command (writes through the column).
 */
import {B} from "../../frame.js";
import {partsOf} from "../../../multiblock/define.js";
import {STATION, STATION_FLOOR_STOREY, FLOORS, STOREY_COUNT, roll} from "./terrain.js";

/** Thickness of the brick walls (blocks), and the spacing and width of the pilasters on their inside. */
const WALL = 3, PILASTER_EVERY = 8, PILASTER_DEPTH = 1;
/** The chamber's free height is at least this many blocks (the brief's least); its ceiling is the first deck floor that high above the station's floor. */
const LEAST_HEIGHT = 120;
/** The decks (storey indexes) whose floors the catwalks stand at. */
export const CATWALK_STOREYS = [5, 8, 11, 14, 17];
/** Catwalks that cross to a door in the east wall, the one that ends over the pit, and the one that stops at a platform. */
const THROUGH = [8, 14, 17], OVER_PIT = 5, PLATFORM = 11;
/** Half-width of the doors and the bridges (the bridge is 2 * BRIDGE_HALF + 1 wide), and the height of a doorway above its floor. */
const BRIDGE_HALF = 1, DOOR_HEIGHT = 3;
/** The pier in the middle: its x, z centre and half-size, and where the east bridges leave. */
const PIER = {x: 105, z: 0, half: 1};
/** The pit: x and z ranges, and the layers of its black water (the pit's floor is one below the lowest). */
const PIT = {x0: 125, x1: 155, z0: -20, z1: 20, bottom: 9, water: [10, 12]};
/** How far the over-pit bridge goes east before it ends (x of its last block), and where its rails stop. */
const END_X = 148, RAILS_END = 141;
/** Where the transformers stand: x and z lists (the grid; the walkway along z = 0 stays free) and their size. */
const TRANSFORMER_X = [88, 96, 112, 120], TRANSFORMER_Z = [-26, -16, 16, 26], TRANSFORMER = {half: 2, base: 4, post: 3};
/** Coils: x, z of each, the height of the shaft, the ring spacing. */
const COILS = [[100, -9], [100, 9]], COIL_HEIGHT = 22, COIL_RING = 3;
/** Rows (above the floor) of the lit windows in the walls, and the spacing along the wall. */
const WINDOW_ROWS = [14, 44, 76, 108], WINDOW_HEIGHT = 5;

/**
 * Pure function. The floor layer of the first deck at least LEAST_HEIGHT blocks above the station's floor: the chamber's ceiling.
 *
 * @example stationCeiling() > stationFloor() + 120 // true
 */
export const stationCeiling = () => FLOORS.find(f => f - stationFloor() >= LEAST_HEIGHT + 4);
/** Pure function. The layer of the station's floor. @example stationFloor() // 39 */
export const stationFloor = () => FLOORS[STATION_FLOOR_STOREY];

/** Pure function. The inside of the chamber (x, z ranges). @example inside().x0 // 83 */
export const inside = () => ({x0: STATION.x0 + WALL, x1: STATION.x1 - WALL, z0: STATION.z0 + WALL, z1: STATION.z1 - WALL});

/**
 * Pure function. The bridges of a catwalk storey: {x0, x1} along z = 0, from the west door to where it stops (the pier ring is in between).
 *
 * @example bridgeOf(5) // {x0: 83, x1: 148}
 * @example bridgeOf(17).x1 // 157
 */
export function bridgeOf(k) {
  const i = inside();
  if (k === OVER_PIT) return {x0: i.x0, x1: END_X};
  if (THROUGH.includes(k)) return {x0: i.x0, x1: i.x1};
  return {x0: i.x0, x1: k === PLATFORM ? 132 : PIER.x + PIER.half + 4};
}

let cached = null;
/** Query. The block ids the station uses. */
function stationIds() {
  const keys = {
    brick: "red_brick", brickDark: "deep_brick", stone: "stone_brick", floor: "lvl_floor", dark: "lvl_conc_dark", conc: "lvl_conc", plate: "iron_plate", grating: "iron_grating", rust: "lvl_rust",
    sodium: "lvl_sodium", glass: "glass_amber", railX: "lim_rail_x", railZ: "lim_rail_z", pipeX: "lim_pipe_x", pipeY: "lim_pipe_y", chain: "chain", post: "lim_stop_post", stripe: "lvl_pillar_stripe",
    insulator: "lvl_insulator", coil: "lvl_coil", arc: "lvl_arc", hot: "brass_pipe_hot", breakerS: "lim_breaker_s", breakerN: "lim_breaker_n", water: "water_8",
    ladder_n: "ladder_n", ladder_e: "ladder_e", ladder_s: "ladder_s", ladder_w: "ladder_w", pipeRust: "lvl_pipe_rust", exitX: "lim_exit_sign_x",
  };
  return Object.fromEntries(Object.entries(keys).map(([name, key]) => [name, B(key)]));
}

/** Command. Draws the station into a column. */
export function drawStation(c, seed) {
  const ids = (cached ??= stationIds());
  shell(c, ids);
  pit(c, ids);
  walls(c, ids);
  floorFittings(c, seed, ids);
  pier(c, ids);
  for (const k of CATWALK_STOREYS) catwalk(c, k, ids);
  lamps(c, ids);
}

/** Command. The solid under the chamber, the brick walls, the cleared chamber and its ceiling. */
function shell(c, ids) {
  const i = inside(), top = stationCeiling(), floor = stationFloor();
  c.box(STATION.x0, 1, STATION.z0, STATION.x1, floor - 1, STATION.z1, ids.dark);
  c.box(STATION.x0, floor, STATION.z0, STATION.x1, top - 2, STATION.z1, ids.brick);
  c.box(i.x0, floor + 1, i.z0, i.x1, top - 2, i.z1, 0);
  c.box(i.x0, floor, i.z0, i.x1, floor, i.z1, ids.floor);
  c.box(STATION.x0, top - 1, STATION.z0, STATION.x1, top, STATION.z1, ids.dark);
}

/** Command. The pit in the east third: a hole in the floor down to black water, edged with hazard stripes. */
function pit(c, ids) {
  const floor = stationFloor();
  c.box(PIT.x0, PIT.bottom + 1, PIT.z0, PIT.x1, floor, PIT.z1, 0);
  c.box(PIT.x0, PIT.bottom, PIT.z0, PIT.x1, PIT.bottom, PIT.z1, ids.dark);
  c.box(PIT.x0, PIT.water[0], PIT.z0, PIT.x1, PIT.water[1], PIT.z1, ids.water);
  c.box(PIT.x0 - 1, floor, PIT.z0 - 1, PIT.x1 + 1, floor, PIT.z0 - 1, ids.stripe); c.box(PIT.x0 - 1, floor, PIT.z1 + 1, PIT.x1 + 1, floor, PIT.z1 + 1, ids.stripe);
  c.box(PIT.x0 - 1, floor, PIT.z0, PIT.x0 - 1, floor, PIT.z1, ids.stripe); c.box(PIT.x1 + 1, floor, PIT.z0, PIT.x1 + 1, floor, PIT.z1, ids.stripe);
}

/** Command. Pilasters, lit windows (amber glass over a sodium lamp in the wall) and the doors at the ends of the catwalks. */
function walls(c, ids) {
  const i = inside(), top = stationCeiling() - 2, floor = stationFloor();
  for (let x = i.x0 + PILASTER_EVERY / 2; x <= i.x1; x += PILASTER_EVERY) {
    c.box(x, floor + 1, i.z0, x, top, i.z0 + PILASTER_DEPTH - 1, ids.brickDark); c.box(x, floor + 1, i.z1 - PILASTER_DEPTH + 1, x, top, i.z1, ids.brickDark);
    for (const row of WINDOW_ROWS) for (const [z, lamp] of [[i.z0 - 1, i.z0 - 2], [i.z1 + 1, i.z1 + 2]]) {
      c.box(x + 1, floor + row, z, x + 3, floor + row + WINDOW_HEIGHT - 1, z, ids.glass);
      c.box(x + 1, floor + row, lamp, x + 3, floor + row + WINDOW_HEIGHT - 1, lamp, ids.sodium);
    }
  }
  for (const k of [STATION_FLOOR_STOREY, ...CATWALK_STOREYS]) { // the main floor has a door in the west wall too
    const F = FLOORS[k], b = bridgeOf(k);
    c.box(STATION.x0, F + 1, -BRIDGE_HALF, i.x0 - 1, F + DOOR_HEIGHT, BRIDGE_HALF, 0);
    c.box(STATION.x0, F, -BRIDGE_HALF, i.x0 - 1, F, BRIDGE_HALF, ids.floor);
    if (b.x1 === i.x1) { c.box(i.x1 + 1, F + 1, -BRIDGE_HALF, STATION.x1, F + DOOR_HEIGHT, BRIDGE_HALF, 0); c.box(i.x1 + 1, F, -BRIDGE_HALF, STATION.x1, F, BRIDGE_HALF, ids.floor); }
    c.set(i.x0 - 1, F + DOOR_HEIGHT + 1, 0, ids.exitX);
  }
}

/** Command. Transformers, breaker banks and the coils on the floor. */
function floorFittings(c, seed, ids) {
  const floor = stationFloor(), i = inside(), t = TRANSFORMER;
  for (const x of TRANSFORMER_X) for (const z of TRANSFORMER_Z) {
    c.box(x - t.half, floor + 1, z - t.half, x + t.half, floor + t.base, z + t.half, ids.plate);
    c.box(x - t.half, floor + t.base + 1, z - t.half, x + t.half, floor + t.base + 1, z + t.half, ids.rust);
    for (const [dx, dz] of [[-t.half, -t.half], [t.half, -t.half], [-t.half, t.half], [t.half, t.half]]) c.box(x + dx, floor + t.base + 2, z + dz, x + dx, floor + t.base + 1 + t.post, z + dz, ids.insulator);
    c.box(x, floor + t.base + 2, z, x, floor + t.base + 1 + t.post, z, ids.coil);
    c.set(x, floor + t.base + 2 + t.post, z, ids.hot);
  }
  for (let x = i.x0 + 2; x < PIT.x0 - 2; x++) { // breaker banks along both long walls, a cabinet gap here and there
    if (roll(seed, x, 0, 71) < 0.12) continue;
    c.box(x, floor + 1, i.z0 + 1, x, floor + 2, i.z0 + 1, ids.breakerS); c.box(x, floor + 1, i.z1 - 1, x, floor + 2, i.z1 - 1, ids.breakerN);
  }
  for (const [x, z] of COILS) coil(c, x, z, floor, ids);
}

/** Command. A humming coil: a hot core, copper rings every few rows, a glowing arc at the top. */
function coil(c, x, z, floor, ids) {
  c.box(x - 1, floor + 1, z - 1, x + 1, floor + 2, z + 1, ids.plate);
  c.box(x, floor + 3, z, x, floor + COIL_HEIGHT, z, ids.hot);
  for (let y = floor + 4; y < floor + COIL_HEIGHT; y += COIL_RING) { c.box(x - 1, y, z - 1, x + 1, y, z + 1, ids.coil); c.set(x, y, z, ids.hot); }
  c.box(x - 1, floor + COIL_HEIGHT + 1, z - 1, x, floor + COIL_HEIGHT + 2, z, ids.arc);
}

/** Command. The brick pier in the middle with a ladder up each face. */
function pier(c, ids) {
  const {x, z, half} = PIER, top = stationCeiling() - 3, floor = stationFloor();
  c.box(x - half, floor + 1, z - half, x + half, top, z + half, ids.brickDark);
  for (const l of pierLadders()) c.box(l.x, floor + 1, l.z, l.x, top, l.z, ids[`ladder_${l.face}`]);
}

/** Pure function. The pier's ladders: {x, z, face} (face: the way the ladder points, away from the pier). @example pierLadders()[0] // {x: 103, z: 0, face: "w"} */
export function pierLadders() {
  const {x, z, half} = PIER;
  return [{x: x - half - 1, z, face: "w"}, {x: x + half + 1, z, face: "e"}, {x, z: z - half - 1, face: "n"}, {x, z: z + half + 1, face: "s"}];
}

/** Command. A catwalk level: the ring round the pier, the bridges west (and east), rails, lamps on posts. The ladder cells stay open. */
function catwalk(c, k, ids) {
  const F = FLOORS[k], b = bridgeOf(k), {x, z, half} = PIER, ring = half + 1, holes = pierLadders();
  c.box(x - ring, F, z - ring, x + ring, F, z + ring, ids.grating);
  for (const h of holes) c.set(h.x, F, h.z, ids[`ladder_${h.face}`]); // the ladders pass through the ring
  c.box(x - half, F, z - half, x + half, F, z + half, ids.brickDark);
  c.box(b.x0, F, -BRIDGE_HALF, x - ring - 1, F, BRIDGE_HALF, ids.grating);
  c.box(b.x0, F + 1, -BRIDGE_HALF - 1, x - ring - 1, F + 1, -BRIDGE_HALF - 1, ids.railX); c.box(b.x0, F + 1, BRIDGE_HALF + 1, x - ring - 1, F + 1, BRIDGE_HALF + 1, ids.railX);
  if (b.x1 > x + ring) {
    c.box(x + ring + 1, F, -BRIDGE_HALF, b.x1, F, BRIDGE_HALF, ids.grating);
    const railsEnd = k === OVER_PIT ? RAILS_END : b.x1;
    for (const zz of [-BRIDGE_HALF - 1, BRIDGE_HALF + 1]) c.box(x + ring + 1, F + 1, zz, railsEnd, F + 1, zz, ids.railX);
    if (k === OVER_PIT) c.box(END_X, F - 3, 0, END_X, F - 1, 0, ids.chain); // a cut cable hanging from the end
    if (k === PLATFORM) { c.box(b.x1 - 3, F, -3, b.x1, F, 3, ids.grating); c.box(b.x1 - 1, F + 1, -1, b.x1, F + 1, 1, ids.plate); }
  }
  for (let xx = b.x0 + 6; xx < Math.min(b.x1, x - ring - 1); xx += 12) { c.box(xx, F + 1, BRIDGE_HALF + 1, xx, F + 2, BRIDGE_HALF + 1, ids.post); c.set(xx, F + 3, BRIDGE_HALF + 1, ids.sodium); }
}

/** Command. Lamps hung from the ceiling on chains above the floor, over the transformers. */
function lamps(c, ids) {
  const top = stationCeiling() - 2, hang = 14;
  for (const x of [92, 116]) for (const z of [-21, 21]) {
    c.box(x - 1, top - hang, z - 1, x + 1, top - hang, z + 1, ids.sodium);
    c.box(x, top - hang + 1, z, x, top, z, ids.chain);
  }
}
