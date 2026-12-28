/**
 * The basement of the grown Nookery: three levels under the warehouse that get stranger the lower they go. All in the store frame (layout.js); y is relative to L.
 *
 *   Level 1 (staff): concrete, white tubes. A stock hall of racks, a boiler room with pipes, the returns room, a canteen with a vending machine, a security
 *     office with a wall of camera screens, the lift lobby. Ordinary, a little tired.
 *   Level 2 (overflow): yellowed wallpaper, damp carpet, dim and dead tubes. A grid of showroom rooms that are all the same kids' room, over and over, each with one
 *     thing wrong (a chair upside down, a sofa sunk to its arms, a wardrobe three blocks tall). Puddles.
 *   Level 3 (the stack): low, yellow, humming. The showroom again, stacked to the ceiling (every piece of a room set repeated up to the roof), standees that
 *     greet you, tally marks on the wall, and at the end of the long hall a patch of wrong wallpaper: the seam into the Backrooms (liminal/seam.js; walking into
 *     it slips you into the Yellow Rooms and the way out puts you back here, two blocks from the seam).
 *
 * The staff stair (three flights, switchbacks) and the freight lift (the player elevator, elevator/shaft.js) serve all three levels. No creature of the
 * Backrooms stands in the store itself: the entities live past the seam only.
 *
 * References: real Backrooms lore (liminal-research.md: the first photo is a half renovated furniture store floor; Level 0, wet carpet and hum; the
 * furniture-store vignette idea), plus store back-of-house photographs (boiler rooms, returns processing, staff canteens, stock rooms with pallet racks).
 */
import {blockId, put} from "../../furniture/place.js";
import {stairId} from "../../structures/kit.js";
import {drawShaft} from "../../elevator/shaft.js";
import {subFrame} from "../../structures/citybuildings.js";
import {drawRoom} from "../rooms.js";
import {paletteAt} from "../../furniture/sets.js";
import {ID} from "../../blocks.js";
import {rng} from "../../noise.js";
import {BASEMENT, BASE, basementFloor, STAIR, LIFT, HALF, DEPTH, rectsMeet} from "./layout.js";
import {staff, rackBay} from "./ground.js";

/** Interior rows of a level above its floor block (the ceiling layer is the next row, the structural slab above that). */
const ROWS_FREE = 5;
/** Depth of one stair flight (steps) and the stair columns of the flights (u of the left cell; each flight is two wide). */
const STEPS = BASE.pitch, FLIGHT_A = 76, FLIGHT_B = 80;
/** Stair shaft interior (u0, v0, u1, v1) and its landings: the south landing rows and the north exit row. */
const SHAFT = [76, 62, 81, 71];
/** Spacing of ceiling lights in the corridors and rooms of the levels. */
const LIGHT_EVERY = 5;
/** Share (percent) of tubes that are dead in level 2 and 3, and of the dim ones. */
const DEAD_SHARE = 14, DIM_SHARE = 45;
/** Level 2 room grid: first room's west edge, pitch, rooms per row, bands, first A-row front v and band pitch. */
const GRID = {u0: 33, pitch: 8, count: 6, bands: 3, v0: 8, bandPitch: 18};
/** Level 3 hall and its bays: the hall rectangle, the u of each bay's west edge and the bay's v range. */
const HALL3 = [46, 62, 74, 67], BAYS3 = [47, 55, 63], BAY_V = [54, 60];

/** Pure function. The v of the front cell of an A row (turned south) and a B row of band b of the level 2 grid. @example gridRows(1) // {a: 26, b: 30} */
export const gridRows = b => ({a: GRID.v0 + GRID.bandPitch * b, b: GRID.v0 + 4 + GRID.bandPitch * b});

/**
 * Pure function. Corridor rectangle [u0, v0, u1, v1] of band b of the level 2 grid (3 rows between the room rows).
 *
 * @example gridCorridor(0) // [31, 9, 82, 11]
 */
export const gridCorridor = b => [GRID.u0 - 2, GRID.v0 + 1 + GRID.bandPitch * b, 82, GRID.v0 + 3 + GRID.bandPitch * b];

/** Command. Floor block, interior air, ceiling layer over a rectangle of a level. */
function carve(f, L, n, [u0, v0, u1, v1], floor, ceil) {
  const fy = L + basementFloor(n);
  f.fill(u0, fy, v0, u1, fy, v1, blockId(floor));
  f.fill(u0, fy + 1, v0, u1, fy + ROWS_FREE, v1, 0);
  f.fill(u0, fy + ROWS_FREE + 1, v0, u1, fy + ROWS_FREE + 1, v1, blockId(ceil));
}

/** Command. The solid volume of a level over a slice of u: every block from the floor to the slab above, so rooms are carved out of it. */
export function fillLevel(f, L, n, u0, u1, solid) {
  const [a, v0, b, v1] = BASEMENT[n], x0 = Math.max(u0, a), x1 = Math.min(u1, b), fy = L + basementFloor(n);
  if (x0 <= x1) f.fill(x0, fy, v0, x1, fy + BASE.pitch - 1, v1, blockId(solid));
}

/** Command. A tube in a ceiling layer: lit, dim, or dead by a random float (level 1 uses plain lumen blocks). */
function tube(f, L, n, u, v, x) {
  const y = L + basementFloor(n) + ROWS_FREE + 1;
  f.set(u, y, v, n === 1 ? ID.lumen : x * 100 < DEAD_SHARE ? ID.lim_fluoro_dead : x * 100 < DEAD_SHARE + DIM_SHARE ? ID.lim_fluoro_dim : ID.lim_fluoro);
}

/** Command. Ceiling lights over a rectangle of a level on a grid. */
function lights(f, L, n, [u0, v0, u1, v1], rnd) {
  for (let v = v0 + 2; v <= v1; v += LIGHT_EVERY) for (let u = u0 + 2; u <= u1; u += LIGHT_EVERY) tube(f, L, n, u, v, rnd());
}

/** Command. A gap in a wall: air from the floor up three rows over a rectangle (a doorway). */
function gap(f, L, n, [u0, v0, u1, v1], floor) {
  const fy = L + basementFloor(n);
  f.fill(u0, fy + 1, v0, u1, fy + 3, v1, 0); if (floor) f.fill(u0, fy, v0, u1, fy, v1, blockId(floor));
}

/* ----------------------------------------------------------------------------------------------------------- level 1 */

/** Command. Stock hall: pairs of racks five high with bin tags, pallets in the aisles, an aisle number at each end, a charging forklift. */
function stockHall(f, L, rect, rnd) {
  const [u0, v0, u1, v1] = rect, y = L + basementFloor(1) + 1;
  carve(f, L, 1, rect, "basalt_brick", "plaster_white");
  for (let u = u0 + 1, i = 0; u + 4 <= u1; u += 5, i++) {
    for (let v = v0 + 2; v <= v1 - 2; v++) {
      if ((v - v0) % 9 === 8) continue;
      for (let h = 0; h < 5; h++) { put(f, u, y + h, v, rackBay(rnd()), 3); put(f, u + 1, y + h, v, rackBay(rnd()), 1); }
      if (v % 2 === 0) for (const dy of [0, 2, 4]) { put(f, u + 2, y + dy, v, `bin_tag_${(v >> 1) % 9 + 1}`, 1); put(f, u - 1, y + dy, v, `bin_tag_${((v >> 1) + 5) % 9 + 1}`, 3); }
    }
    for (const v of [v0 + 1, v1 - 1]) put(f, u + 3, y + 3, v, `aisle_sign_${i % 9 + 1}`);
    for (const [dv, key] of [[5, "pallet_loaded"], [14, "flatpack_stack"], [23, "flatpack_long"]]) if (v0 + dv < v1 - 1 && (i + dv) % 3 !== 0) put(f, u + 3, y, v0 + dv, key, (i + dv) & 3);
  }
  lights(f, L, 1, rect, rnd);
}

/** Command. Boiler room: two boilers (2 x 2 of barrels, 3 high, an iron plate on top), pipes from their tops up to the ceiling and along it, a breaker box, a grating floor, an engineer. */
function boilerRoom(f, L, rect, rnd) {
  const [u0, v0, u1, v1] = rect, fy = L + basementFloor(1), y = fy + 1;
  carve(f, L, 1, rect, "basalt_brick", "plaster_gray");
  f.fill(u0, fy, v0, u1, fy, v0 + 3, blockId("iron_grating"));
  for (const [bu, bv] of [[u0 + 2, v0 + 5], [u0 + 7, v0 + 5], [u0 + 2, v0 + 11]]) {
    f.fill(bu, y, bv, bu + 1, y + 2, bv + 1, ID.barrel); f.fill(bu, y + 3, bv, bu + 1, y + 3, bv + 1, ID.iron_plate);
    f.fill(bu, y + 4, bv, bu, fy + ROWS_FREE, bv, ID.lim_pipe_y);
    f.fill(bu, fy + ROWS_FREE, bv, bu, fy + ROWS_FREE, v0, ID.lim_pipe_z);
  }
  f.fill(u0 + 2, fy + ROWS_FREE, v0, u1 - 1, fy + ROWS_FREE, v0, ID.lim_pipe_x);
  f.set(u1, y + 1, v0 + 8, ID.lim_breaker_w); f.set(u1, y + 1, v0 + 10, ID.lim_breaker_w);
  put(f, u0, y, v1, "trash_bin", 0); put(f, u1, y, v1, "shelf_cubes_black", 3); put(f, u0 + 9, y, v1 - 1, "pallet_flat");
  staff(f, L, u0 + 5, v0 + 8, "nook_warehouse", "boiler engineer", basementFloor(1) + 1);
  lights(f, L, 1, rect, rnd);
}

/** Command. Returns processing: a long bench with a till, returned furniture stacked on pallets (each with a red tag), a repair bench, a trolley, a conveyor, two clerks. */
function returnsRoom(f, L, rect, rnd) {
  const [u0, v0, u1, v1] = rect, y = L + basementFloor(1) + 1;
  carve(f, L, 1, rect, "polished", "plaster_white");
  for (let u = u0 + 1; u <= u1 - 1; u++) put(f, u, y, v0 + 2, u % 2 ? "counter_white" : "counter_teal", 2);
  put(f, u0 + 3, y + 1, v0 + 2, "checkout_till", 2); put(f, u0 + 9, y + 1, v0 + 2, "checkout_till", 2);
  staff(f, L, u0 + 3, v0 + 1, "nook_checkout", "returns clerk", basementFloor(1) + 1); staff(f, L, u0 + 9, v0 + 1, "nook_checkout", "refurbisher", basementFloor(1) + 1);
  ["sofa_blue", "armchair_red", "dresser_oak", "bookcase_white", "chair_white", "wardrobe_pine", "bed_single_red_head", "lamp_floor_brass"].forEach((k, i) => { const u = u0 + 1 + (i % 4) * 3, v = v0 + 6 + Math.floor(i / 4) * 4; put(f, u, y, v, "pallet_flat"); put(f, u, y + 1, v, k, i & 3); put(f, u + 1, y, v, "price_tag_9"); });
  for (let k = 0; k < 4; k++) put(f, u0 + 1 + k, y, v1 - 1, "checkout_belt", 0);
  put(f, u1 - 2, y, v1 - 1, "desk_drawers", 3); put(f, u1 - 2, y + 1, v1 - 1, "lamp_desk", 3); put(f, u1 - 3, y, v1 - 1, "chair_office_black", 1);
  put(f, u1, y, v0 + 6, "shopping_trolley", 3); put(f, u1, y, v0 + 7, "shopping_trolley", 3);
  lights(f, L, 1, rect, rnd);
}

/** Command. Staff canteen: tables, chairs, a vending machine (two blocks tall), a coffee machine, a fridge, lockers (filing cabinets), a clock, a notice board, two gnomes on break. */
function canteen(f, L, rect, rnd) {
  const [u0, v0, u1, v1] = rect, y = L + basementFloor(1) + 1;
  carve(f, L, 1, rect, "oak_planks", "plaster_white");
  for (const [u, v] of [[u0 + 3, v0 + 3], [u0 + 7, v0 + 3], [u0 + 3, v0 + 7], [u0 + 7, v0 + 7]]) {
    put(f, u, y, v, "table_dining_white"); put(f, u - 1, y, v, "chair_white", 1); put(f, u + 1, y, v, "chair_white", 3); put(f, u, y + 1, v, "goods_mugs");
  }
  f.set(u1, y, v0 + 1, ID.lim_vending_lo_w); f.set(u1, y + 1, v0 + 1, ID.lim_vending_hi_w);
  put(f, u1, y, v0 + 3, "fridge", 3); put(f, u1, y, v0 + 4, "counter_white", 3); put(f, u1, y + 1, v0 + 4, "coffee_machine", 3);
  for (let v = v0 + 1; v <= v0 + 6; v++) put(f, u0, y, v, "filing_cabinet", 1);
  put(f, u0 + 4, y + 2, v1, "clock_light", 0); put(f, u0 + 8, y + 1, v1, "picture_stripes", 0);
  staff(f, L, u0 + 5, v0 + 3, "nook_cafe", "staff on break", basementFloor(1) + 1); staff(f, L, u0 + 8, v0 + 7, "nook_warehouse", "staff on break", basementFloor(1) + 1);
  lights(f, L, 1, rect, rnd);
}

/** Command. Security office: a wall of six camera screens, a desk and chair, a coat rack, a gnome guard. */
function security(f, L, rect, rnd) {
  const [u0, v0, u1, v1] = rect, y = L + basementFloor(1) + 1;
  carve(f, L, 1, rect, "polished", "plaster_white");
  for (let u = u0 + 2; u <= u0 + 7; u += 2) { put(f, u, y + 1, v1, "tv_wall", 0); put(f, u + 1, y + 1, v1, "tv_wall", 0); put(f, u, y, v1, "counter_black", 0); put(f, u + 1, y, v1, "counter_black", 0); }
  for (let u = u0 + 2; u <= u0 + 7; u += 3) put(f, u, y, v1 - 2, "desk_pc_white", 0);
  put(f, u0 + 3, y, v1 - 3, "chair_office_black", 2); put(f, u0 + 6, y, v1 - 3, "chair_office_black", 2); put(f, u0, y, v0 + 1, "coat_rack", 1);
  staff(f, L, u0 + 5, v1 - 3, "nook_checkout", "night security", basementFloor(1) + 1);
  lights(f, L, 1, rect, rnd);
}

/** Command. A corridor or lobby: floor, ceiling, lights, hazard stripes (yellow and black) round the lift. */
function plain(f, L, n, rect, floor, rnd, ceil = "plaster_white") { carve(f, L, n, rect, floor, ceil); lights(f, L, n, rect, rnd); }

/* ----------------------------------------------------------------------------------------------------------- level 2 */

/**
 * Pure function. The one wrong thing of room number h of level 2 (hash-chosen): its name.
 *
 * @example wrongThing(0) // "flip"
 * @example ["flip", "sunk", "giant", "empty"].includes(wrongThing(7)) // true
 */
export const wrongThing = h => ["flip", "sunk", "giant", "empty"][((h % 4) + 4) % 4];

/** Command. The wrong thing in a level 2 room frame (local u 0..6, v 0..6): an upside-down chair, a sofa sunk to the arms, a wardrobe three blocks tall, or an empty floor where the bed was. */
function wrongInRoom(rf, F, kind) {
  const Y = F + 1;
  if (kind === "flip") { rf.set(3, Y, 3, ID.lim_flip_chair_office_black); rf.set(4, Y, 2, ID.lim_flip_table_dining_oak); }
  else if (kind === "sunk") { rf.set(2, Y, 3, ID.lim_sunk_sofa_gray); rf.set(4, Y, 3, ID.lim_sunk_armchair_red); }
  else if (kind === "giant") { for (let h = 0; h < 3; h++) put(rf, 5, Y + h, 5, "wardrobe_pine", 0); put(rf, 1, Y, 1, "stool_step", 0); }
  else rf.fill(1, Y, 4, 5, Y + 1, 6, 0);
}

/** Command. One room of the level 2 grid: the same kids' room as every other (fixed seed), wallpaper walls, damp carpet, a dim tube, one wrong thing, puddles. */
function overflowRoom(b, f, L, row, k, wrongIdx) {
  const ou = GRID.u0 + GRID.pitch * k + (row.turns === 2 ? 6 : 0), rf = subFrame(b, f, ou, row.v, row.turns), F = L + basementFloor(2), rnd = rng(7000 + wrongIdx);
  drawRoom(rf, F, {set: "kidsRoom", palette: {...paletteAt(0), floor: "lim_carpet_damp"}, rnd: rng(1), wall: "lim_wallpaper_damp"});
  rf.fill(-1, F + ROWS_FREE + 1, 0, 7, F + ROWS_FREE + 1, 7, ID.lim_ceiling_stain);
  wrongInRoom(rf, F, wrongThing(wrongIdx));
  rf.set(3, F + ROWS_FREE + 1, 3, rnd() < 0.3 ? ID.lim_fluoro_dead : rnd() < 0.6 ? ID.lim_fluoro_dim : ID.lim_fluoro);
  if (rnd() < 0.5) rf.set(1 + Math.floor(rnd() * 5), F + 1, 1 + Math.floor(rnd() * 5), ID.lim_puddle);
}

/** Command. The corridors of level 2: damp carpet, stained ceiling, flickering light cells, a puddle here and there, an exit sign over nothing. */
function overflowCorridor(f, L, rect, rnd) {
  carve(f, L, 2, rect, "lim_carpet_damp", "lim_ceiling_stain");
  lights(f, L, 2, rect, rnd);
  const y = L + basementFloor(2) + 1, [u0, v0, u1, v1] = rect;
  for (let u = u0 + 3; u <= u1; u += 9) f.set(u, y, v0 + ((u >> 2) % (v1 - v0 + 1)), ID.lim_puddle);
}

/* ----------------------------------------------------------------------------------------------------------- level 3 */

/** Command. The stacked hall: yellow, low, humming; standees that welcome you to nothing, tally marks and a drawing, a stop sign, and the seam at the end. */
function stackHall(f, L, rnd) {
  const [u0, v0, u1, v1] = HALL3, y = L + basementFloor(3) + 1;
  carve(f, L, 3, HALL3, "lim_carpet_damp", "lim_ceiling_stain"); lights(f, L, 3, HALL3, rnd);
  for (let u = u0 + 4; u <= u1 - 6; u += 7) { f.set(u, y, v1, ID.lim_standee_lo_z); f.set(u, y + 1, v1, ID.lim_standee_hi_z); }
  f.set(u0 + 8, y, v0, ID.lim_tally_s); f.set(u0 + 9, y + 1, v0, ID.lim_drawing_s); f.set(u0 + 12, y, v0, ID.lim_tally_s);
  f.set(u0 + 2, y, v0 + 2, ID.lim_stop_post); f.set(u0 + 1, y + 1, v0 + 3, ID.lim_stop_sign_x);
  for (let v = v0; v <= v1; v++) f.set(u0 - 1, y + (v & 1 ? 0 : 1), v, ID.lim_wallpaper_peel); // the end wall is peeling
  f.fill(u0 - 1, y, (v0 + v1) >> 1, u0 - 1, y + 1, (v0 + v1) >> 1, ID.lim_seam); // THE SEAM: walking into it slips you into the Backrooms
  f.set(u0, y + 2, (v0 + v1) >> 1, ID.lim_exit_sign_x);
  f.set(u1 - 2, y, v0, ID.lim_puddle); f.set(u0 + 5, y, v1 - 1, ID.lim_puddle);
}

/** Command. A bay off the stacked hall: a showroom set, then every piece of it repeated up to the ceiling, so the room is a wall of furniture you can still walk into. */
function stackBay(b, f, L, k, rnd) {
  const u = BAYS3[k], F = L + basementFloor(3), rf = subFrame(b, f, u + 6, BAY_V[1], 2), set = ["bedroomDouble", "livingSofaOut", "kidsRoom"][k];
  drawRoom(rf, F, {set, palette: {...paletteAt(k), floor: "lim_carpet_damp"}, rnd: rng(33 + k), wall: "lim_wallpaper", shared: true});
  for (let h = 1; h < 3; h++) for (let v = 0; v < 6; v++) for (let uu = 0; uu < 7; uu++) {
    const id = rf.get(uu, F + 1, v);
    if (id > 0 && rf.get(uu, F + 1 + h, v) === 0) rf.set(uu, F + 1 + h, v, id);
  }
  rf.fill(-1, F + ROWS_FREE + 1, 0, 7, F + ROWS_FREE + 1, 7, ID.lim_ceiling_stain);
  rf.set(3, F + ROWS_FREE + 1, 3, rnd() < 0.5 ? ID.lim_fluoro_dim : ID.lim_fluoro_dead);
  rf.set(3, F + 1, 0, ID.lim_puddle);
}

/* ------------------------------------------------------------------------------------------------- stair and lift */

/**
 * Command. One flight of the staff stair: seven steps descending from the floor block at height T, in cells u..u+1, from v0 in direction dv (+1 south, -1 north).
 * Clears the opening in the floor above, fills the stone under every step, puts a fence along the side of the opening.
 */
function flight(f, L, T, u, v0, dv) {
  const lf = dv > 0 ? 0 : 2, brick = blockId("polished"), fence = blockId("fence");
  for (let j = 0; j < STEPS; j++) {
    const v = v0 + dv * j, ys = L + T - 1 - j;
    for (const uu of [u, u + 1]) {
      f.fill(uu, ys + 1, v, uu, L + T + 2, v, 0);
      f.set(uu, ys, v, stairId("polished", f.face(lf)));
      f.fill(uu, L + T - STEPS, v, uu, ys - 1, v, brick);
    }
  }
  for (let j = 0; j < STEPS; j++) f.set(u === FLIGHT_A ? u + 2 : u - 1, L + T + 1, v0 + dv * j, fence);
}

/** Command. The stair shaft: white walls, one landing per level, three flights, a floor number on each landing, doors cut to the level corridors. */
export function drawStairShaft(f, L) {
  const [u0, v0, u1, v1] = SHAFT;
  for (const n of [1, 2, 3]) {
    carve(f, L, n, SHAFT, "polished", "plaster_white"); lights(f, L, n, SHAFT, () => 1);
    const y = L + basementFloor(n) + 1;
    put(f, u0 + 1, y + 2, n === 2 ? v0 : v1, `aisle_sign_${n}`, n === 2 ? 2 : 0);
  }
  flight(f, L, 0, FLIGHT_A, v0 + 1, 1);
  flight(f, L, basementFloor(1), FLIGHT_B, v1 - 2, -1);
  flight(f, L, basementFloor(2), FLIGHT_A, v0 + 1, 1);
  gap(f, L, 1, [u0 - 1, v1 - 1, u0 - 1, v1], "polished"); gap(f, L, 3, [u0 - 1, v1 - 1, u0 - 1, v1], "lim_carpet_damp");
  gap(f, L, 2, [FLIGHT_B, v0 - 1, FLIGHT_B + 1, v0 - 1], "lim_carpet_damp");
}

/** Command. The freight lift: the player elevator through all four landings (basement 3, 2, 1 and the ground floor), its housing standing in the warehouse. */
export function drawLift(f, L) {
  drawShaft(f, {cu: LIFT.cu, vBack: LIFT.vBack, L: L + basementFloor(3), step: BASE.pitch, count: BASE.levels, pier: blockId("plaster_white")});
}

/* ------------------------------------------------------------------------------------------------------------ plan */

/** Pure function. The slices of u [u0, u1] of a level's footprint, 24 wide. @example sliceU(1)[0] // [10, 33] */
export const sliceU = n => { const [a, , b] = BASEMENT[n], out = []; for (let u = a; u <= b; u += 24) out.push([u, Math.min(u + 23, b)]); return out; };

/**
 * Command. Adds the parts of the basement to the plan.
 *
 * @param {{add: Function, at: Function, frame: Function, L: number, seed: number, rnd: Function}} ctx - see plan.js
 */
export function planBasement({add, at, frame, L, rnd}) {
  const zone = ([u0, v0, u1, v1]) => at(u0, v0, u1, v1);
  const solids = {1: "concrete", 2: "lim_wallpaper_damp", 3: "lim_wallpaper"};
  for (const n of [1, 2, 3]) for (const [u0, u1] of sliceU(n)) add(zone([u0, BASEMENT[n][1], u1, BASEMENT[n][3]]), b => fillLevel(frame(b), L, n, u0, u1, solids[n]));
  const room = (n, rect, fn, seedKey) => add(zone([rect[0] - 1, rect[1] - 1, rect[2] + 1, rect[3] + 1]), b => fn(frame(b), L, rect, rnd(6, n, seedKey)));
  // level 1
  room(1, [12, 2, 44, 30], stockHall, 1); room(1, [47, 2, 58, 18], boilerRoom, 2); room(1, [61, 2, 73, 18], returnsRoom, 3);
  room(1, [47, 22, 58, 30], canteen, 4); room(1, [61, 22, 73, 30], security, 5); room(1, [12, 39, 56, 70], stockHall, 6);
  room(1, [11, 32, 74, 36], (f, L2, r, x) => plain(f, L2, 1, r, "basalt_brick", x), 7);
  room(1, [58, 62, 74, 67], (f, L2, r, x) => plain(f, L2, 1, r, "chalk_brick", x), 8);
  room(1, [73, 62, 74, 71], (f, L2, r, x) => plain(f, L2, 1, r, "chalk_brick", x), 9);
  for (const g of [[19, 31, 21, 31], [51, 19, 53, 21], [66, 19, 68, 21], [51, 31, 53, 31], [65, 31, 67, 31], [30, 37, 33, 38], [57, 62, 57, 66]]) add(zone([g[0], g[1], g[2], g[3]]), b => gap(frame(b), L, 1, g, "basalt_brick"));
  // level 2
  const rect2 = r => r;
  for (let band = 0; band < GRID.bands; band++) room(2, gridCorridor(band), overflowCorridor, 10 + band);
  room(2, [80, 9, 82, 60], overflowCorridor, 20); room(2, [31, 56, 82, 60], overflowCorridor, 21); room(2, [58, 62, 74, 67], overflowCorridor, 22);
  for (const g of [[64, 61, 66, 61]]) add(zone(g), b => gap(frame(b), L, 2, g, "lim_carpet_damp"));
  let idx = 0;
  for (let band = 0; band < GRID.bands; band++) for (const [rowName, row] of [["a", {v: gridRows(band).a, turns: 2}], ["b", {v: gridRows(band).b, turns: 0}]]) for (let k = 0; k < GRID.count; k++) {
    const mine = idx++, u = GRID.u0 + GRID.pitch * k, [v0, v1] = row.turns === 2 ? [row.v - 6, row.v] : [row.v, row.v + 6];
    add(zone([u - 1, v0 - 1, u + 7, v1 + 1]), b => overflowRoom(b, frame(b), L, row, k, mine));
  }
  // level 3
  add(zone(HALL3.map((x, i) => x + (i < 2 ? -2 : 1))), b => stackHall(frame(b), L, rnd(6, 3, 1)));
  room(3, [73, 62, 74, 71], (f, L2, r, x) => plain(f, L2, 3, r, "lim_carpet_damp", x, "lim_ceiling_stain"), 2);
  BAYS3.forEach((u, k) => { add(zone([u - 1, BAY_V[0] - 1, u + 7, BAY_V[1] + 2]), b => stackBay(b, frame(b), L, k, rnd(6, 3, 10 + k))); add(zone([u + 2, 61, u + 4, 61]), b => gap(frame(b), L, 3, [u + 2, 61, u + 4, 61], "lim_carpet_damp")); });
  add(zone([SHAFT[0] - 1, SHAFT[1] - 1, SHAFT[2] + 1, SHAFT[3] + 1]), b => drawStairShaft(frame(b), L));
  add(zone([LIFT.cu - 3, LIFT.vBack - 4, LIFT.cu + 3, LIFT.vBack + 2]), b => drawLift(frame(b), L));
}
