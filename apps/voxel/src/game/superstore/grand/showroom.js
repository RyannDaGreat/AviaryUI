/**
 * The showroom storey of the grown Nookery: the arrival hall at the top of the escalators, a glass bridge over the atrium, four bands of room sets joined by four
 * one-way corridors, the west and east concourses where the route turns, a lighting department, two model apartments with working doors, the restaurant with its
 * kitchen, and the kitchens hall. Everything draws into the store frame (layout.js); the floor block of this storey is at y L + PL.
 *
 * The route (one way, marked by floor arrows): up the escalator, east along C0, south down the east concourse, west along C1, south down the west concourse,
 * east along C2, south, west along C3, then north up the west concourse to the down escalator. Shortcut doorways join the two rows that share a back wall.
 *
 * References (looked at before building): showroom floor plans of a big-box furniture store (a winding one-way path, room settings of 7 to 10 metres with an open
 * front, shortcuts between sections, a restaurant above the market with a long serving line, model flats with real doors, sofa and kitchen halls).
 */
import {blockId, put} from "../../furniture/place.js";
import {drawRoom} from "../rooms.js";
import {GRAND_ROOM_SETS} from "./sets.js";
import {paletteAt} from "../../furniture/sets.js";
import {subFrame} from "../../structures/citybuildings.js";
import {ID} from "../../blocks.js";
import {rng} from "../../noise.js";
import {inAtrium} from "./shell.js";
import {staff, shopper} from "./ground.js";
import {ROWS, BANDS, CORRIDORS, SHORTCUT_ROOMS, SHARED_WALLS, ROOM_COUNT, ROOM_D, HALF, DEPTH, PL, RF, WEST, EAST, ATRIUM, BRIDGE, FLIGHT, ROOMS_U1, ROOMS_WALL_E, roomU, roomRect, roomOrigin} from "./layout.js";

/** Spacing of floor arrows along the route. */
const ARROW_EVERY = 3;
/** Shortcut doorway: width (u) and height. */
const DOOR_W = 3, DOOR_H = 3;
/** Showroom shop theme of each room set (the gnome in the room sells that department). */
const SHOP_OF_SET = {
  bedroomDouble: "nook_beds", bedroomSingles: "nook_beds", kidsRoom: "nook_green", nursery: "nook_beds", livingSofaOut: "nook_seating", livingTv: "nook_seating", lounge: "nook_lights",
  dining: "nook_tables", kitchen: "nook_kitchen", office: "nook_tables", bathroom: "nook_bath", studio: "nook_storage", entryHall: "nook_home", teenRoom: "nook_storage", greenRoom: "nook_green",
  kitchenGalley: "nook_kitchen", kitchenCountry: "nook_kitchen", kitchenModern: "nook_kitchen", balcony: "nook_green", hallway: "nook_storage", laundry: "nook_bath", walkInWardrobe: "nook_storage",
  guestBed: "nook_beds", readingNook: "nook_lights", craftRoom: "nook_tables", gameRoom: "nook_seating", breakfastNook: "nook_tables", dorm: "nook_beds", bunkRoom: "nook_beds", pantry: "nook_home",
};
/** Share (percent) of rooms that have a gnome, and of rooms with a shopper. */
const KEEPER_SHARE = 35, SHOPPER_SHARE = 12;

/**
 * Pure function. The set of every room: names in a seeded shuffle of the sets repeated, with `passage` at the shortcut rooms of the rows that share a back wall.
 *
 * @param {() => number} rnd
 * @returns {Object<string, string[]>} set name per room index, by row id
 * @example Object.keys(roomPlan(() => 0.5)).length // 8
 * @example roomPlan(() => 0.5).A1[2] // "passage"
 */
export function roomPlan(rnd) {
  const pool = [];
  while (pool.length < ROWS.length * ROOM_COUNT) pool.push(...GRAND_ROOM_SETS);
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  const plan = {};
  ROWS.forEach((row, r) => {
    const shared = row.id[0] === "B" ? row.band < BANDS - 1 : row.band > 0;
    plan[row.id] = Array.from({length: ROOM_COUNT}, (_, k) => shared && SHORTCUT_ROOMS.includes(k) ? "passage" : pool[r * ROOM_COUNT + k]);
  });
  return plan;
}

/**
 * Pure function. Floor arrow cells along a polyline of [u, v] corners: [u, v, facing] every `every` cells, the facing being the direction of the segment
 * (0 north -v, 1 east +u, 2 south +v, 3 west -u). The first cell of every segment gets an arrow, so a turn shows.
 *
 * @example trailCells([[0, 0], [6, 0], [6, 4]], 3) // [[0, 0, 1], [3, 0, 1], [6, 0, 2], [6, 3, 2]]
 */
export function trailCells(points, every = ARROW_EVERY) {
  const out = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const [a, b] = [points[i], points[i + 1]], du = Math.sign(b[0] - a[0]), dv = Math.sign(b[1] - a[1]), lf = du > 0 ? 1 : du < 0 ? 3 : dv > 0 ? 2 : 0, n = Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]);
    for (let k = 0; k < n; k += every) out.push([a[0] + du * k, a[1] + dv * k, lf]);
  }
  return out;
}

/** The corridor middles (v), the turning columns of the two concourses, and the route as corners. */
const MIDS = CORRIDORS.map(c => (c.v0 + c.v1) >> 1), TURN_E = EAST.u0 + 2, TURN_W = -31, BACK_W = -29;
export const ROUTE = [
  [FLIGHT.up + 2, 18], [-30, 18], [-30, MIDS[0]], [TURN_E, MIDS[0]], [TURN_E, MIDS[1]], [TURN_W, MIDS[1]], [TURN_W, MIDS[2]], [TURN_E, MIDS[2]], [TURN_E, MIDS[3]], [BACK_W, MIDS[3]], [BACK_W, 20],
  [FLIGHT.down, 20], [FLIGHT.down, 17],
];

/** Command. Floor arrow at store-local (u, v) pointing toward local facing `lf`. */
const arrow = (f, L, u, v, lf) => put(f, u, L + PL + 1, v, "floor_arrow", lf);

/** Command. The route's arrows over the whole storey (one part, so every column draws its own arrows). */
export function drawRoute(f, L) { for (const [u, v, lf] of trailCells(ROUTE)) if (!inAtrium(u, v)) arrow(f, L, u, v, lf); }

/** Command. The arrival hall: where the escalators land: floor, a guide desk, a free coffee kiosk, benches, giant hanging plants, a wall of room-number boards, lights. */
export function drawArrival(f, L) {
  const Y = L + PL + 1;
  f.fill(WEST.u0, L + PL, 1, WEST.u1, L + PL, 19, blockId("chalk_brick"));
  f.fill(FLIGHT.up - 2, L + PL, FLIGHT.v0 + PL + 1, FLIGHT.down + 2, L + PL, FLIGHT.v0 + PL + 3, blockId("plaster_orange")); // the landing is orange
  for (const [u, v, k] of [[-82, 2, "plant_palm"], [-82, 18, "plant_monstera"], [-60, 2, "plant_ficus"], [-30, 2, "plant_palm"], [-30, 18, "plant_ficus_white"]]) put(f, u, Y, v, k);
  for (let u = -80; u <= -62; u += 6) { put(f, u, Y, 12, "bench_cushion", 0); put(f, u + 1, Y, 12, "bench_cushion", 0); put(f, u + 3, Y, 6, "plant_bamboo"); }
  for (let u = -74; u <= -68; u++) put(f, u, Y, 4, u % 2 ? "counter_teal" : "counter_white", 2); // guide desk
  put(f, -71, Y + 1, 4, "coffee_machine", 2); put(f, -74, Y + 1, 4, "clock_light", 2); put(f, -68, Y + 1, 4, "lamp_table_coral", 2);
  staff(f, L, -71, 2, "nook_home", "guide", PL + 1);
  for (let u = -58; u <= -50; u++) put(f, u, Y, 3, u % 2 ? "counter_coral" : "counter_white", 2); // the free coffee kiosk
  put(f, -56, Y + 1, 3, "coffee_machine", 2); put(f, -53, Y + 1, 3, "goods_mugs", 2);
  staff(f, L, -54, 1, "nook_cafe", "kiosk host", PL + 1);
  for (let u = -80; u <= -60; u += 4) f.set(u, L + RF - 1, 8, ID.lumen);
  for (let u = -80; u <= -30; u += 5) for (const v of [4, 14]) f.set(u, L + RF - 1, v, ID.lumen);
  for (let u = -46; u <= -32; u += 2) put(f, u, Y + 2, 1, `aisle_sign_${(u + 100) % 9 + 1}`, 2);
  shopper(f, L, -64, 9); shopper(f, L, -40, 12); f.spawn("gnome", -46, L + PL + 1, 14, {role: "shopper"});
}

/** Command. The glass bridge across the atrium: a deck, glass rails, lights under it, plants at both ends. It joins the arrival hall to the lighting department side. */
export function drawBridge(f, L) {
  const deck = blockId("polished"), glass = blockId("glass"), u0 = BRIDGE.u - (BRIDGE.w >> 1), u1 = BRIDGE.u + (BRIDGE.w >> 1);
  f.fill(u0, L + PL, ATRIUM.v0, u1, L + PL, ATRIUM.v1, deck);
  f.fill(u0, L + PL + 1, ATRIUM.v0, u0, L + PL + 2, ATRIUM.v1, glass); f.fill(u1, L + PL + 1, ATRIUM.v0, u1, L + PL + 2, ATRIUM.v1, glass);
  for (let v = ATRIUM.v0 + 2; v <= ATRIUM.v1 - 1; v += 4) f.set(BRIDGE.u, L + PL - 1, v, ID.lumen);
  put(f, BRIDGE.u, L + PL + 1, ATRIUM.v0 + 1, "plant_fern", 0);
}

/** Command. The lighting department: a hall of lamps on plinths, pendant lamps hung in rows from the ceiling, a lamp wall, a rug store of folded rugs, a keeper. */
export function drawLighting(f, L) {
  const Y = L + PL + 1, [u0, v0, u1, v1] = [-49, 21, -33, 45], lamps = ["lamp_table_blue", "lamp_table_white", "lamp_table_green", "lamp_table_coral", "lamp_desk", "lamp_sconce", "candle_holder", "lamp_paper_ball"];
  f.fill(u0, L + PL, v0, u1, L + PL, v1, blockId("polished"));
  for (let v = v0 + 1; v <= v1 - 2; v += 4) for (let u = u0 + 1; u <= u1 - 1; u += 3) {
    put(f, u, Y, v, "table_side_white"); put(f, u, Y + 1, v, lamps[((u + v) >> 1) & 7], 0);
    f.set(u, L + RF - 2, v, ID.lumen); put(f, u, L + RF - 3, v + 1, (u + v) & 1 ? "lamp_pendant_white" : "lamp_pendant_brass");
  }
  for (let v = v0 + 2; v <= v1 - 4; v += 3) { put(f, u1, Y, v, "shelf_cubes_white", 3); put(f, u1, Y + 1, v, lamps[v & 7], 3); put(f, u1, Y + 2, v, lamps[(v + 3) & 7], 3); }
  for (let u = u0 + 1; u <= u0 + 12; u += 3) put(f, u, Y, v1, ["rug_red", "rug_blue", "rug_green", "rug_persian", "rug_gray"][(u >> 1) & 3], 0);
  staff(f, L, u0 + 3, v1 - 2, "nook_lights", "lamp keeper", PL + 1);
  shopper(f, L, u0 + 7, v0 + 9);
}

/** Command. The concourse floors: the west one (u -31..-28) and the east one (u 54..59) with their lights, plants and benches. */
export function drawConcourses(f, L, west) {
  const Y = L + PL + 1, [u0, u1] = west ? [-31, -28] : [EAST.u0, EAST.u0 + 5], floor = blockId(west ? "chalk_brick" : "polished");
  f.fill(u0, L + PL, 19, u1, L + PL, 63, floor);
  for (let v = 22; v <= 61; v += 6) { f.set(u0 + 1, L + RF - 1, v, ID.lumen); if (v % 12 === 4) put(f, west ? u1 : u0, Y, v, v % 24 === 4 ? "plant_ficus" : "plant_palm"); }
  for (let v = 31; v <= 55; v += 12) put(f, west ? u0 : u1, Y, v, "bench_oak", west ? 1 : 3);
}

/** Command. The four corridors: floor with a guide line, hanging lights. */
export function drawCorridors(f, L) {
  const Y = L + PL + 1, floor = blockId("polished"), line = blockId("plaster_orange"), [x0, x1] = [roomU(0) - 1, ROOMS_U1 + 8];
  for (const c of CORRIDORS) {
    const mid = (c.v0 + c.v1) >> 1;
    f.fill(x0, L + PL, c.v0, x1, L + PL, c.v1, floor); f.fill(x0, L + PL, mid, x1, L + PL, mid, line);
    f.fill(x0, Y, c.v0, x1, Y + 4, c.v1, 0);
    for (let u = roomU(0) + 3; u <= ROOMS_U1; u += 8) f.set(u, L + RF - 1, mid, ID.lumen);
  }
}

/**
 * Command. One showroom room, with the shared back wall's doorway when it is a shortcut room.
 *
 * @param {object} b - column builder
 * @param {object} f - store frame
 * @param {object} row - an entry of ROWS
 * @param {number} k - room index in the row
 * @param {string} set - room set name (rooms.js)
 * @param {number} seed - uint32 for the palette and the random choices
 */
export function drawShowroomRoom(b, f, L, row, k, set, seed) {
  const [ou, ov] = roomOrigin(row, k), rf = subFrame(b, f, ou, ov, row.turns), rnd = rng(seed);
  drawRoom(rf, L + PL, {set, palette: paletteAt(seed >>> 4), rnd, wall: row.outer ? "plaster_teal" : undefined, shared: !row.outer});
  if (set === "passage") {
    const u = roomU(k) + 3, wall = row.turns === 2 ? row.v0 - ROOM_D : row.v0 + ROOM_D;
    f.fill(u - (DOOR_W >> 1), L + PL + 1, wall, u + (DOOR_W >> 1), L + PL + DOOR_H, wall, 0);
  } else if (rnd() * 100 < KEEPER_SHARE) rf.spawn("gnome", 0, L + PL + 1, 1, {shop: SHOP_OF_SET[set], role: "room guide"});
  else if (rnd() * 100 < SHOPPER_SHARE) rf.spawn("gnome", 3, L + PL + 1, 3, {role: "shopper"});
}

/* ---------------------------------------------------------------------------------------------------------- apartments */

/** Apartment interior: width (u) and depth (v) in blocks; the walls stand one cell outside. Rows of the plan (relative v): living 0..11, partition 12, rooms 13..23. */
const APT = {w: 24, d: 24, split: 12, bedWall: 13, bathWall: 19, doorY: 1};

/**
 * Command. A model apartment: an entry door in the north wall, an open-plan living room with a kitchen along the east wall, a partition with a bedroom door, a bathroom
 * door and a utility door, all real doors you can open. Written in store-local coordinates with (u0, v0) the interior's north-west cell.
 *
 * @param {object} f - store frame
 * @param {number} u0 - u of the first interior column
 * @param {number} v0 - v of the first interior row
 * @param {object} o - {pal: palette, mirror: put the bedroom on the east, door: u of the entry door relative to u0}
 */
export function drawApartment(f, L, u0, v0, {pal, mirror = false, door = 11}) {
  const Y = L + PL + 1, white = blockId("plaster_white"), wood = blockId("oak_planks"), tile = blockId("slate_tile"), top = Y + 4;
  const U = r => mirror ? u0 + APT.w - 1 - r : u0 + r, lf = d => mirror ? (d === 1 ? 3 : d === 3 ? 1 : d) : d, V = r => v0 + r;
  const fillRel = (ra, va, rb, vb, ya, yb, id) => f.fill(Math.min(U(ra), U(rb)), ya, V(va), Math.max(U(ra), U(rb)), yb, V(vb), id);
  const p = (ru, rv, key, d = 0, dy = 0) => put(f, U(ru), Y + dy, V(rv), key, lf(d));
  fillRel(0, 0, APT.w - 1, APT.split - 1, L + PL, L + PL, wood); // living floor
  fillRel(0, APT.split + 1, APT.bedWall - 1, APT.d - 1, L + PL, L + PL, blockId("fluff_white"));
  fillRel(APT.bedWall + 1, APT.split + 1, APT.bathWall - 1, APT.d - 1, L + PL, L + PL, tile);
  fillRel(APT.bathWall + 1, APT.split + 1, APT.w - 1, APT.d - 1, L + PL, L + PL, blockId("chalk_brick"));
  fillRel(-1, -1, APT.w, -1, Y, top, white); // north wall with the entry door
  fillRel(-1, -1, -1, APT.d, Y, top, white); fillRel(APT.w, -1, APT.w, APT.d, Y, top, white); // side walls (the building's own wall on one side)
  fillRel(-1, APT.split, APT.w, APT.split, Y, top, white); // partition
  fillRel(APT.bedWall, APT.split + 1, APT.bedWall, APT.d - 1, Y, top, white); fillRel(APT.bathWall, APT.split + 1, APT.bathWall, APT.d - 1, Y, top, white);
  for (const ru of [door, 5, 15, 21]) fillRel(ru, ru === door ? -1 : APT.split, ru, ru === door ? -1 : APT.split, Y, Y + 1, 0);
  f.mb("door_oak", U(door), Y, V(-1), 0); f.mb("door_oak", U(5), Y, V(APT.split), 0); f.mb("door_oak", U(15), Y, V(APT.split), 0); f.mb("door_oak", U(21), Y, V(APT.split), 0);
  for (let ru = 3; ru <= 20; ru += 6) f.set(U(ru), L + RF - 1, V(5), ID.lumen);
  for (const [ru, rv] of [[6, 18], [16, 18], [22, 18], [5, 7], [18, 7]]) f.set(U(ru), L + RF - 1, V(rv), ID.lumen);
  // entry
  p(door - 2, 1, "coat_rack"); p(door + 2, 1, "shoe_rack", 0); p(door + 3, 1, "umbrella_stand"); p(door, 2, "rug_stripe");
  p(door - 1, 0, "table_console", 2); p(door - 1, 0, "mirror", 2, 1); p(door - 1, 0, "lamp_table_white", 2, 1);
  // living room: TV wall on the west, sofa group, coffee table, bookcases, plants
  p(0, 5, "tv_unit_on", 1); p(0, 6, "tv_unit_on", 1); p(0, 5, "tv_wall", 1, 1);
  p(5, 4, `sofa_${pal.sofa}_end_l`, 3); p(5, 5, `sofa_${pal.sofa}_mid`, 3); p(5, 6, `sofa_${pal.sofa}_end_r`, 3);
  p(3, 5, "table_coffee_oak"); p(3, 3, `armchair_${pal.arm}`, 2); p(3, 8, `armchair_${pal.arm}`, 0);
  p(0, 1, "bookcase_oak", 1); p(0, 2, "bookcase_oak", 1); p(0, 10, "plant_monstera"); p(2, 10, "lamp_floor_brass"); p(7, 10, "plant_ficus");
  fillRel(1, 3, 6, 8, L + PL, L + PL, blockId("fluff_gray"));
  // dining and kitchen along the east wall
  p(10, 6, "table_dining_oak"); p(10, 7, "table_dining_oak"); p(9, 6, "chair_oak", 1); p(9, 7, "chair_oak", 1); p(11, 6, "chair_oak", 3); p(11, 7, "chair_oak", 3);
  for (let rv = 1; rv <= 10; rv++) p(APT.w - 1, rv, ["fridge", "counter_drawers_white", "sink_kitchen_white", "counter_white", "stove_lit", "counter_white", "counter_drawers_white", "counter_white", "washing_machine", "counter_white"][rv - 1], 3);
  p(APT.w - 1, 5, "range_hood", 3, 2); p(APT.w - 1, 3, "microwave", 3, 1); p(APT.w - 1, 4, "coffee_machine", 3, 1);
  p(10, 6, "goods_candles", 0, 1); p(20, 11, "plant_bush");
  // bedroom
  p(2, 15, "bed_double_blue_head", 2); p(2, 16, "bed_double_blue_foot", 2); p(3, 15, "bed_double_blue_head", 2); p(3, 16, "bed_double_blue_foot", 2);
  p(1, 14, "nightstand_oak", 2); p(1, 14, "lamp_table_coral", 2, 1); p(4, 14, "nightstand_oak", 2); p(4, 14, "lamp_table_blue", 2, 1);
  p(11, 14, "wardrobe_oak", 3); p(11, 15, "wardrobe_oak", 3); p(11, 21, "dresser_oak", 3); p(11, 21, "mirror_standing", 3, 1); p(1, 22, "plant_orchid"); p(8, 22, "trunk", 0);
  fillRel(1, 14, 7, 20, L + PL, L + PL, blockId("fluff_white"));
  // bathroom
  p(14, 16, "bathtub_head", 1); p(15, 16, "bathtub_foot", 1); p(16, 16, "bathtub_foot", 1); p(14, 20, "sink_bath", 0); p(14, 20, "mirror", 0, 1); p(14, 22, "toilet", 0); p(17, 22, "towel_rail_teal", 3, 1); p(17, 20, "plant_fern");
  // utility
  p(20, 14, "washing_machine", 0); p(21, 14, "laundry_basket", 0); p(22, 14, "shelf_cubes_white", 0); p(23, 20, "trash_bin", 3); p(21, 22, "stool_step");
}

/** Command. The two model apartments (the second is the mirror, with another palette) in the south of the west spine. */
export function drawApartments(f, L, seed) {
  const gray = {sofa: "gray", arm: "teal"}, warm = {sofa: "cream", arm: "yellow"};
  drawApartment(f, L, -83, 48, {pal: gray});
  drawApartment(f, L, -58, 48, {pal: warm, mirror: true, door: 12});
  f.fill(-83, L + PL + 5, 72, -34, L + PL + 5, 72, blockId("plaster_teal"));
  for (const u of [-80, -76, -72, -62, -54, -48, -42, -36]) for (const y of [2, 3]) f.set(u, L + PL + y, DEPTH, blockId("glass_tower")); // windows to the back
  f.spawn("gnome", -72, L + PL + 1, 50, {shop: "nook_home", role: "flat guide"});
}

/* ---------------------------------------------------------------------------------------------------------- east spine */

/** Restaurant: kitchen box u 62..82, v 2..17 with a serving line along its south wall (v 19), seating hall v 22..35. */
const REST = {u0: 60, u1: HALF - 1, kitchen: [62, 2, HALF - 2, 17], line: 20, hall: [60, 21, HALF - 1, 36]};

/** Command. The restaurant kitchen: a hot line of stoves with hoods, prep counters, ovens, fridges, sinks and a gnome crew, a door in, a hatch to the serving line. */
export function drawKitchenBox(f, L) {
  const [u0, v0, u1, v1] = REST.kitchen, Y = L + PL + 1, white = blockId("plaster_white"), tile = blockId("slate_tile");
  f.fill(u0 - 1, L + PL, v0 - 1, u1 + 1, L + PL, v1 + 2, tile);
  f.fill(u0 - 1, Y, v1 + 2, u1 + 1, Y + 4, v1 + 2, white); f.fill(u0 - 1, Y, v0 - 1, u0 - 1, Y + 4, v1 + 2, white);
  f.fill(u0 - 1, Y + 1, v1 + 2, u1 + 1, Y + 2, v1 + 2, blockId("glass")); // pass-through windows to the serving line
  for (const u of [u0 + 3, u0 + 11]) f.fill(u, Y, v1 + 2, u, Y + 2, v1 + 2, 0); // two hatches
  f.fill(u0 - 1, Y, v1 + 1, u0 - 1, Y + 1, v1 + 1, 0); f.mb("door_glass_wood", u0 - 1, Y, v1 + 1, 1);
  for (let u = u0 + 1; u <= u1 - 1; u++) {
    put(f, u, Y, v0, ["fridge", "counter_drawers_white", "stove_lit", "stove_lit", "counter_white", "stove_lit", "stove_lit", "counter_white", "sink_kitchen_white", "counter_white", "fridge_black"][(u - u0) % 11], 2);
    if ((u - u0) % 11 === 2 || (u - u0) % 11 === 3 || (u - u0) % 11 === 5 || (u - u0) % 11 === 6) put(f, u, Y + 2, v0, "range_hood", 2);
    put(f, u, Y, v1, u % 3 === 0 ? "counter_drawers_white" : "counter_white", 0);
  }
  for (let u = u0 + 3; u <= u1 - 3; u += 4) { put(f, u, Y, v0 + 6, "kitchen_island"); put(f, u + 1, Y, v0 + 6, "kitchen_island"); put(f, u, Y + 1, v0 + 6, "goods_pans", 0); }
  put(f, u1, Y, v0 + 4, "washing_machine", 3); put(f, u1, Y, v0 + 8, "trash_bin", 3); put(f, u1, Y, v0 + 10, "fridge", 3);
  for (let u = u0 + 2; u <= u1 - 2; u += 5) { f.set(u, L + RF - 1, v0 + 2, ID.lumen); f.set(u, L + RF - 1, v0 + 8, ID.lumen); }
  for (const u of [u0 + 4, u0 + 9, u0 + 14]) staff(f, L, u, v0 + 3, "nook_cafe", "cook", PL + 1);
  staff(f, L, u0 + 7, v1 - 1, "nook_cafe", "dishwasher", PL + 1);
}

/** Command. The serving line and the seating hall: a long counter with trays and food, a cash desk, the queue rail, tables for four and six with high chairs, condiment stands, plants. */
export function drawRestaurantHall(f, L) {
  const Y = L + PL + 1, [u0, v0, u1, v1] = REST.hall, wood = blockId("oak_planks");
  f.fill(u0, L + PL, REST.line, u1, L + PL, v1, wood);
  f.fill(REST.u0, L + PL, REST.line, u1, L + PL, REST.line + 1, blockId("polished"));
  for (let u = u0 + 3; u <= u1 - 3; u++) { put(f, u, Y, REST.line, u % 3 === 0 ? "counter_white" : "counter_teal", 2); if (u % 3 === 1) put(f, u, Y + 1, REST.line, "goods_mugs", 2); else if (u % 3 === 2) put(f, u, Y + 1, REST.line, "goods_plants", 2); }
  put(f, u1 - 3, Y, REST.line, "checkout_till", 2); put(f, u1 - 2, Y, REST.line, "checkout_belt", 2);
  for (let u = u0 + 4; u <= u1 - 6; u += 6) for (const du of [0, 1]) put(f, u + du, Y + 1, REST.line, "coffee_machine", 2);
  staff(f, L, u1 - 3, REST.line + 1, "nook_cafe", "restaurant cashier", PL + 1);
  for (let u = u0 + 5; u <= u1 - 5; u += 6) staff(f, L, u, REST.line - 1, "nook_cafe", "server", PL + 1);
  const tables = [];
  for (let v = v0 + 2; v <= v1 - 2; v += 4) for (let u = u0 + 3; u <= u1 - 3; u += 5) tables.push([u, v]);
  for (const [u, v] of tables) {
    put(f, u, Y, v, (u + v) & 1 ? "table_round_oak" : "table_round_white"); put(f, u, Y + 1, v, "lamp_table_white");
    put(f, u - 1, Y, v, "chair_oak", 1); put(f, u + 1, Y, v, "chair_oak", 3); put(f, u, Y, v - 1, "chair_white", 2); put(f, u, Y, v + 1, "chair_white", 0);
    f.set(u, L + RF - 1, v, ID.lumen);
  }
  for (let v = v0 + 1; v <= v1 - 1; v += 5) put(f, u1, Y, v, v % 2 ? "plant_ficus" : "plant_palm");
  for (let v = v0; v <= v1; v += 4) put(f, u0, Y, v, "bench_cushion", 1);
  for (const [u, v] of [[u0 + 7, v0 + 3], [u0 + 14, v1 - 3]]) shopper(f, L, u, v + 1);
  put(f, u0 + 1, Y, v0 - 3, "aisle_sign_2", 0);
}

/** Command. The kitchens hall: four open-plan kitchens of 22 x 7 in four styles (white, country, black, green island) side by side along the east wall. */
export function drawKitchensHall(f, L, seed) {
  const Y = L + PL + 1, u0 = 61, w = 22, tops = [39, 47, 55, 63], styles = ["white", "oak", "black", "green"];
  f.fill(EAST.u0, L + PL, 37, HALF - 1, L + PL, DEPTH - 1, blockId("polished"));
  styles.forEach((st, i) => {
    const v = tops[i], counter = {white: "counter_white", oak: "counter_oak", black: "counter_black", green: "counter_green"}[st], drawers = {white: "counter_drawers_white", oak: "counter_drawers_oak", black: "counter_drawers_white", green: "counter_drawers_birch"}[st];
    f.fill(u0, L + PL, v, u0 + w - 1, L + PL, v + 6, blockId({white: "chalk_brick", oak: "oak_planks", black: "slate_tile", green: "pine_planks"}[st]));
    for (let u = u0; u < u0 + w; u++) {
      const k = (u - u0) % 8;
      put(f, u, Y, v + 6, [ "fridge", drawers, "sink_kitchen_white", counter, "stove_lit", counter, drawers, counter][k] ?? counter, 0);
      if (k === 4) put(f, u, Y + 2, v + 6, "range_hood", 0); else if (k !== 2) put(f, u, Y + 2, v + 6, `cabinet_wall_${st === "oak" ? "oak" : st === "black" ? "black" : st === "green" ? "birch" : "white"}`, 0);
    }
    for (let u = u0 + 4; u < u0 + w - 3; u++) put(f, u, Y, v + 3, u % 6 === 0 ? "kitchen_island" : drawers, 0); // the island with stools
    for (let u = u0 + 5; u < u0 + w - 4; u += 2) put(f, u, Y, v + 1, st === "black" ? "stool_bar_black" : "stool_bar_steel", 0);
    for (let u = u0 + 6; u < u0 + w - 3; u += 4) { f.set(u, L + RF - 2, v + 3, ID.lumen); put(f, u, L + RF - 3, v + 3, "lamp_pendant_brass", 0); }
    f.fill(u0 - 1, Y, v, u0 - 1, Y + 4, v + 6, blockId("plaster_white")); // the dividing wall
    put(f, u0, Y, v, "plant_snake"); put(f, u0 + w - 1, Y, v, "plant_fern"); put(f, u0 + 9, Y + 1, v + 3, "goods_plants", 0);
    put(f, u0 + 12, Y + 1, v + 6, "price_tag_99", 0); put(f, u0 + 2, Y + 1, v + 3, "price_tag_49", 0);
    if (i % 2 === 0) staff(f, L, u0 + 10, v + 2, "nook_kitchen", "kitchen planner", PL + 1); else shopper(f, L, u0 + 12, v + 2);
  });
}

/** Command. The east concourse's shop: a small market of green plants and gifts at the foot of the east concourse, with a gnome. */
export function drawGiftShop(f, L) {
  const Y = L + PL + 1;
  for (const v of [3, 5, 13, 15]) { put(f, 55, Y, v, "shelf_cubes_white", 1); put(f, 55, Y + 1, v, "goods_plants", 1); put(f, 55, Y + 2, v, "goods_candles", 1); put(f, 58, Y, v, "shelf_cubes_oak", 3); put(f, 58, Y + 1, v, "goods_toys", 3); }
  put(f, 57, Y, 17, "price_tag_9", 0); staff(f, L, 57, 12, "nook_market", "gift shop keeper", PL + 1);
}

/**
 * Command. Adds the parts of the showroom storey to the plan.
 *
 * @param {{add: Function, at: Function, frame: Function, L: number, seed: number, rnd: Function}} ctx - see plan.js
 */
export function planShowroom({add, at, frame, L, seed, rnd}) {
  const zone = ([u0, v0, u1, v1]) => at(u0, v0, u1, v1);
  add(zone([WEST.u0, 1, WEST.u1, 19]), b => drawArrival(frame(b), L));
  add(zone([-69, ATRIUM.v0, -63, ATRIUM.v1]), b => drawBridge(frame(b), L));
  add(zone([-49, 21, -33, 45]), b => drawLighting(frame(b), L));
  add(zone([-31, 19, -28, 63]), b => drawConcourses(frame(b), L, true));
  add(zone([EAST.u0, 19, EAST.u0 + 5, 63]), b => drawConcourses(frame(b), L, false));
  add(zone([roomU(0) - 1, 8, ROOMS_U1 + 8, 64]), b => drawCorridors(frame(b), L));
  const plan = roomPlan(rnd(4, 0, 0));
  for (const row of ROWS) for (let k = 0; k < ROOM_COUNT; k++) {
    const [u0, v0, u1, v1] = roomRect(row, k), back = row.turns === 2 ? [v0 - 1, v1] : [v0, v1 + 1];
    add(at(u0 - 1, back[0], u1 + 1, back[1]), b => drawShowroomRoom(b, frame(b), L, row, k, plan[row.id][k], Math.floor(rnd(5, ROWS.indexOf(row), k)() * 4294967296)));
  }
  add(zone([-83, 47, -33, DEPTH]), b => drawApartments(frame(b), L, seed));
  add(zone([REST.kitchen[0] - 1, REST.kitchen[1] - 1, REST.u1, REST.line + 2]), b => drawKitchenBox(frame(b), L));
  add(zone([REST.hall[0], REST.hall[1] - 4, REST.u1, REST.hall[3]]), b => drawRestaurantHall(frame(b), L));
  add(zone([EAST.u0, 37, HALF - 1, DEPTH - 1]), b => drawKitchensHall(frame(b), L, seed));
  add(zone([EAST.u0, 1, EAST.u0 + 5, 18]), b => drawGiftShop(frame(b), L));
  add(zone([FLIGHT.down - 1, 9, EAST.u0 + 5, 64]), b => drawRoute(frame(b), L));
}
