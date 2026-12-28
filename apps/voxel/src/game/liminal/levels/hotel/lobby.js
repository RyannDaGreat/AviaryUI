/**
 * The lobby: a marble hall two storeys tall south of the atrium. A red runner from the arch to a brass door that does not open onto anything,
 * marble columns, three chandeliers, a reception desk, sofas and potted palms, a mezzanine gallery along the north wall with a stair at each end,
 * a bank of elevators in the west wall (one car open, its back wall the way to the Yellow Rooms), and a staff door in the same wall that leads down
 * to the boiler rooms by a service stair. Every function is a Command (world coordinates, absolute y).
 */
import {B, frame} from "../../frame.js";
import {LOBBY, LOBBY_Y, STOREY, BOILER, floorY} from "./plan.js";
import {drawTower} from "./tower.js";
import {chandelier, checker} from "./kit.js";

/** Rows of the lobby (open) and the ceiling slab's y; the mezzanine's floor y. */
const FLOOR = LOBBY_Y, CEILING = floorY(2) - 1, MEZZ = floorY(1);
/** Interior x and z ranges. */
const X = [LOBBY.rect[0] + 1, LOBBY.rect[2] - 1], Z = [LOBBY.rect[1] + 1, LOBBY.rect[3] - 1];
/** The runner's half width (blocks either side of x = 0), the arch's z (the lobby's north wall). */
const RUNNER_HALF = 2;
/** Columns: x offsets (mirrored) and z positions. */
const COLUMN_X = [8, 18], COLUMN_Z = [30, 40, 50, 60];
/** The elevator bank in the west wall: the wall's x, the car doors' z (west to east pitch), the open car's index, the doors' rows and the bank's solid block. */
export const BANK = {wallX: LOBBY.rect[0], zs: [30, 36, 42, 48], open: 1, rows: 3, depth: 4, block: {x0: -34, x1: -27, z0: 27, z1: 51}};
/** The open car: its interior x range, z range (two wide), and its rows. */
export const CAR = {x: [BANK.wallX - 3, BANK.wallX - 1], z: [BANK.zs[BANK.open], BANK.zs[BANK.open] + 1], rows: 4};
/** The service stair: the tower's west column and entry row, its door in the lobby's west wall (z), and the lobby-side passage. */
export const SERVICE = {x: -33, z0: 56, doorZ: 56};
/** The mezzanine gallery's depth (z from the north wall) and the stairs' x (west column of each). */
const GALLERY_DEPTH = 4, STAIR_X = [X[0], X[1] - 1];
/** Rows of the chandeliers. */
const CHANDELIERS = [[0, 32], [0, 44], [0, 56]];
/** The reception desk: x range and z. */
const DESK = {x: [-13, -6], z: 56};

/** Command. The lobby inside the column. @param {object} c - the column */
export function drawLobby(c) {
  const [bx0, bz0, bx1, bz1] = [BANK.block.x0, LOBBY.rect[1], LOBBY.rect[2], LOBBY.rect[3]];
  if (!c.hits(bx0 - 2, bz0, bx1, bz1 + 4)) return;
  const W = frame(c, [0, 0, 0, 0], 0), dark = B("lvl_hotel_dark"), wall = B("lvl_damask_red"), wood = B("lvl_mahogany"), brass = B("brass_plate");
  c.box(LOBBY.rect[0], FLOOR, bz0, bx1, CEILING, bz1, dark);
  c.box(BANK.block.x0, FLOOR, BANK.block.z0, BANK.block.x1, CEILING, BANK.block.z1, dark);
  c.box(X[0], FLOOR + 1, Z[0], X[1], CEILING - 1, Z[1], 0);
  checker(c, [X[0], Z[0], X[1], Z[1]], FLOOR, B("marble"), B("marble_dark"), 2);
  c.box(-RUNNER_HALF, FLOOR, Z[0], RUNNER_HALF, FLOOR, Z[1], B("lvl_carpet_red"));
  c.disc(0, 44, 8, FLOOR, FLOOR, B("lvl_carpet_red")); c.ring(0, 44, 7, 8, FLOOR, FLOOR, brass);
  for (const [x0, x1, z0, z1] of [[X[0] - 1, X[0] - 1, Z[0], Z[1]], [X[1] + 1, X[1] + 1, Z[0], Z[1]], [X[0], X[1], Z[1] + 1, Z[1] + 1]]) { // walls
    c.box(x0, FLOOR + 1, z0, x1, FLOOR + 4, z1, wood); c.box(x0, FLOOR + 5, z0, x1, CEILING - 3, z1, wall);
    c.box(x0, CEILING - 2, z0, x1, CEILING - 2, z1, brass); c.box(x0, CEILING - 1, z0, x1, CEILING - 1, z1, B("lvl_coffer"));
  }
  c.box(X[0], CEILING - 1, Z[0], X[1], CEILING - 1, Z[1], B("lvl_coffer"));
  for (let z = Z[0] + 3; z < Z[1]; z += 6) c.box(X[0], CEILING - 1, z, X[1], CEILING - 1, z, brass);
  columns(c, W);
  for (const [cx, cz] of CHANDELIERS) chandelier(c, W, cx, cz, CEILING, {drop: 7, rings: [[4, 6, 5], [8, 10, 3]]});
  elevators(c, W);
  frontDoor(c, W);
  reception(c, W);
  seating(c, W);
  mezzanine(c);
  service(c, W);
}

/** Command. Marble columns with potted palms and a warm lamp on the wall behind. */
function columns(c, W) {
  const pillar = B("pillar_star_marble");
  for (const sx of [-1, 1]) for (const x of COLUMN_X) for (const z of COLUMN_Z) {
    c.box(sx * x, FLOOR + 1, z, sx * x, CEILING - 1, z, pillar);
    W.furn("plant_palm", sx * x + 1, FLOOR + 1, z, 0);
  }
}

/** Command. The brass front door in the south wall (a pair of doors with glass above, and nothing behind them), and the sconces round the walls. */
function frontDoor(c, W) {
  const z = Z[1] + 1, brass = B("brass_plate"), none = B("lim_void");
  c.box(-3, FLOOR + 1, z, 2, FLOOR + 6, z, brass);
  c.box(-1, FLOOR + 1, z, 0, FLOOR + 5, z, 0); c.box(-1, FLOOR + 1, z + 1, 0, FLOOR + 6, z + 1, none); // the door cannot open onto anything
  W.door("door_brass", -1, FLOOR + 1, z, 0);
  c.box(-1, FLOOR + 3, z, 0, FLOOR + 5, z, B("glass_amber"));
  for (const x of [-12, 12, -20, 20]) W.furn("lamp_sconce", x, FLOOR + 4, Z[1], 0);
  for (const z2 of [34, 54]) { W.furn("lamp_sconce", X[1], FLOOR + 4, z2, 3); }
}

/** Command. The elevator bank in the west wall: closed doors, call buttons, and one open car whose back wall is a portal. */
function elevators(c, W) {
  const {wallX, zs, open, rows} = BANK, brass = B("brass_plate"), gold = B("gold_plate");
  zs.forEach((z, i) => {
    if (i === open) return;
    c.box(wallX, FLOOR + 1, z, wallX, FLOOR + rows, z + 1, W.face("lim_elevator", 1));
    W.set(wallX, FLOOR + 2, z + 2, W.face("lim_call", 1));
  });
  for (const z of zs) { c.box(wallX, FLOOR + rows + 1, z - 1, wallX, FLOOR + rows + 1, z + 2, brass); c.box(wallX, FLOOR + 1, z - 1, wallX, FLOOR + rows, z - 1, brass); }
  const [x0, x1] = CAR.x, [z0, z1] = CAR.z, y1 = FLOOR + CAR.rows;
  c.box(x0 - 1, FLOOR, z0 - 1, wallX, y1 + 1, z1 + 1, gold);
  c.box(x0, FLOOR + 1, z0, wallX, y1, z1, 0); // the car, open to the lobby through the wall
  c.box(x0, FLOOR, z0, x1, FLOOR, z1, B("marble"));
  c.box(x0 - 1, FLOOR + 1, z0, x0 - 1, FLOOR + 2, z1, B("lvl_portal")); // the back of the car
  W.set(x1 - 1, y1, (z0 + z1) >> 1, B("lvl_hotel_lamp"));
  c.box(wallX, FLOOR + rows + 1, z0, wallX, FLOOR + rows + 1, z1, brass);
}

/** Command. A reception desk with a lamp, a bell and a wall of pigeonholes behind it. */
function reception(c, W) {
  const [x0, x1] = DESK.x, z = DESK.z;
  for (let x = x0; x <= x1; x++) { W.furn("counter_oak", x, FLOOR + 1, z, 0); W.furn("bookcase_oak", x, FLOOR + 1, z + 7, 0); W.furn("bookcase_oak", x, FLOOR + 2, z + 7, 0); }
  W.furn("lamp_desk", x0 + 1, FLOOR + 2, z, 0); W.furn("lamp_desk", x1 - 1, FLOOR + 2, z, 0); W.furn("candle_holder", (x0 + x1) >> 1, FLOOR + 2, z, 0);
  W.furn("chair_office_red", x0 + 3, FLOOR + 1, z + 2, 0);
}

/** Command. Sofas and armchairs in groups round low tables, rugs under them, along both side walls. */
function seating(c, W) {
  for (const [x, z, f] of [[X[1] - 3, 28, 3], [X[1] - 3, 50, 3], [X[0] + 3, 62, 1], [X[0] + 3, 25, 1]]) {
    const back = f === 3 ? 1 : -1;
    W.furn("rug_persian", x + 2 * -back, FLOOR + 1, z, 0); W.furn("rug_persian", x + 2 * -back, FLOOR + 1, z + 1, 0);
    W.furn("sofa_red", x, FLOOR + 1, z, f); W.furn("sofa_red", x, FLOOR + 1, z + 1, f);
    W.furn("table_coffee_walnut", x + 2 * -back, FLOOR + 1, z, 0); W.furn("lamp_floor_brass", x, FLOOR + 1, z + 3, 0);
    W.furn("armchair_cream", x + 4 * -back, FLOOR + 1, z, f === 3 ? 1 : 3);
  }
}

/** Command. The mezzanine: a gallery along the north wall at the second storey's level, a rail, and a marble stair up to it at each end. */
function mezzanine(c) {
  const z0 = Z[0], z1 = Z[0] + GALLERY_DEPTH - 1, rail = B("lim_rail_x");
  c.box(X[0], MEZZ, z0, X[1], MEZZ, z1, B("marble")); c.box(-RUNNER_HALF, MEZZ, z0, RUNNER_HALF, MEZZ, z1, B("lvl_carpet_red"));
  c.box(X[0], MEZZ + 1, z1 + 1, X[1], MEZZ + 1, z1 + 1, rail);
  const stair = B("marble_stair_n");
  for (const x of STAIR_X) {
    for (let t = 0; t < STOREY; t++) c.box(x, FLOOR + 1 + t, z1 + STOREY - t, x + 1, FLOOR + 1 + t, z1 + STOREY - t, stair); // low end south, high end meets the gallery
    c.box(x, MEZZ + 1, z1 + 1, x + 1, MEZZ + 1, z1 + 1, 0); // no rail over the stair's head
    const side = x === STAIR_X[0] ? x + 2 : x - 1;
    c.box(side, FLOOR + 1, z1 + 1, side, MEZZ, z1 + STOREY, B("marble")); // a wall on the stair's open side
  }
}

/** Command. The staff door and the service stair behind it, down to the boiler rooms. */
function service(c, W) {
  const {x, z0, doorZ} = SERVICE, dark = B("lvl_hotel_dark"), top = FLOOR + STOREY;
  drawTower(c, {x, z0, y0: BOILER.floor, storeys: (FLOOR - BOILER.floor) / STOREY, block: "iron_plate", stair: "stone", wall: "slate_tile", walled: true});
  c.box(x - 1, FLOOR + 1, z0 - 1, x + 5, top, z0 + 6, dark); // the staff room over the stair
  c.box(x, FLOOR + 1, z0, x + 4, top - 1, z0 + 5, 0);
  c.box(x, FLOOR, z0, x + 4, FLOOR, z0, B("iron_plate"));
  c.box(x + 5, FLOOR, doorZ, X[0] - 1, FLOOR, doorZ, B("iron_plate"));
  c.box(x + 5, FLOOR + 1, doorZ, X[0] - 2, FLOOR + 3, doorZ, 0);
  c.set(x + 2, top - 1, z0 + 2, B("lvl_steam_lamp"));
  W.door("door_iron", X[0] - 1, FLOOR + 1, doorZ, 1);
  c.box(X[0] - 1, FLOOR + 4, doorZ - 1, X[0] - 1, FLOOR + 4, doorZ + 1, B("brass_plate"));
}
