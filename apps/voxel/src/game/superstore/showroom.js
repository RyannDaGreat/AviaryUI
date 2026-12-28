/**
 * The showroom storey of the Nookery: arrival hall, two one-way corridors marked with floor arrows, 28 furnished rooms that open on them, shortcut
 * doorways between the two room rows, and the cafe. Everything draws into the store frame (layout.js); the floor block of this storey is at y L + PLATE.
 */
import {blockId, put} from "../furniture/place.js";
import {drawRoom, ROOM_SETS} from "./rooms.js";
import {paletteAt} from "../furniture/sets.js";
import {subFrame} from "../structures/citybuildings.js";
import {ROWS, CORRIDORS, ROOM_COUNT, SHORTCUT_ROOMS, SHARED_WALL_V, HALL, CAFE, LANES, DEPTH, HALF, PLATE, roomU, roomOrigin} from "./layout.js";
import {rng} from "../noise.js";

/** Spacing of floor arrows along a corridor and in the hall. */
const ARROW_EVERY = 3;
/** Hall ceiling lights: columns (u) and spacing along v. */
const HALL_LIGHT_US = [-42, -38, -32, -29], HALL_LIGHT_EVERY = 5;
/** Shortcut doorway: width (u) and height. */
const DOOR_W = 3, DOOR_H = 3;
/** Cafe: counter column u, table columns, table rows start and pitch, count of table rows. */
const CAFE_COUNTER_U = 43, TABLE_US = [32, 37], TABLE_V0 = 4, TABLE_PITCH = 5, TABLE_ROWS = 6;
/** Showroom shop theme of each room set (the gnome in the room sells that department). */
const SHOP_OF_SET = {
  bedroomDouble: "nook_beds", bedroomSingles: "nook_beds", kidsRoom: "nook_green", nursery: "nook_beds", livingSofaOut: "nook_seating", livingTv: "nook_seating", lounge: "nook_lights",
  dining: "nook_tables", kitchen: "nook_kitchen", office: "nook_tables", bathroom: "nook_bath", studio: "nook_storage", entryHall: "nook_home", teenRoom: "nook_storage", greenRoom: "nook_green",
};
/** Share (percent) of rooms that have a gnome. */
const KEEPER_SHARE = 35;

/**
 * Pure function. The set of every room: names in a seeded shuffle of ROOM_SETS repeated, with `passage` at the shortcut rooms of rows R2 and R3.
 *
 * @param {() => number} rnd
 * @returns {Object<string, string[]>} set name per room index, by row id
 * @example Object.keys(roomPlan(() => 0.5)) // ["R1", "R2", "R3", "R4"]
 */
export function roomPlan(rnd) {
  const pool = [];
  while (pool.length < ROWS.length * ROOM_COUNT) pool.push(...ROOM_SETS);
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  const plan = {};
  ROWS.forEach((row, r) => {
    plan[row.id] = Array.from({length: ROOM_COUNT}, (_, k) => (row.id === "R2" || row.id === "R3") && SHORTCUT_ROOMS.includes(k) ? "passage" : pool[r * ROOM_COUNT + k]);
  });
  return plan;
}

/** Command. Floor arrow at store-local (u, v) pointing toward local facing `lf` (0 -v, 1 +u, 2 +v, 3 -u). */
const arrow = (f, L, u, v, lf) => put(f, u, L + PLATE + 1, v, "floor_arrow", lf);

/** Command. The arrival hall: where the escalator lands, benches, plants, a guide desk, arrows leading to corridor C1 and back from C2 to the down lane. */
export function drawHall(f, L) {
  const Y = L + PLATE + 1;
  f.fill(HALL.u0, L + PLATE, 1, HALL.u1, L + PLATE, DEPTH - 1, blockId("chalk_brick"));
  f.fill(-36, L + PLATE, 19, -33, L + PLATE, 20, blockId("plaster_orange"));
  // the up lane arrives at v = 19: arrows go east then north to the corridor
  for (let u = LANES.up + 1; u <= -31; u += ARROW_EVERY) arrow(f, L, u, 20, 1);
  for (let v = 18; v >= 11; v -= ARROW_EVERY) arrow(f, L, -30, v, 0);
  arrow(f, L, -30, CORRIDORS.C1.v0 + 1, 1);
  // back from the second corridor to the down lane
  for (let u = -30; u >= LANES.down; u -= ARROW_EVERY) arrow(f, L, u, CORRIDORS.C2.v0 + 1, 3);
  for (let v = CORRIDORS.C2.v0 - 1; v >= 21; v -= ARROW_EVERY) arrow(f, L, LANES.down, v, 0);
  for (const [u, v, k] of [[-44, 2, "plant_palm"], [-44, 34, "plant_monstera"], [-44, 14, "plant_ficus"], [-44, 24, "plant_bamboo"], [-29, 34, "plant_ficus_white"], [-29, 2, "plant_palm"]]) put(f, u, Y, v, k);
  put(f, -42, Y, 15, "bench_cushion", 1); put(f, -42, Y, 16, "bench_cushion", 1); put(f, -42, Y, 22, "bench_oak", 1); put(f, -42, Y, 23, "bench_oak", 1);
  put(f, -40, Y, 4, "rug_stripe"); for (let u = -43; u <= -37; u++) put(f, u, Y, 3, "table_console", 0);
  for (let u = -43; u <= -37; u += 2) put(f, u, Y + 1, 3, "lamp_table_coral");
  for (const u of HALL_LIGHT_US) for (let v = 5; v <= 30; v += HALL_LIGHT_EVERY) f.set(u, L + PLATE + 5, v, blockId("lumen"));
  f.spawn("gnome", -41, Y, 19, {shop: "nook_home"}) ;
}

/** Command. The two corridors: floor with a guide line of arrows, hanging lights. Corridor C1 leads east, C2 west. */
export function drawCorridors(f, L) {
  const Y = L + PLATE + 1, floor = blockId("polished"), line = blockId("plaster_orange");
  for (const c of Object.values(CORRIDORS)) {
    f.fill(roomU(0) - 1, L + PLATE, c.v0, roomU(ROOM_COUNT - 1) + 8, L + PLATE, c.v1, floor);
    const mid = (c.v0 + c.v1) >> 1;
    f.fill(roomU(0) - 1, L + PLATE, mid, roomU(ROOM_COUNT - 1) + 8, L + PLATE, mid, line);
    f.fill(roomU(0) - 1, Y, c.v0, roomU(ROOM_COUNT - 1) + 8, Y + 4, c.v1, 0);
    for (let u = roomU(0) + 1; u <= roomU(ROOM_COUNT - 1) + 6; u += ARROW_EVERY) arrow(f, L, u, mid, c.dir);
    for (let u = roomU(0) + 3; u <= roomU(ROOM_COUNT - 1) + 6; u += 8) f.set(u, L + PLATE + 5, mid, blockId("lumen"));
  }
  // the ends of the corridors run into the hall and the cafe: arrows across the cafe from C1 to C2
  const mid1 = (CORRIDORS.C1.v0 + CORRIDORS.C1.v1) >> 1, mid2 = (CORRIDORS.C2.v0 + CORRIDORS.C2.v1) >> 1;
  for (let u = roomU(ROOM_COUNT - 1) + 9; u <= CAFE[0] + 2; u += ARROW_EVERY) arrow(f, L, u, mid1, 1);
  for (let v = mid1; v <= mid2; v += ARROW_EVERY) arrow(f, L, CAFE[0] + 3, v, 2);
  for (let u = CAFE[0] + 2; u >= roomU(ROOM_COUNT - 1) + 9; u -= ARROW_EVERY) arrow(f, L, u, mid2, 3);
}

/**
 * Command. One showroom room, with the shared back wall's doorway when it is a shortcut room.
 *
 * @param {object} f - store frame
 * @param {object} row - an entry of ROWS
 * @param {number} k - room index in the row
 * @param {string} set - room set name (rooms.js)
 * @param {number} seed - uint32 for the palette and the random choices
 */
export function drawShowroomRoom(b, f, L, row, k, set, seed) {
  const [ou, ov] = roomOrigin(row, k), rf = subFrame(b, f, ou, ov, row.turns), rnd = rng(seed);
  drawRoom(rf, L + PLATE, {set, palette: paletteAt(seed >>> 4), rnd, wall: row.outer ? "plaster_teal" : undefined, shared: !row.outer});
  if (set === "passage") {
    const u = roomU(k) + 3;
    f.fill(u - (DOOR_W >> 1), L + PLATE + 1, SHARED_WALL_V, u + (DOOR_W >> 1), L + PLATE + DOOR_H, SHARED_WALL_V, 0);
  } else if (rnd() * 100 < KEEPER_SHARE) rf.spawn("gnome", 0, L + PLATE + 1, 1, {shop: SHOP_OF_SET[set]});
}

/** Command. The cafe: a counter along the east side with coffee machines and a gnome, round tables with four chairs each, plants, hanging lamps. */
export function drawCafe(f, L) {
  const Y = L + PLATE + 1, floor = blockId("oak_planks");
  f.fill(CAFE[0], L + PLATE, CAFE[1], CAFE[2], L + PLATE, CAFE[3], floor);
  f.fill(CAFE[0], Y, CAFE[1], CAFE[2], Y + 4, CAFE[3], 0);
  for (let v = 14; v <= 22; v++) {
    put(f, CAFE_COUNTER_U, Y, v, v % 2 ? "counter_teal" : "counter_white", 3);
    if (v % 3 === 0) put(f, CAFE_COUNTER_U, Y + 1, v, "coffee_machine", 3);
    else if (v % 3 === 1) put(f, CAFE_COUNTER_U, Y + 1, v, "lamp_table_coral", 3);
    put(f, CAFE_COUNTER_U - 1, Y, v, "stool_bar_steel");
    put(f, CAFE_COUNTER_U + 1, Y, v, v % 4 === 0 ? "fridge" : "trash_bin", 3);
  }
  f.spawn("gnome", CAFE_COUNTER_U + 2, Y, 17, {shop: "nook_cafe"});
  f.spawn("gnome", CAFE_COUNTER_U + 2, Y, 20, {shop: "nook_cafe"});
  TABLE_US.forEach((tu, c) => { for (let r = 0; r < TABLE_ROWS; r++) {
    const tv = TABLE_V0 + r * TABLE_PITCH + (c % 2 ? 2 : 0);
    if (tv > DEPTH - 4) continue;
    put(f, tu, Y, tv, r % 2 ? "table_round_white" : "table_round_oak");
    put(f, tu - 1, Y, tv, "chair_oak", 1); put(f, tu + 1, Y, tv, "chair_oak", 3); put(f, tu, Y, tv - 1, "chair_white", 2); put(f, tu, Y, tv + 1, "chair_white", 0);
    put(f, tu, Y + 1, tv, "lamp_table_white");
    put(f, tu, Y + 4, tv, "lamp_paper_ball");
  } });
  for (const [u, v, k] of [[30, 2, "plant_palm"], [30, 33, "plant_monstera"], [44, 2, "plant_ficus"], [44, 33, "plant_bamboo"], [30, 17, "plant_fern"], [44, 10, "plant_palm"], [44, 27, "plant_ficus_white"]]) put(f, u, Y, v, k);
  for (let v = 4; v <= 32; v += 6) put(f, HALF - 1, Y + 2, v + 1, "curtain_white", 3);
}
