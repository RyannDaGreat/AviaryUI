/**
 * The Pipe Well: a shaft 22 x 22 blocks inside, from a sump of black water to the roof, through every deck. A grating landing three blocks wide
 * runs round the inside of its wall at every storey, with a doorway to the deck in the middle of each side; eight ladders go from the sump's
 * landing to the top, big rusted pipes stand in the corners and smaller ones along the walls, pipes cross the void, sodium lamps hang on the walls.
 * Behind the south wall at the sump is the freight lift's bay (a plain wall with lift doors until the level it leads to exists).
 * Every function is a Command (writes through the column).
 */
import {
  WELL, SUMP, WELL_RING, LIFT_BAY, FLOORS, ROOF, STOREYS, STOREY_COUNT, roll, clearance,
} from "./terrain.js";
import {B} from "../../frame.js";
import {partsOf} from "../../../multiblock/define.js";

/** The well's inside: x and z ranges (inclusive). */
const IN = {x0: WELL.x0 + 1, x1: WELL.x1 - 1, z0: WELL.z0 + 1, z1: WELL.z1 - 1};
/** Width and height of a doorway in the wall at each storey (the doorway is centred on the side). */
const DOOR_HALF = 1, DOOR_HEIGHT = 3;
/** Width (blocks) of the big corner pipes. */
const CORNER = 2;
/** Offsets from the middle of a side where the thin wall pipes stand, and the ladders (distance from the middle; one each side). */
const PIPE_AT = [-8, -3, 3, 8], LADDER_AT = [-5, 5];
/** Rows between a floor and the sodium lamp on the wall, and which storeys carry lamps (every LAMP_EVERY). */
const LAMP_ROWS = 3, LAMP_EVERY = 2;
/** Share of the storeys that have a pipe across the void, and how far under the ceiling it runs. */
const CROSS_SHARE = 0.4, CROSS_UNDER = 3;
/** Rows above the sump landing where its lamps hang. */
const SUMP_LAMP = 3;

/**
 * Pure function. The ladders of the well: {x, z, face} with `face` the way the ladder points (away from the wall behind it); two on each wall.
 *
 * @example wellLadders().length // 8
 * @example wellLadders()[0] // {x: -5, z: -11, face: "s"}
 */
export function wellLadders() {
  const mx = Math.round((IN.x0 + IN.x1) / 2), mz = Math.round((IN.z0 + IN.z1) / 2);
  return [
    ...LADDER_AT.map(d => ({x: mx + d, z: IN.z0, face: "s"})), ...LADDER_AT.map(d => ({x: mx + d, z: IN.z1, face: "n"})),
    ...LADDER_AT.map(d => ({x: IN.x0, z: mz + d, face: "e"})), ...LADDER_AT.map(d => ({x: IN.x1, z: mz + d, face: "w"})),
  ];
}

/**
 * Pure function. How far a cell inside the well is from the nearest wall (0 at the wall).
 *
 * @example wallDistance(-11, 0) // 0
 * @example wallDistance(0, 0) // 10
 */
export const wallDistance = (x, z) => Math.min(x - IN.x0, IN.x1 - x, z - IN.z0, IN.z1 - z);

/** Query. The block ids the well uses. */
function wellIds() {
  const keys = {
    conc: "lvl_conc", dark: "lvl_conc_dark", plate: "iron_plate", grating: "iron_grating", pipe: "lvl_pipe_rust", thin: "lim_pipe_y", pipeX: "lim_pipe_x", pipeZ: "lim_pipe_z", sodium: "lvl_sodium",
    water: "water_8", exitX: "lim_exit_sign_x", exitZ: "lim_exit_sign_z", stripe: "lvl_pillar_stripe", elevator: "lim_elevator_n", call: "lim_call_n", portal: "lvl_portal", fluoroDim: "lim_fluoro_dim",
    ladder_n: "ladder_n", ladder_e: "ladder_e", ladder_s: "ladder_s", ladder_w: "ladder_w",
  };
  return Object.fromEntries(Object.entries(keys).map(([name, key]) => [name, B(key)]));
}
let cachedIds = null;

/** Command. Draws the well, its sump and the lift bay into a column. `stacksOpen` says whether the lift's door leads anywhere (a portal instead of a wall). */
export function drawWell(c, seed, stacksOpen) {
  const ids = (cachedIds ??= wellIds());
  carve(c, ids);
  for (let k = 0; k < STOREY_COUNT; k++) storey(c, seed, k, ids);
  sump(c, ids);
  ladders(c, ids);
  liftBay(c, ids, stacksOpen);
}

/** Command. Clears the shaft, builds the wall ring, the pool and the cap. */
function carve(c, ids) {
  const top = ROOF - 2, land = SUMP.landing;
  c.box(WELL.x0, land + 1, WELL.z0, WELL.x1, top, WELL.z1, 0);
  c.box(WELL.x0, SUMP.floor + 1, WELL.z0, WELL.x1, land, WELL.z1, ids.dark);
  c.box(IN.x0 + WELL_RING, SUMP.floor + 1, IN.z0 + WELL_RING, IN.x1 - WELL_RING, land, IN.z1 - WELL_RING, 0);
  c.box(IN.x0 + WELL_RING, SUMP.floor + 1, IN.z0 + WELL_RING, IN.x1 - WELL_RING, SUMP.water, IN.z1 - WELL_RING, ids.water);
  c.box(WELL.x0, 1, WELL.z0, WELL.x1, top, WELL.z0, ids.conc); c.box(WELL.x0, 1, WELL.z1, WELL.x1, top, WELL.z1, ids.conc);
  c.box(WELL.x0, 1, WELL.z0, WELL.x0, top, WELL.z1, ids.conc); c.box(WELL.x1, 1, WELL.z0, WELL.x1, top, WELL.z1, ids.conc);
  c.box(WELL.x0, ROOF - 1, WELL.z0, WELL.x1, ROOF, WELL.z1, ids.dark);
  c.box(-2, top, -2, 1, top, 1, ids.sodium); // a great lamp in the cap
  for (const [x, z] of corners()) c.box(x, land + 1, z, x, top - 1, z, ids.pipe);
}

/** Pure function. The cells of the four big corner pipes. @example corners().length // 16 */
const corners = () => {
  const out = [];
  for (const x of [IN.x0, IN.x1 - CORNER + 1]) for (const z of [IN.z0, IN.z1 - CORNER + 1]) for (let i = 0; i < CORNER; i++) for (let j = 0; j < CORNER; j++) out.push([x + i, z + j]);
  return out;
};

/** Command. One storey of the well: the grating landing ring, the doorways, the wall pipes, a lamp, a pipe across the void. */
function storey(c, seed, k, ids) {
  const F = FLOORS[k], ring = WELL_RING - 1;
  c.box(IN.x0, F, IN.z0, IN.x1, F, IN.z0 + ring, ids.grating); c.box(IN.x0, F, IN.z1 - ring, IN.x1, F, IN.z1, ids.grating);
  c.box(IN.x0, F, IN.z0 + WELL_RING, IN.x0 + ring, F, IN.z1 - WELL_RING, ids.grating); c.box(IN.x1 - ring, F, IN.z0 + WELL_RING, IN.x1, F, IN.z1 - WELL_RING, ids.grating);
  const mx = Math.round((IN.x0 + IN.x1) / 2), mz = Math.round((IN.z0 + IN.z1) / 2);
  c.box(mx - DOOR_HALF, F + 1, WELL.z0, mx + DOOR_HALF, F + DOOR_HEIGHT, WELL.z0, 0); c.box(mx - DOOR_HALF, F + 1, WELL.z1, mx + DOOR_HALF, F + DOOR_HEIGHT, WELL.z1, 0);
  c.box(WELL.x0, F + 1, mz - DOOR_HALF, WELL.x0, F + DOOR_HEIGHT, mz + DOOR_HALF, 0); c.box(WELL.x1, F + 1, mz - DOOR_HALF, WELL.x1, F + DOOR_HEIGHT, mz + DOOR_HALF, 0);
  const sign = F + DOOR_HEIGHT + 1;
  c.set(mx, sign, IN.z0, ids.exitX); c.set(mx, sign, IN.z1, ids.exitX); c.set(IN.x0, sign, mz, ids.exitZ); c.set(IN.x1, sign, mz, ids.exitZ);
  for (const d of PIPE_AT) for (const [x, z] of [[mx + d, IN.z0], [mx + d, IN.z1], [IN.x0, mz + d], [IN.x1, mz + d]]) c.box(x, F, z, x, FLOORS[k + 1] - 2, z, ids.thin);
  if (k % LAMP_EVERY === 0) { // one sodium lamp on each wall, set into the wall
    const y = F + Math.min(LAMP_ROWS, clearance(k)), d = k % (2 * LAMP_EVERY) === 0 ? -4 : 4;
    c.set(mx + d, y, WELL.z0, ids.sodium); c.set(mx + d, y, WELL.z1, ids.sodium); c.set(WELL.x0, y, mz + d, ids.sodium); c.set(WELL.x1, y, mz + d, ids.sodium);
  }
  if (roll(seed, k + 900, 0, 0) < CROSS_SHARE) { // a pipe across the whole void, at the height just under the ceiling
    const y = FLOORS[k + 1] - CROSS_UNDER, at = Math.floor(roll(seed, k + 950, 0, 0) * (IN.x1 - IN.x0 - 2 * WELL_RING)) + IN.x0 + WELL_RING;
    if (roll(seed, k + 960, 0, 0) < 0.5) c.box(IN.x0, y, at, IN.x1, y, at, ids.pipeX); else c.box(at, y, IN.z0, at, y, IN.z1, ids.pipeZ);
  }
}

/** Command. The sump: the grating landing ring over the solid foundation, hazard stripes at its edge, lamps on the walls. */
function sump(c, ids) {
  const y = SUMP.landing, ring = WELL_RING - 1, d = SUMP_LAMP + y;
  c.box(IN.x0, y, IN.z0, IN.x1, y, IN.z0 + ring, ids.grating); c.box(IN.x0, y, IN.z1 - ring, IN.x1, y, IN.z1, ids.grating);
  c.box(IN.x0, y, IN.z0 + WELL_RING, IN.x0 + ring, y, IN.z1 - WELL_RING, ids.grating); c.box(IN.x1 - ring, y, IN.z0 + WELL_RING, IN.x1, y, IN.z1 - WELL_RING, ids.grating);
  for (const x of [-4, 4]) { c.set(x, d, WELL.z0, ids.sodium); c.set(x, d, WELL.z1, ids.sodium); }
  for (const z of [-4, 4]) { c.set(WELL.x0, d, z, ids.sodium); c.set(WELL.x1, d, z, ids.sodium); }
  c.box(IN.x0 + WELL_RING, y, IN.z0 + WELL_RING - 1, IN.x1 - WELL_RING, y, IN.z0 + WELL_RING - 1, ids.stripe); // a stripe at the edge of the pool
}

/** Command. The ladders, from just above the sump landing to just under the roof; they pass through the landings' grating (they replace it). */
function ladders(c, ids) {
  for (const l of wellLadders()) c.box(l.x, SUMP.landing + 1, l.z, l.x, ROOF - 3, l.z, ids[`ladder_${l.face}`]);
}

/** Command. The freight lift's bay behind the south wall at the sump: steel walls, a door to the landing, lift doors in the back wall (a portal when the level exists). */
function liftBay(c, ids, stacksOpen) {
  const b = LIFT_BAY, y0 = SUMP.landing + 1, y1 = y0 + b.rows - 1;
  c.box(b.x0 - 1, SUMP.landing, WELL.z1, b.x1 + 1, y1 + 1, b.z1 + 1, ids.plate);
  c.box(b.x0, y0, b.z0, b.x1, y1, b.z1, 0);
  for (const [px, py, pz, id] of partsOf("door_iron", 0, y0, WELL.z1, 0)) c.set(px, py, pz, id); // the door fills the two cells it stands in
  c.box(-1, y0, b.z1 + 1, 1, y0 + 1, b.z1 + 1, stacksOpen ? ids.portal : ids.elevator);
  c.set(2, y0 + 1, b.z1 + 1, ids.call);
  c.box(b.x0, y0 - 1, b.z0, b.x1, y0 - 1, b.z1, ids.plate);
  c.set(0, y1 + 1, (b.z0 + b.z1) >> 1, ids.fluoroDim);
  c.box(b.x0, y0 - 1, b.z1 - 1, b.x1, y0 - 1, b.z1, ids.stripe);
}
