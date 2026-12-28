/**
 * The corridor wings that leave the atrium on its four sides. A wing is a solid mass of dark plaster with, on every storey it has, a corridor
 * carved out of it (carpet runner, panelled walls, a coffered ceiling, sconces and pendant lamps) with a numbered door every few blocks. Most
 * doors open onto a wall; a few open onto a bedroom or a bathroom. The west wing ends in an elevator shaft you can walk into. The north wing,
 * from the third storey, is the pool deck (pool.js).
 *
 * Drawn in the wing's own frame (frame.js): u across, v out from the atrium's shell. Every function is a Command.
 */
import {B, frame} from "../../frame.js";
import {WING_D, WINGS, WING_STOREYS, POOL_STOREYS, CORRIDOR_ROWS, CORRIDOR_HALF, ROOM_V0, ROOM_PITCH, ROOM_INNER, ROOMS, SHAFT, floorY, paletteOf, roomKind} from "./plan.js";
import {drawPool} from "./pool.js";

/** The corridor ends this many blocks before the wing's far end; the cornice row sits over the open rows. */
const END = WING_D - 6;
/** Where the shaft's doors and interior are: the wall row v, and the interior's first v and depth. */
const SHAFT_V = END + 1, SHAFT_DEPTH = 3;
/** Distance of pendant lamps along the corridor. */
const PENDANT_PITCH = 12;
/** Depth of a room (u), from the corridor wall's far side. */
const ROOM_DEPTH = 6;
/** The rows over the carpet a bedroom's window fills, and the one row of the view that is a dark wall between two lit windows. */
const WINDOW_ROWS = [2, 3, 4], DARK_ROW = 3;
/** Rows of an elevator door (the last is the open-top piece). */
const DOOR_RAILS = 3;

/**
 * Command. One wing inside the column.
 *
 * @param {object} c - the column
 * @param {number} seed - integer seed
 * @param {string} side - "north" | "south" | "west" | "east"
 */
export function drawWing(c, seed, side) {
  const {rect, rot} = WINGS[side];
  if (!c.hits(...rect)) return;
  const L = frame(c, rect, rot), [kLo, kHi] = WING_STOREYS[side], pool = side === "north";
  const yLo = side === "west" ? SHAFT.pit - 1 : floorY(kLo), yHi = floorY((pool ? POOL_STOREYS[1] : kHi) + 1);
  L.box(0, yLo, 0, L.W - 1, yHi, L.D - 1, B("lvl_hotel_dark"));
  const sideId = Object.keys(WINGS).indexOf(side);
  for (let k = kLo; k <= kHi; k++) corridor(L, seed, sideId, k);
  if (pool) drawPool(L, POOL_STOREYS);
  if (side === "west") shaft(L, yHi);
}

/** Command. One storey's corridor with its doors, lamps and the rooms that are open. */
function corridor(L, seed, sideId, k) {
  const y = floorY(k), pal = paletteOf(k), cu = L.W >> 1, wall = B(pal.wall), wood = B("lvl_mahogany"), half = CORRIDOR_HALF;
  L.box(cu - half, y + 1, 0, cu + half, y + CORRIDOR_ROWS, END, 0);
  L.box(cu - half, y, 0, cu + half, y, END, B("parquet_dark"));
  L.box(cu - half + 1, y, 0, cu + half - 1, y, END, B(pal.carpet));
  for (const s of [-1, 1]) {
    const u = cu + s * (half + 1);
    L.box(u, y + 1, 0, u, y + 2, END, wood);
    L.box(u, y + 3, 0, u, y + CORRIDOR_ROWS, END, wall);
  }
  L.box(cu - half - 1, y + CORRIDOR_ROWS + 1, 0, cu + half + 1, y + CORRIDOR_ROWS + 1, END + 1, B("lvl_coffer"));
  L.box(cu - half - 1, y + 1, END + 1, cu + half + 1, y + CORRIDOR_ROWS, END + 1, wall);
  for (let v = ROOM_V0; v < END; v += PENDANT_PITCH) L.furn("lamp_pendant_brass", cu, y + CORRIDOR_ROWS, v + 1, 0);
  for (let i = 0; i < ROOMS; i++) {
    const v0 = ROOM_V0 + ROOM_PITCH * i, door = v0 + (ROOM_INNER >> 1), partition = v0 - 1;
    for (const s of [-1, 1]) {
      const u = cu + s * (half + 1), facing = s < 0 ? 1 : 3;
      L.door("door_oak", u, y + 1, door, facing);
      L.set(u, y + 3, door, B("brass_plate"));
      L.furn("lamp_sconce", u - s, y + 3, partition, facing);
      const kind = roomKind(seed, k, sideId, i * 2 + (s < 0 ? 0 : 1));
      if (kind) room(L, kind, s, cu, y, v0, pal);
    }
  }
}

/** Command. An open room behind a corridor door: a bedroom or a bathroom, one side of the corridor. `s` is -1 west of it, 1 east of it (in the wing's u). */
function room(L, kind, s, cu, y, v0, pal) {
  const near = cu + s * (CORRIDOR_HALF + 2), far = near + s * (ROOM_DEPTH - 1), back = far + s, wall = B(kind === "bathroom" ? "tile_white" : pal.wall);
  const lo = Math.min(near, far), hi = Math.max(near, far), facing = s < 0 ? 1 : 3, mid = v0 + (ROOM_INNER >> 1);
  L.box(lo, y + 1, v0, hi, y + CORRIDOR_ROWS, v0 + ROOM_INNER - 1, 0);
  L.box(lo, y, v0, hi, y, v0 + ROOM_INNER - 1, B(kind === "bathroom" ? "tile_checker" : pal.carpet));
  L.box(back, y + 1, v0, back, y + CORRIDOR_ROWS, v0 + ROOM_INNER - 1, wall);
  for (const v of [v0 - 1, v0 + ROOM_INNER]) L.box(lo, y + 1, v, hi, y + CORRIDOR_ROWS, v, wall);
  if (kind === "bedroom") {
    for (const h of WINDOW_ROWS) { L.set(far, y + h, mid, B("glass")); L.set(back, y + h, mid, B(h === DARK_ROW ? "lvl_hotel_dark" : "window_lit")); } // the pane, and behind it the lit front of a building across a street (the wing's outer face is the last cell: nothing could stand outside it)
    for (const v of [mid - 1, mid + 1]) for (const h of [2, 3, 4]) L.set(far, y + h, v, B("curtain_red"));
    L.furn("bed_double_red_head", far, y + 1, mid, facing === 1 ? 3 : 1);
    L.furn("bed_double_red_foot", far - s, y + 1, mid, facing === 1 ? 3 : 1);
    L.furn("table_side_oak", far, y + 1, mid - 2, facing); L.furn("lamp_table_white", far, y + 2, mid - 2, facing);
    L.furn("chair_cushion_red", near + s, y + 1, mid + 2, facing === 1 ? 3 : 1);
    L.furn("rug_persian", far - 2 * s, y + 1, mid, 0);
  } else {
    L.furn("bathtub_head", far, y + 1, v0 + ROOM_INNER - 1, facing === 1 ? 3 : 1); L.furn("bathtub_foot", far - s, y + 1, v0 + ROOM_INNER - 1, facing === 1 ? 3 : 1);
    L.furn("toilet", far, y + 1, v0, facing); L.furn("sink_bath", far - 2 * s, y + 1, v0, facing);
    L.set(near + s, y + 3, v0 + ROOM_INNER - 1, B("lvl_hotel_lamp"));
  }
}

/** Command. The elevator shaft past the west wing's end: doors on every storey that open onto nothing, a ladder, rails, a pit with water at the bottom. */
function shaft(L, yHi) {
  const cu = L.W >> 1, u0 = cu - 1, u1 = cu + 1, v0 = SHAFT_V + 1, v1 = SHAFT_V + SHAFT_DEPTH, {pit, water} = SHAFT;
  L.box(u0, pit + 1, v0, u1, yHi - 1, v1, 0);
  L.box(u0, pit, v0, u1, pit, v1, B("iron_plate"));
  L.box(u0, pit + 1, v0, u1, pit + water, v1, B("water_8"));
  const rail = B("elevator_rail"), ladder = L.face("ladder", 0);
  for (let y = pit + 1; y < yHi; y++) { L.set(u0, y, v1, rail); L.set(u1, y, v1, rail); L.set(cu, y, v1, ladder); }
  for (let k = WING_STOREYS.west[0]; k <= WING_STOREYS.west[1]; k++) {
    const y = floorY(k);
    for (let h = 1; h <= DOOR_RAILS; h++) for (let u = u0; u <= u1; u++) L.set(u, y + h, SHAFT_V, B(h === DOOR_RAILS ? "elevator_door_open_top" : "elevator_door_open"));
    L.box(u0, y, SHAFT_V, u1, y, SHAFT_V, B("iron_plate"));
  }
}
