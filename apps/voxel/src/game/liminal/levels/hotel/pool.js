/**
 * The pool deck: one tall hall of white tile under a glass roof, over the north wing's third and fourth storeys. A long pool sunk into the
 * floor, loungers round it, plants, a row of lamps, and a diving board on a tall tower. Drawn in the north wing's frame (u across, v out from
 * the atrium). Every function is a Command.
 */
import {B} from "../../frame.js";
import {floorY, STOREY} from "./plan.js";

/** Margin of the hall inside the wing (walls), the pool's rectangle [u0, v0, u1, v1] and the deck trim round it. */
const MARGIN = 1, POOL = {u0: 14, v0: 16, u1: 46, v1: 32};
/** Pool depth: the basin floor is this far under the deck's top (the plenum row over the corridor below is the only solid there). */
const DEPTH = 2;
/** Diving tower: its footprint centre u, its first v, its size, and the board's length. The platform stands this many blocks over the deck. */
const TOWER = {u: 30, v: 42, size: 3, height: 8, board: 14};
/** Spacing of the roof ribs, of the lamps and of the loungers along the pool. */
const RIB = 4, LAMP_PITCH = 10, LOUNGER_PITCH = 4;
/** Where the loungers stand (v) either side of the pool. */
const LOUNGER_ROWS = [POOL.v0 - 4, POOL.v1 + 4];

/**
 * Command. The pool hall of the north wing: carves the hall over storeys `[first, last]`, tiles it, roofs it in glass and furnishes it.
 *
 * @param {object} L - the wing's frame
 * @param {number[]} storeys - [first, last] storey of the hall
 */
export function drawPool(L, storeys) {
  const y = floorY(storeys[0]), roof = floorY(storeys[1] + 1), w = L.W - 1 - MARGIN, d = L.D - 1 - MARGIN;
  L.box(MARGIN, y + 1, MARGIN, w, roof - 1, d, 0);
  L.box(MARGIN, y, MARGIN, w, y, d, B("tile_white"));
  for (const [u, v] of [[MARGIN, MARGIN], [w, MARGIN], [MARGIN, d], [w, d]]) L.box(u, y + 1, v, u, roof - 1, v, B("pillar_star_marble"));
  L.box(0, y + 1, 0, 0, roof - 1, L.D - 1, B("lim_pool_tile")); L.box(L.W - 1, y + 1, 0, L.W - 1, roof - 1, L.D - 1, B("lim_pool_tile"));
  L.box(0, y + 1, L.D - 1, L.W - 1, roof - 1, L.D - 1, B("lim_pool_tile"));
  L.box(MARGIN, y + 1, 0, w, y + 1, 0, B("lim_pool_trim"));
  roofOver(L, roof, w, d);
  pool(L, y);
  loungers(L, y);
  tower(L, y);
  lamps(L, roof, w, d);
}

/** Command. The glass roof with brass ribs. */
function roofOver(L, y, w, d) {
  L.box(MARGIN, y, MARGIN, w, y, d, B("glass"));
  for (let u = MARGIN; u <= w; u += RIB) L.box(u, y, MARGIN, u, y, d, B("brass_plate"));
  for (let v = MARGIN; v <= d; v += RIB) L.box(MARGIN, y, v, w, y, v, B("brass_plate"));
}

/** Command. The basin: trim all round, a blue-striped floor and still water to the deck's edge. */
function pool(L, y) {
  const {u0, v0, u1, v1} = POOL;
  L.box(u0 - 1, y, v0 - 1, u1 + 1, y, v1 + 1, B("lim_pool_trim"));
  L.box(u0, y - DEPTH, v0, u1, y, v1, 0);
  L.box(u0, y - DEPTH, v0, u1, y - DEPTH, v1, B("lim_pool_tile"));
  L.box(u0, y - DEPTH + 1, v0, u1, y, v1, B("water_8"));
  L.box(u0, y - DEPTH, v0 + 7, u1, y - DEPTH, v0 + 8, B("lim_pool_trim"));
}

/** Command. Loungers (cushioned benches) in two rows, with a plant between every few. */
function loungers(L, y) {
  for (const v of LOUNGER_ROWS) for (let u = POOL.u0 + 1; u < POOL.u1; u += LOUNGER_PITCH) {
    L.furn("bench_cushion", u, y + 1, v, v < POOL.v0 ? 2 : 0);
    if ((u - POOL.u0) % (LOUNGER_PITCH * 3) === 1) L.furn("plant_palm", u + 2, y + 1, v, 0);
  }
}

/** Command. The diving tower: a tiled stack, a platform, a ladder up its far side, and a long board out over the water. */
function tower(L, y) {
  const {u, v, size, height, board} = TOWER, h = size >> 1;
  L.box(u - h, y + 1, v, u + h, y + height - 1, v + size - 1, B("tile_white"));
  L.box(u - h, y + height, v, u + h, y + height, v + size - 1, B("oak_planks"));
  for (let k = 1; k <= height; k++) L.set(u, y + k, v + size, L.face("ladder", 2));
  L.box(u, y + height, v - board, u, y + height, v - 1, B("oak_planks"));
  L.box(u - 1, y + height + 1, v + size - 1, u + 1, y + height + 1, v + size - 1, B("lim_rail_x"));
}

/** Command. Warm lamps hung on chains from the roof, in rows over the deck. */
function lamps(L, roof, w, d) {
  const drop = STOREY;
  for (let u = MARGIN + LAMP_PITCH / 2; u < w; u += LAMP_PITCH) for (let v = MARGIN + LAMP_PITCH / 2; v < d; v += LAMP_PITCH) {
    L.box(u, roof - drop, v, u, roof - 1, v, B("chain"));
    L.furn("lamp_pendant_brass", u, roof - drop - 1, v, 0);
  }
}
