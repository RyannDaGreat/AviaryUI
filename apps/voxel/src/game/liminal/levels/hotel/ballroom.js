/**
 * The ballroom: a parquet hall east of the atrium, two storeys tall, with a balcony along every wall, doors on the other three sides (most open
 * onto a closet or a wall), red curtains, rows of enormous chandeliers, and one small round table in the middle with a card game laid out and left.
 * Every function is a Command (world coordinates, absolute y).
 */
import {B, frame} from "../../frame.js";
import {BALLROOM, SHELL, LOBBY, LOBBY_Y, STOREY, floorY, roll} from "./plan.js";
import {chandelier, checker} from "./kit.js";

const FLOOR = LOBBY_Y, CEILING = floorY(2) - 1, BALCONY = floorY(1);
/** Interior x and z ranges: the walls are WALL thick (closets are cut into them); the west wall is the atrium's shell. */
const WALL = 4, X = [SHELL + 1, BALLROOM.rect[2] - WALL], Z = [BALLROOM.rect[1] + WALL, BALLROOM.rect[3] - WALL];
/** Balcony depth, and door pitch along a wall. */
const BALCONY_DEPTH = 4, DOOR_PITCH = 8;
/** The dance floor: a centred square of dark parquet with a ring, and the table at its middle. */
const CENTRE = [(X[0] + X[1]) >> 1, (Z[0] + Z[1]) >> 1], DANCE_HALF = 12;
/** Chandeliers: x and z grids. */
const CHANDELIER_X = [34, 48, 62, 76], CHANDELIER_Z = [-18, -4, 10];
/** Share of doors that open onto a closet (the rest are shut walls). */
const CLOSET_SHARE = 0.35, CLOSET_DEPTH = 2;
/** The stair up to the east balcony: its x (two wide) and the z of its low end. It climbs north, one storey, and the east balcony starts where it ends. */
const STAIR = {x: X[1] - BALCONY_DEPTH + 1, z: Z[1] - BALCONY_DEPTH};
/** The passage from the ballroom's south-west corner into the lobby: x range. */
const LOBBY_DOOR_X = [LOBBY.rect[2] - 3, LOBBY.rect[2] - 1];
/** Facings of a door in each wall, and the direction a closet goes behind it. */
const WALLS = {north: {f: 2, dir: [0, -1]}, south: {f: 0, dir: [0, 1]}, east: {f: 3, dir: [1, 0]}};

/**
 * Command. The ballroom inside the column.
 *
 * @param {object} c - the column
 * @param {number} seed - integer seed
 */
export function drawBallroom(c, seed) {
  const [wx0, wz0, wx1, wz1] = BALLROOM.rect;
  if (!c.hits(wx0, wz0, wx1, wz1)) return;
  const W = frame(c, [0, 0, 0, 0], 0), wall = B("lvl_damask_red"), wood = B("lvl_mahogany"), brass = B("brass_plate"), coffer = B("lvl_coffer");
  c.box(wx0, FLOOR, wz0, wx1, CEILING, wz1, B("lvl_hotel_dark"));
  c.box(X[0], FLOOR + 1, Z[0], X[1], CEILING - 1, Z[1], 0);
  c.box(X[0], FLOOR, Z[0], X[1], FLOOR, Z[1], B("parquet_oak"));
  c.box(X[0], CEILING, Z[0], X[1], CEILING, Z[1], coffer);
  parquet(c);
  for (const [x0, z0, x1, z1] of [[X[0] - 1, Z[0], X[0] - 1, Z[1]], [X[1] + 1, Z[0], X[1] + 1, Z[1]], [X[0], Z[0] - 1, X[1], Z[0] - 1], [X[0], Z[1] + 1, X[1], Z[1] + 1]]) {
    c.box(x0, FLOOR + 1, z0, x1, FLOOR + 4, z1, wood); c.box(x0, FLOOR + 5, z0, x1, CEILING - 3, z1, wall);
    c.box(x0, CEILING - 2, z0, x1, CEILING - 2, z1, brass); c.box(x0, CEILING - 1, z0, x1, CEILING - 1, z1, coffer);
  }
  c.box(LOBBY_DOOR_X[0], FLOOR + 1, Z[1] + 1, LOBBY_DOOR_X[1], FLOOR + 3, Z[1] + 1, 0); // into the lobby
  balconies(c);
  doors(c, W, seed);
  for (const x of CHANDELIER_X) for (const z of CHANDELIER_Z) chandelier(c, W, x, z, CEILING, {drop: 8, rings: [[3, 6, 6], [6, 10, 4]]});
  table(c, W);
}

/** Command. A dance floor in two parquets, a dark ring round it and a dark border along the walls. */
function parquet(c) {
  const [cx, cz] = CENTRE;
  checker(c, [cx - DANCE_HALF, cz - DANCE_HALF, cx + DANCE_HALF, cz + DANCE_HALF], FLOOR, B("parquet_dark"), B("parquet_oak"), 2);
  c.ring(cx, cz, DANCE_HALF + 2, DANCE_HALF + 3, FLOOR, FLOOR, B("parquet_dark"));
  for (const [x0, z0, x1, z1] of [[X[0], Z[0], X[1], Z[0]], [X[0], Z[1], X[1], Z[1]], [X[0], Z[0], X[0], Z[1]], [X[1], Z[0], X[1], Z[1]]]) c.box(x0, FLOOR, z0, x1, FLOOR, z1, B("parquet_dark"));
}

/** Command. A balcony round the walls at the second storey's level with a rail on its edge, and the stair up to the east one. */
function balconies(c) {
  const d = BALCONY_DEPTH, marble = B("marble"), railX = B("lim_rail_x"), railZ = B("lim_rail_z"), eastEnd = STAIR.z - STOREY;
  c.box(X[0], BALCONY, Z[0], X[1], BALCONY, Z[0] + d - 1, marble); c.box(X[0], BALCONY + 1, Z[0] + d, X[1], BALCONY + 1, Z[0] + d, railX);
  c.box(X[0], BALCONY, Z[1] - d + 1, X[1], BALCONY, Z[1], marble); c.box(X[0], BALCONY + 1, Z[1] - d, X[1], BALCONY + 1, Z[1] - d, railX);
  c.box(X[0], BALCONY, Z[0], X[0] + d - 1, BALCONY, Z[1], marble); c.box(X[0] + d, BALCONY + 1, Z[0], X[0] + d, BALCONY + 1, Z[1], railZ);
  c.box(X[1] - d + 1, BALCONY, Z[0], X[1], BALCONY, eastEnd, marble); c.box(X[1] - d, BALCONY + 1, Z[0], X[1] - d, BALCONY + 1, eastEnd, railZ);
  const stair = B("marble_stair_n");
  for (let t = 0; t < STOREY; t++) c.box(STAIR.x, FLOOR + 1 + t, STAIR.z - t, STAIR.x + 1, FLOOR + 1 + t, STAIR.z - t, stair);
  c.box(STAIR.x + 2, FLOOR + 1, STAIR.z - STOREY + 1, STAIR.x + 2, BALCONY, STAIR.z, marble); // a wall on the stair's far side
}

/** Command. One door in a wall at (x, z) with a closet behind it for some. @param {string} wall - a WALLS key */
function hang(c, W, seed, n, x, z, wall) {
  const {f, dir: [dx, dz]} = WALLS[wall];
  W.door("door_oak", x, FLOOR + 1, z, f);
  c.set(x, FLOOR + 3, z, B("brass_plate"));
  if (roll(seed, n, 7, 1) < CLOSET_SHARE) c.box(x + dx, FLOOR + 1, z + dz, x + dx * CLOSET_DEPTH, FLOOR + 3, z + dz * CLOSET_DEPTH, 0);
}

/** Command. Doors every few blocks on the north, south and east walls, curtains between them. */
function doors(c, W, seed) {
  const curtain = B("curtain_red");
  let n = 0;
  for (let x = X[0] + 6; x < X[1] - 3; x += DOOR_PITCH) {
    hang(c, W, seed, n++, x, Z[0] - 1, "north"); hang(c, W, seed, n++, x, Z[1] + 1, "south");
    for (const dx of [-3, 3]) for (const h of [2, 3, 4]) { c.set(x + dx, FLOOR + h, Z[0] - 1, curtain); c.set(x + dx, FLOOR + h, Z[1] + 1, curtain); }
  }
  for (let z = Z[0] + 6; z < Z[1] - 3; z += DOOR_PITCH) {
    hang(c, W, seed, n++, X[1] + 1, z, "east");
    for (const dz of [-3, 3]) for (const h of [2, 3, 4]) c.set(X[1] + 1, FLOOR + h, z + dz, curtain);
  }
}

/** Command. One small round table in the middle of the floor, a chair pulled out, candles, and a card game left unfinished. */
function table(c, W) {
  const [cx, cz] = CENTRE;
  W.furn("table_round_oak", cx, FLOOR + 1, cz, 0);
  c.set(cx, FLOOR + 2, cz, B("lvl_cardgame"));
  W.furn("candle_holder", cx, FLOOR + 3, cz, 0);
  W.furn("chair_cushion_red", cx - 1, FLOOR + 1, cz, 1);
  W.furn("chair_cushion_red", cx + 2, FLOOR + 1, cz + 1, 0);
}
