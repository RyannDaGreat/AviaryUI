/**
 * The boiler rooms under the lobby: one tall iron hall of tanks, brass pipes and grating walks in pale steam light, reached from the lobby by
 * the staff stair (lobby.js). A service door in the south wall leads to the Stacks once that level exists (spots.js STACKS_DOOR_TO); until then it
 * is a plain steel wall. Every function is a Command (world coordinates, absolute y).
 */
import {B, frame} from "../../frame.js";
import {BOILER} from "./plan.js";
import {ringPoints} from "./kit.js";
import {STACKS_DOOR_TO} from "./spots.js";

/** Interior x and z ranges, floor y and the first solid row of the ceiling mass. */
const X = [BOILER.rect[0] + 1, BOILER.rect[2] - 1], Z = [BOILER.rect[1] + 1, BOILER.rect[3] - 1], FLOOR = BOILER.floor, CEILING = BOILER.top - 7;
/** Tanks: centres [x, z], radius and height; the bands round them every BAND blocks. */
const TANKS = [[-14, 36], [14, 36], [-14, 54], [14, 54]], TANK_R = 5, TANK_H = 19, BAND = 6;
/** The grating walk: its y, its width, and the lines it runs along (x for the walks along z, z for the walks along x). */
const WALK_Y = FLOOR + 12, WALK_W = 3, WALK_X = [-24, 23], WALK_Z = [28, 62], LADDER_Z = 33;
/** Spacing of pipe columns and of steam lamps along the walls. */
const PIPE_PITCH = 9, LAMP_PITCH = 8, HANG_X = [-20, 0, 20];
/** Heights (above the floor) of the lamps on the side walls: eye level and the grating walk. */
const WALL_LAMP_ROWS = [4, 14];
/** The service door in the south wall: x range, rows, and how far the passage runs beyond the wall (when it leads on). */
export const SERVICE_DOOR = {x: [-1, 0], rows: 3, reach: 3};

/** Command. The boiler hall inside the column. @param {object} c - the column */
export function drawBoiler(c) {
  const [x0, z0, x1, z1] = BOILER.rect;
  if (!c.hits(x0, z0, x1, z1 + SERVICE_DOOR.reach + 2)) return;
  const W = frame(c, [0, 0, 0, 0], 0), dark = B("lvl_hotel_dark"), iron = B("iron_plate");
  c.box(x0, 1, z0, x1, BOILER.top, z1, dark);
  c.box(SERVICE_DOOR.x[0] - 2, FLOOR, z1, SERVICE_DOOR.x[1] + 2, FLOOR + SERVICE_DOOR.rows + 2, z1 + SERVICE_DOOR.reach + 2, dark); // the solid round the service door's passage
  c.box(X[0], FLOOR + 1, Z[0], X[1], CEILING - 1, Z[1], 0);
  c.box(X[0], FLOOR, Z[0], X[1], FLOOR, Z[1], B("slate_tile"));
  for (const [ax, az, bx, bz] of [[X[0] - 1, Z[0], X[0] - 1, Z[1]], [X[1] + 1, Z[0], X[1] + 1, Z[1]], [X[0], Z[1] + 1, X[1], Z[1] + 1], [X[0], Z[0] - 1, X[1], Z[0] - 1]]) c.box(ax, FLOOR + 1, az, bx, CEILING - 1, bz, iron);
  tanks(c);
  walks(c);
  pipes(c);
  lamps(c);
  serviceDoor(c, W);
}

/** Command. Four tanks of iron with brass bands, each with a pipe up through the ceiling mass's lowest row, and a steam vent beside it. */
function tanks(c) {
  const iron = B("iron_plate"), brass = B("brass_plate"), pipe = B("brass_pipe");
  for (const [x, z] of TANKS) {
    c.disc(x, z, TANK_R, FLOOR + 1, FLOOR + TANK_H, iron);
    for (let y = FLOOR + 3; y < FLOOR + TANK_H; y += BAND) c.ring(x, z, TANK_R, TANK_R + 0.9, y, y, brass);
    c.box(x, FLOOR + TANK_H + 1, z, x, CEILING - 1, z, pipe);
    c.set(x + TANK_R + 2, FLOOR + 1, z, B("steam_vent"));
  }
}

/** Command. Two grating walks along the hall at WALK_Y, joined at the ends, with rails, and a ladder up to each. */
function walks(c) {
  const grate = B("iron_grating"), rail = [B("lim_rail_x"), B("lim_rail_z")], half = WALK_W >> 1;
  for (const x of WALK_X) { c.box(x - half, WALK_Y, WALK_Z[0], x + half, WALK_Y, WALK_Z[1], grate); c.box(x - half - 1, WALK_Y + 1, WALK_Z[0], x - half - 1, WALK_Y + 1, WALK_Z[1], rail[1]); c.box(x + half + 1, WALK_Y + 1, WALK_Z[0], x + half + 1, WALK_Y + 1, WALK_Z[1], rail[1]); }
  for (const z of WALK_Z) c.box(WALK_X[0], WALK_Y, z - half, WALK_X[1], WALK_Y, z + half, grate);
  const ladder = B("ladder_s"), pipe = B("brass_pipe"); // a ladder up a pipe, through a hole in the grating
  for (const x of WALK_X) {
    c.set(x, WALK_Y, LADDER_Z, 0);
    c.box(x, FLOOR + 1, LADDER_Z - 1, x, WALK_Y + 3, LADDER_Z - 1, pipe);
    c.box(x, FLOOR + 1, LADDER_Z, x, WALK_Y + 1, LADDER_Z, ladder);
  }
}

/** Command. Pipe columns standing between the tanks and along the walls, with a pressure dial on every other one. */
function pipes(c) {
  const pipe = B("brass_pipe"), dial = B("steam_dial_2");
  let n = 0;
  for (let x = X[0] + 3; x <= X[1] - 3; x += PIPE_PITCH) for (const z of [Z[0] + 1, Z[1] - 1]) {
    c.box(x, FLOOR + 1, z, x, CEILING - 1, z, pipe);
    if (n++ % 2) c.set(x, FLOOR + 3, z === Z[0] + 1 ? z + 1 : z - 1, dial);
  }
  for (let z = Z[0] + 5; z <= Z[1] - 5; z += PIPE_PITCH) c.box(X[0], CEILING - 3, z, X[1], CEILING - 3, z, pipe);
}

/**
 * Command. Pale steam lamps: low ones on the floor and on the side walls (the light reaches about 12 blocks, the hall is 23 tall, so
 * lamps only at the ceiling leave the floor black), rows along the aisles, and some over the tanks and the walks.
 */
function lamps(c) {
  const lamp = B("lvl_steam_lamp");
  for (let z = Z[0] + 4; z <= Z[1] - 3; z += LAMP_PITCH) for (const x of [X[0], X[1]]) for (const dy of WALL_LAMP_ROWS) c.set(x, FLOOR + dy, z, lamp);
  for (const [x, z] of TANKS) for (const [lx, lz] of ringPoints(x, z, TANK_R + 3, 4)) { c.set(lx, FLOOR + TANK_H + 1, lz, lamp); c.set(lx, FLOOR + 1, lz, lamp); }
  for (const x of HANG_X) for (let z = Z[0] + 4; z <= Z[1] - 3; z += LAMP_PITCH) { c.set(x, FLOOR + 1, z, lamp); c.set(x, CEILING - 2, z, lamp); } // aisle floor lamps and rows under the pipes
}

/** Command. The service door in the south wall: a steel door, and either a passage to the Stacks or a plain wall. */
function serviceDoor(c, W) {
  const [xa, xb] = SERVICE_DOOR.x, z = Z[1] + 1, rows = SERVICE_DOOR.rows, iron = B("iron_plate");
  c.box(xa - 1, FLOOR + 1, z, xb + 1, FLOOR + rows + 1, z, B("brass_plate"));
  if (!STACKS_DOOR_TO) { c.box(xa, FLOOR + 1, z, xb, FLOOR + rows, z, iron); return; }
  c.box(xa, FLOOR + 1, z, xb, FLOOR + rows, z + SERVICE_DOOR.reach, 0);
  c.box(xa, FLOOR + 1, z + SERVICE_DOOR.reach + 1, xb, FLOOR + rows - 1, z + SERVICE_DOOR.reach + 1, B("lvl_portal"));
  W.door("door_iron", xa, FLOOR + 1, z, 0);
}
