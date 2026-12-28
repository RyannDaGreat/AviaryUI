/**
 * The ground floor of the grown Nookery: entrance hall under the atrium (info desk, trolleys, giant plants, the foam pit and play area, returns desk), the
 * checkout lanes with conveyor belts, the market hall of goods aisles, the as-is corner, the bistro at the exit, and the self-serve warehouse with seven high
 * racks, forklifts and a picking mezzanine. Every function draws one zone into the store frame (layout.js) at ground level L.
 *
 * References used (looked at before building): big-box furniture store floor plans and photographs (entrance hall with a trolley park, escalators to the
 * showroom, a market hall of shelf aisles with a cross aisle, 10 to 20 checkout lanes with belts and a bagging shelf, a tall pallet-rack warehouse with aisle
 * numbers and bin tags, a hot dog bistro at the exit, a returns and as-is corner, a play area with a foam pit and a low fence). No brand is copied: it is the Nookery.
 */
import {blockId, put} from "../../furniture/place.js";
import {slabId} from "../../structures/kit.js";
import {ID} from "../../blocks.js";
import {hangLights} from "./shell.js";
import {ATRIUM, FLIGHT, WEST, ZONES, RACK, MARKET, CHECKOUT, HALF, DEPTH, ENTRANCE, EXIT, STAIR, LIFT, PL} from "./layout.js";

/** Goods module pieces, one theme per shelf aisle. */
const GOODS = ["goods_mugs", "goods_towels", "goods_plants", "goods_candles", "goods_pans", "goods_toys"];
/** Rack bay variants and their shares in percent (cumulative). */
const RACK_BAYS = [["rack_bay_boxes", 35], ["rack_bay_stock", 55], ["rack_bay_long", 75], ["rack_bay", 100]];
/** Spacing of the bin tags along a rack (every n-th bay) and the rows (y above the floor) they hang at. */
const TAG_EVERY = 2, TAG_ROWS = [1, 3, 5];
/** Parcels and pallets standing in an aisle: v and piece. */
const AISLE_STOCK = [[5, "flatpack_parcel"], [10, "pallet_loaded"], [14, "flatpack_stack"], [23, "flatpack_long"], [26, "flatpack_parcel"], [30, "pallet_loaded"], [44, "flatpack_tall"], [52, "pallet_loaded"], [60, "flatpack_parcel"], [66, "flatpack_stack"]];
/** The wall between market and warehouse: its u, height, and the opening along v (the warehouse's cross aisle). */
const PARTITION = {u: ZONES.partition, h: 6};
/** Colours of the foam blocks in the pit (fluff blocks). */
const FOAM = ["fluff_red", "fluff_blue", "fluff_yellow", "fluff_green", "fluff_orange", "fluff_purple", "fluff_pink", "fluff_teal"];
/** Share (percent) of foam cells heaped one block higher, so the pit is bumpy. */
const HEAP_SHARE = 28;
/** Giant plant displays in the atrium: u, v, trunk height. Each is a planter ring, a trunk and a crown of leaves. */
const GIANTS = [[-76, 26, 9], [-56, 26, 8], [-76, 37, 8], [-56, 37, 9], [-66, 31, 10]];
/** Crown radius and the leaf blocks (lime and deep green mixed so it does not look stamped). */
const CROWN = 3, LEAVES = ["oak_leaves", "oak_leaves_lime", "oak_leaves_deep"];

/** Pure function. Rack bay piece by a random float. @example rackBay(0.1) // "rack_bay_boxes" */
export const rackBay = x => RACK_BAYS.find(([, share]) => x * 100 < share)[0];

/**
 * Pure function. Whether a cell of a crown sphere of radius r around the origin is leaf (a ragged sphere: the corners are cut).
 *
 * @example crownCell(0, 0, 0, 3) // true
 * @example crownCell(3, 3, 3, 3) // false
 */
export const crownCell = (du, dy, dv, r) => du * du + dy * dy * 1.6 + dv * dv <= r * r + 1;

/** Command. Spawns a person standing on the floor at (u, v) with a shop theme and a job label (the mob reads `role`). */
export const staff = (f, L, u, v, shop, role, y = 1) => f.spawn("gnome", u, L + y, v, {shop, role});
/** Command. Spawns a shopper: a gnome with no shop, wandering the aisles. */
export const shopper = (f, L, u, v) => f.spawn("gnome", u, L + 1, v, {role: "shopper"});

/**
 * Command. The entrance hall under the arrival hall: a teal runner from the doors to the escalators, trolley park, info desk with a staff gnome, benches,
 * a coat of plants, the returns desk. Rooms of the hall are added by the other functions below.
 */
export function drawHall(f, L) {
  const teal = blockId("fluff_teal");
  f.fill(ENTRANCE.u0 + 1, L, 1, ENTRANCE.u1 - 1, L, FLIGHT.v0 - 1, teal);
  f.fill(FLIGHT.down - 14, L, FLIGHT.v0 - 2, ENTRANCE.u1 - 1, L, FLIGHT.v0 - 2, teal);
  for (let v = 3; v <= 9; v++) put(f, ENTRANCE.u0 - 6, L + 1, v, "shopping_trolley", 1);
  for (const v of [3, 4, 5]) put(f, ENTRANCE.u0 - 5, L + 1, v, "shopping_basket");
  for (const [u, v, k] of [[-82, 3, "plant_palm"], [-82, 17, "plant_ficus"], [-30, 3, "plant_monstera"], [-30, 17, "plant_palm"], [-82, 46, "plant_bamboo"], [-30, 41, "plant_ficus_white"]]) put(f, u, L + 1, v, k);
  for (const u of [-42, -26 - 3]) put(f, u, L + 1, 12, "bench_cushion", 0);
  // info desk: a counter run with a gnome behind it, a coffee machine, a clock
  for (let u = -60; u <= -54; u++) put(f, u, L + 1, 10, u % 2 ? "counter_teal" : "counter_white", 0);
  put(f, -57, L + 2, 10, "coffee_machine", 0); put(f, -60, L + 2, 10, "clock_light", 0); put(f, -54, L + 2, 10, "lamp_table_coral", 0);
  staff(f, L, -57, 12, "nook_home", "info desk");
  for (const u of [-59, -55]) shopper(f, L, u, 14);
  hangLights(f, L, WEST.u0 + 2, 2, WEST.u1, DEPTH - 2);
}

/**
 * Command. The atrium floor: four giant plant displays (a planter ring, a trunk of logs, a crown of mixed leaves up under the glass roof), a fountain basin of
 * chalk with benches round it, and the hanging plants along the void's edge.
 */
export function drawAtriumFloor(f, L) {
  const chalk = blockId("chalk_brick"), log = blockId("oak_log");
  for (const [u, v, h] of GIANTS) {
    f.fill(u - 2, L + 1, v - 2, u + 2, L + 1, v + 2, chalk); f.fill(u - 1, L + 1, v - 1, u + 1, L + 1, v + 1, blockId("dirt"));
    f.fill(u, L + 1, v, u, L + h, v, log);
    for (let du = -CROWN; du <= CROWN; du++) for (let dy = -CROWN; dy <= CROWN; dy++) for (let dv = -CROWN; dv <= CROWN; dv++) {
      if (!crownCell(du, dy, dv, CROWN) || (du === 0 && dv === 0 && dy <= 0)) continue;
      const k = (du * 7 + dy * 13 + dv * 5 + u + v) & 3;
      f.set(u + du, L + h + dy, v + dv, blockId(LEAVES[k % LEAVES.length]));
    }
    for (const [pu, pv] of [[u - 2, v - 2], [u + 2, v - 2], [u - 2, v + 2], [u + 2, v + 2]]) put(f, pu, L + 2, pv, "planter_box");
  }
  for (let u = -73; u <= -59; u += 2) { put(f, u, L + 1, 23, "bench_oak", 0); put(f, u, L + 1, 40, "bench_oak", 2); }
  for (let v = ATRIUM.v0 + 1; v <= ATRIUM.v1 - 1; v += 3) { put(f, ATRIUM.u0 + 1, L + PL + 3, v, "hanging_plant", 0); put(f, ATRIUM.u1 - 1, L + PL + 3, v, "hanging_plant", 0); }
  f.fill(ATRIUM.u0, L + 6, ATRIUM.v0 - 1, ATRIUM.u1, L + 6, ATRIUM.v0 - 1, ID.lumen); // a light line along the north edge of the void so the plants have a lit backdrop
}

/**
 * Command. The play area: a foam pit (coloured foam blocks, bumpy, with a rail round it and steps in), a soft floor, toy corners, a tunnel of low walls,
 * a reading nook, a gnome minder at the check-in desk. Real play areas keep the pit shallow and fenced; so does this one.
 */
export function drawPlayArea(f, L, rnd) {
  const [u0, v0, u1, v1] = ZONES.playpit, soft = blockId("fluff_yellow"), rail = blockId("fence");
  f.fill(u0, L, v0, u1, L, v1, soft);
  const pit = [u0 + 2, v0 + 5, u1 - 8, v1 - 3];
  for (let v = pit[1]; v <= pit[3]; v++) for (let u = pit[0]; u <= pit[2]; u++) {
    f.set(u, L, v, blockId(FOAM[Math.floor(rnd() * FOAM.length)]));
    if (rnd() * 100 < HEAP_SHARE) f.set(u, L + 1, v, blockId(FOAM[Math.floor(rnd() * FOAM.length)]));
  }
  for (let u = pit[0] - 1; u <= pit[2] + 1; u++) for (const v of [pit[1] - 1, pit[3] + 1]) if ((u - pit[0]) % 9 !== 4) f.fill(u, L + 1, v, u, L + 2, v, rail);
  for (let v = pit[1]; v <= pit[3]; v++) for (const u of [pit[0] - 1, pit[2] + 1]) if ((v - pit[1]) % 9 !== 4) f.fill(u, L + 1, v, u, L + 2, v, rail);
  for (const [u, v, k] of [[u0 + 2, v0 + 1, "toy_blocks"], [u0 + 4, v0 + 2, "toy_bear"], [u0 + 8, v0 + 1, "toy_chest"], [u0 + 11, v0 + 2, "toy_blocks"], [u0 + 14, v0 + 1, "toy_bear"]]) put(f, u, L + 1, v, k);
  for (let u = u1 - 6; u <= u1; u += 2) { put(f, u, L + 1, v0 + 2, "kids_table", 0); put(f, u, L + 1, v0 + 3, "kids_chair", 0); put(f, u + 1, L + 1, v0 + 3, "kids_chair", 0); }
  for (let v = v0 + 6; v <= v1 - 4; v += 4) { put(f, u1 - 2, L + 1, v, "beanbag_" + ["red", "blue", "green", "yellow"][(v >> 2) % 4]); put(f, u1 - 1, L + 1, v + 1, "beanbag_" + ["blue", "yellow", "red", "green"][(v >> 2) % 4]); }
  f.fill(u1 - 6, L + 1, v1 - 1, u1, L + 3, v1 - 1, blockId("plaster_yellow")); // a painted wall with a window of sky: the story corner
  put(f, u1 - 5, L + 2, v1 - 2, "picture_sea", 0); put(f, u1 - 2, L + 2, v1 - 2, "poster_sun", 0);
  for (let u = u0 + 2; u <= u0 + 8; u++) put(f, u, L + 1, v1 - 1, u % 2 ? "counter_coral" : "counter_white", 0); // check-in desk
  staff(f, L, u0 + 5, v1 - 3, "nook_green", "play area minder");
  for (let u = u0 + 2; u <= u1 - 2; u += 3) f.set(u, L + PL - 1, v0 + 3, ID.lumen);
}

/** Command. The returns and customer service: a long desk, number tickets, a trolley return queue with stanchions, a gnome clerk, a cart of returned boxes. */
export function drawReturns(f, L) {
  const [u0, v0, u1, v1] = ZONES.returns;
  for (let u = u0 + 8; u <= u0 + 20; u++) put(f, u, L + 1, v0 + 3, u % 3 === 0 ? "counter_teal" : "counter_white", 0);
  put(f, u0 + 12, L + 2, v0 + 3, "checkout_till", 0); put(f, u0 + 17, L + 2, v0 + 3, "checkout_till", 0);
  staff(f, L, u0 + 12, v0 + 5, "nook_checkout", "returns clerk"); staff(f, L, u0 + 17, v0 + 5, "nook_checkout", "returns clerk");
  for (let v = v0 - 1 + 4; v <= v0 + 9; v++) { put(f, u0 + 9, L + 1, v + 4, "floor_arrow", 0); }
  for (const u of [u0 + 7, u0 + 21]) for (let v = v0 - 1; v <= v0 + 1; v++) f.set(u, L + 1, v + 12, blockId("fence")); // stanchions of the queue
  for (let i = 0; i < 4; i++) { put(f, u0 + 3 + i * 4, L + 1, v1 - 3, i % 2 ? "flatpack_long" : "flatpack_parcel", i & 3); put(f, u0 + 3 + i * 4, L + 2, v1 - 3, "flatpack_parcel", 0); }
  put(f, u1 - 3, L + 1, v1 - 2, "shopping_trolley", 3); put(f, u1 - 3, L + 1, v1 - 3, "shopping_trolley", 3);
  f.fill(u0 + 6, L + 1, v1, u0 + 22, L + 4, v1, blockId("plaster_white")); // back wall, with the sign
  for (let u = u0 + 8; u <= u0 + 20; u += 4) put(f, u, L + 3, v1 - 1, `aisle_sign_${((u - u0) >> 2) % 9 + 1}`, 0);
  hangLights(f, L, u0 + 2, v0 + 2, u1, v1 - 2);
}

/** Command. Five staff gnomes and five shoppers spread over the hall: small, so each column of the hall pays for its own. */
export function drawHallPeople(f, L) {
  for (const [u, v] of [[-70, 8], [-45, 6], [-38, 11], [-30, 30], [-65, 30]]) shopper(f, L, u, v);
  staff(f, L, -36, 3, "nook_home", "greeter");
}

/** Command. One checkout lane: a conveyor belt (three belt pieces), a till with a cashier behind it, a bagging shelf, a lane number sign, baskets, a hanging light. */
export function drawCheckoutLane(f, L, i) {
  const u = CHECKOUT.u0 + i * CHECKOUT.pitch;
  put(f, u, L + 1, CHECKOUT.till, "checkout_till", 2);
  for (let k = 0; k < CHECKOUT.belt; k++) put(f, u, L + 1, CHECKOUT.v0 + k, "checkout_belt", 0);
  for (let v = CHECKOUT.till; v <= CHECKOUT.v0 + CHECKOUT.belt; v++) put(f, u + 2, L + 1, v, v % 2 ? "counter_white" : "counter_teal", 3);
  put(f, u + 1, L + 1, CHECKOUT.v0 + CHECKOUT.belt + 1, "shopping_basket"); put(f, u - 1, L + 1, CHECKOUT.v0 + CHECKOUT.belt + 1, "shopping_basket");
  put(f, u + 1, L + 1, CHECKOUT.v0 + CHECKOUT.belt + 3, "flatpack_parcel", 0); // bagging shelf with the last customer's parcel
  staff(f, L, u + 1, CHECKOUT.till, "nook_checkout", i % 3 === 2 ? "self-checkout host" : "cashier");
  put(f, u, L + 6, CHECKOUT.till + 1, `aisle_sign_${i % 9 + 1}`);
  f.set(u, L + PL - 1, CHECKOUT.v0 + 1, ID.lumen);
}

/** Command. One pair of market aisles: two shelf columns back to back with their tags, end displays, a plant at each end. */
export function drawMarketPair(f, L, i, rnd) {
  const u = MARKET.u0 + i * MARKET.pitch;
  for (let v = MARKET.v0; v <= MARKET.v1; v++) {
    if (v >= MARKET.cross[0] && v <= MARKET.cross[1]) continue;
    const theme = GOODS[(i + (v > MARKET.cross[1] ? 3 : 0)) % GOODS.length];
    for (let h = 0; h < MARKET.stack; h++) { put(f, u, L + 1 + h, v, theme, 3); put(f, u + 1, L + 1 + h, v, theme, 1); }
    if (v % 4 === 0) { put(f, u, L + 1 + MARKET.stack, v, "price_tag_29", 3); put(f, u + 1, L + 1 + MARKET.stack, v, "price_tag_9", 1); }
  }
  put(f, u + 2, L + 1, MARKET.v0 - 1, rnd() < 0.5 ? "plant_blooms_red" : "plant_blooms_yellow");
  put(f, u + 2, L + 1, MARKET.v1 + 1, "flatpack_stack", 0);
  put(f, u + 2, L + 1, MARKET.cross[0] - 1, "price_tag_49", 0);
  if (i % 2 === 0) put(f, u - 1, L + 1, MARKET.cross[0], "table_round_oak");
  if (i % 3 === 0) shopper(f, L, u + 2, MARKET.v0 + 10 + i);
  if (i % 4 === 1) staff(f, L, u + 2, MARKET.cross[1] + 6, "nook_market", "stock clerk");
  hangLights(f, L, u, MARKET.v0, u + 4, MARKET.v1);
}

/** Command. The wall between market and warehouse with its opening (the cross aisle) and a sign band above it. */
export function drawPartition(f, L) {
  const white = blockId("plaster_white");
  f.fill(PARTITION.u, L + 1, 1, PARTITION.u, L + PARTITION.h, DEPTH - 1, white);
  f.fill(PARTITION.u, L + 1, RACK.cross[0], PARTITION.u, L + 4, RACK.cross[1], 0);
  f.fill(PARTITION.u, L + 5, RACK.cross[0], PARTITION.u, L + 5, RACK.cross[1], blockId("plaster_orange"));
  f.fill(PARTITION.u, L + 1, EXIT.u0 - 12, PARTITION.u, L + 4, EXIT.u0 - 12, 0); // a door-sized gap beside the exit hall for staff
}

/**
 * Command. One rack pair of the warehouse (two columns of tall rack bays back to back, seven high) with its aisle: bin tags on the posts, a hanging aisle
 * number, hanging lights, stock standing in the aisle.
 *
 * @param {number} i - pair index 0..RACK.pairs - 1
 */
export function drawRackPair(f, L, i, rnd) {
  const u = RACK.u0 + i * RACK.pitch, aisle = u + 3;
  const last = u >= LIFT.cu - 8 ? STAIR.v0 - 4 : RACK.v1; // the lift housing and the staff room take the south-east corner
  for (let v = RACK.v0; v <= last; v++) {
    if (v >= RACK.cross[0] && v <= RACK.cross[1]) continue;
    for (let h = 0; h < RACK.height; h++) { put(f, u, L + 1 + h, v, rackBay(rnd()), 3); put(f, u + 1, L + 1 + h, v, rackBay(rnd()), 1); }
    if (v % TAG_EVERY === 0) for (const dy of TAG_ROWS) { put(f, u + 2, L + dy, v, `bin_tag_${(v >> 1) % 9 + 1}`, 1); put(f, u - 1, L + dy, v, `bin_tag_${((v >> 1) + 3) % 9 + 1}`, 3); }
  }
  for (const v of [2, DEPTH - 2]) put(f, aisle, L + 7, v, `aisle_sign_${i % 9 + 1}`);
  for (const [v, key] of AISLE_STOCK) if ((v + i) % 3 !== 0 && (v < RACK.cross[0] || v > RACK.cross[1]) && v <= last) put(f, aisle, L + 1, v, key, (v + i) & 3);
  for (let v = RACK.v0 + 1; v <= RACK.v1; v += 8) f.set(aisle, L + PL - 1, v, ID.lumen);
  if (i % 3 === 1) staff(f, L, aisle, 18 + i, "nook_warehouse", "picker");
  if (i % 4 === 2) shopper(f, L, aisle, 46 + i);
}

/** Command. The open ground under the warehouse cross aisle: dark floor, hanging lights, floor arrows to the checkouts, an aisle map board. */
export function drawWarehouseFloor(f, L) {
  f.fill(PARTITION.u + 1, L, 1, HALF - 1, L, DEPTH - 1, blockId("basalt_brick"));
  hangLights(f, L, PARTITION.u + 2, RACK.cross[0] + 1, HALF - 2, RACK.cross[1] - 1);
  for (let u = PARTITION.u + 2; u <= PARTITION.u + 12; u += 3) put(f, u, L + 1, (RACK.cross[0] + RACK.cross[1]) >> 1, "floor_arrow", 3);
  f.fill(PARTITION.u + 1, L + 2, DEPTH - 1, PARTITION.u + 20, L + 3, DEPTH - 1, blockId("plaster_white")); // the pick-up counter's back board
}

/**
 * Command. A forklift: black wheels, a yellow body, a driver's seat with a roll cage of fence posts and a canopy, a mast with a pair of forks (slabs) carrying a
 * loaded pallet. Heads toward +v when `lf` is 2.
 *
 * @param {number} u - u of the left wheel
 * @param {number} v - v of the rear
 */
export function drawForklift(f, L, u, v, driver) {
  const yellow = blockId("plaster_yellow"), black = blockId("plaster_black"), fence = blockId("fence"), grey = blockId("plaster_gray");
  for (const du of [0, 1]) for (const dv of [0, 2]) f.set(u + du, L + 1, v + dv, black); // wheels
  f.fill(u, L + 2, v, u + 1, L + 2, v + 2, yellow);
  f.fill(u, L + 1, v + 1, u + 1, L + 1, v + 1, grey);
  f.fill(u, L + 3, v, u + 1, L + 3, v, black); // counterweight
  put(f, u, L + 3, v + 1, "chair_office_black", 2);
  for (const [du, dv] of [[0, 0], [1, 0], [0, 2], [1, 2]]) f.fill(u + du, L + 3, v + dv, u + du, L + 5, v + dv, fence);
  f.fill(u, L + 6, v, u + 1, L + 6, v + 2, slabId("deep_brick"));
  f.fill(u, L + 1, v + 3, u + 1, L + 5, v + 3, fence); // the mast
  for (const du of [0, 1]) f.fill(u + du, L + 2, v + 4, u + du, L + 2, v + 5, slabId("basalt_brick")); // forks
  put(f, u, L + 3, v + 4, "pallet_loaded", 0);
  if (driver) staff(f, L, u, v + 1, "nook_warehouse", "forklift driver", 3);
}

/** Command. The picking mezzanine: a grating deck over the south-west of the warehouse on posts, a stair up, a rail, pallets and a desk, hanging lights. */
export function drawMezzanine(f, L) {
  const [u0, v0, u1, v1] = [PARTITION.u + 2, DEPTH - 14, PARTITION.u + 16, DEPTH - 2], deck = blockId("iron_grating"), post = blockId("deep_brick"), fence = blockId("fence");
  for (const u of [u0, (u0 + u1) >> 1, u1]) for (const v of [v0, v1]) f.fill(u, L + 1, v, u, L + 4, v, post);
  f.fill(u0, L + 5, v0, u1, L + 5, v1, deck);
  for (let u = u0; u <= u1; u++) for (const v of [v0, v1]) f.set(u, L + 6, v, fence);
  for (let v = v0; v <= v1; v++) for (const u of [u0, u1]) f.set(u, L + 6, v, fence);
  for (let k = 0; k < 5; k++) { f.set(u1 + 1 + k, L + 1 + k, v0 + 2, blockId("deep_brick_stair_e")); f.fill(u1 + 1 + k, L + 1, v0 + 2, u1 + 1 + k, L + k, v0 + 2, post); } // the stair rises toward +u
  put(f, u0 + 2, L + 6, v0 + 2, "desk_drawers", 0); put(f, u0 + 2, L + 6, v0 + 3, "chair_office_black", 3);
  put(f, u0 + 6, L + 6, v1 - 2, "pallet_loaded", 0); put(f, u0 + 9, L + 6, v1 - 2, "flatpack_stack", 0);
  staff(f, L, u0 + 4, v0 + 3, "nook_warehouse", "stock controller", 6);
}

/** Command. The bistro at the exit: a hot dog counter with a menu board, high tables with stools, a bin, a cheerful gnome. */
export function drawBistro(f, L) {
  const [u0, v0, u1] = ZONES.bistro;
  for (let u = u0 + 1; u <= u1 - 1; u++) put(f, u, L + 1, v0 + 8, u % 2 ? "counter_coral" : "counter_white", 0);
  put(f, u0 + 2, L + 2, v0 + 8, "coffee_machine", 0); put(f, u0 + 5, L + 2, v0 + 8, "lamp_table_coral", 0);
  put(f, u0 + 1, L + 1, v0 + 9, "fridge", 0);
  staff(f, L, u0 + 3, v0 + 9, "nook_cafe", "bistro cook");
  for (const [u, v] of [[u0 + 2, v0 + 3], [u0 + 5, v0 + 3], [u0 + 2, v0 + 6]]) { put(f, u, L + 1, v, "table_side_round"); put(f, u + 1, L + 1, v, "stool_bar_steel"); put(f, u - 1, L + 1, v, "stool_bar_steel"); }
  put(f, u1, L + 1, v0 + 1, "trash_bin", 0);
  put(f, u0 + 4, L + 4, v0 + 8, "aisle_sign_1", 0);
}

/** Command. The as-is corner: a row of single odd pieces on pallets with orange price tags, a desk, a clerk; the second chance for dented furniture. */
export function drawAsIs(f, L) {
  const [u0, v0, u1] = ZONES.asis, pieces = ["sofa_blue", "armchair_red", "dresser_oak", "bookcase_white", "table_dining_birch", "chair_white", "lamp_floor_brass", "wardrobe_pine"];
  pieces.forEach((k, i) => { const u = u0 + 1 + (i % 2) * 3, v = v0 + 2 + Math.floor(i / 2) * 3; put(f, u, L + 1, v, "pallet_flat"); put(f, u, L + 2, v, k, 0); put(f, u + 1, L + 1, v, "price_tag_9", 0); });
  put(f, u1, L + 1, v0 + 1, "desk_drawers", 2); staff(f, L, u1 - 1, v0 + 1, "nook_storage", "as-is salesperson");
}

/**
 * Command. The staff door in the warehouse's south-east corner: an iron door in a white wall, a sign, a freight elevator housing, the stair down to the basement.
 * The stair is in the basement module (it needs the cut through the floor); here is the room that holds both.
 */
export function drawStaffArea(f, L) {
  const white = blockId("plaster_white"), [u0, v0] = [STAIR.u - 4, STAIR.v0 - 1], [u1, v1] = [HALF - 1, DEPTH - 1];
  f.fill(u0, L + 1, v0, u1, L + 4, v0, white); f.fill(u0, L + 1, v0, u0, L + 4, v1, white);
  f.fill(u0 + 1, L + 5, v0, u1, L + 5, v0, blockId("plaster_orange"));
  f.fill(u0, L + 1, v0 + 3, u0, L + 2, v0 + 3, 0); f.mb("door_iron", u0, L + 1, v0 + 3, 3);
  put(f, u0 + 2, L + 3, v0 + 1, "aisle_sign_9", 2);
  put(f, STAIR.u - 2, L + 1, v0 + 1, "trash_bin", 2); put(f, LIFT.cu - 3, L + 1, v0 + 1, "shopping_trolley", 2);
}

/** Command. The exit hall: the exit gap, a runner back to the car park, security gnome by the doors, an exit sign. */
export function drawExitHall(f, L) {
  f.fill(EXIT.u0, L, 1, EXIT.u1, L, 11, blockId("fluff_teal"));
  staff(f, L, EXIT.u0 - 2, 3, "nook_checkout", "security");
  for (let u = EXIT.u0; u <= EXIT.u1; u += 2) put(f, u, L + 6, 1, "aisle_sign_1", 0);
}

/**
 * Command. Adds the parts of the ground floor to the plan.
 *
 * @param {{add: Function, at: Function, frame: Function, L: number, rnd: Function}} ctx - see plan.js
 */
export function planGround({add, at, frame, L, rnd}) {
  const zone = ([u0, v0, u1, v1]) => at(u0, v0, u1, v1);
  add(zone([-60, 1, -28, 20]), b => drawHall(frame(b), L));
  add(zone([WEST.u0, 1, -61, 20]), b => drawHallPeople(frame(b), L));
  add(zone([ATRIUM.u0 - 3, ATRIUM.v0 - 2, ATRIUM.u1 + 3, ATRIUM.v1 + 2]), b => drawAtriumFloor(frame(b), L));
  add(zone(ZONES.playpit), b => drawPlayArea(frame(b), L, rnd(1, 0, 0)));
  add(zone(ZONES.returns), b => drawReturns(frame(b), L));
  for (let i = 0; i < CHECKOUT.count; i++) { const u = CHECKOUT.u0 + i * CHECKOUT.pitch; add(zone([u - 1, 1, u + 2, 11]), b => drawCheckoutLane(frame(b), L, i)); }
  for (let i = 0; i < MARKET.pairs; i++) { const u = MARKET.u0 + i * MARKET.pitch; add(zone([u - 1, MARKET.v0 - 1, u + 3, MARKET.v1 + 1]), b => drawMarketPair(frame(b), L, i, rnd(2, i, 0))); }
  add(zone([PARTITION.u, 1, PARTITION.u, DEPTH - 1]), b => drawPartition(frame(b), L));
  add(zone([PARTITION.u + 1, 1, HALF - 1, DEPTH - 1]), b => drawWarehouseFloor(frame(b), L));
  for (let i = 0; i < RACK.pairs; i++) { const u = RACK.u0 + i * RACK.pitch; add(zone([u - 1, 1, u + 4, DEPTH - 1]), b => drawRackPair(frame(b), L, i, rnd(3, i, 0))); }
  for (const [u, v, driver] of [[PARTITION.u + 3, RACK.cross[0] + 1, true], [60, RACK.cross[0] + 2, false], [42, 12, true], [64, 46, false]]) add(zone([u, v, u + 1, v + 5]), b => drawForklift(frame(b), L, u, v, driver));
  add(zone([PARTITION.u + 1, DEPTH - 15, PARTITION.u + 24, DEPTH - 1]), b => drawMezzanine(frame(b), L));
  add(zone(ZONES.bistro), b => drawBistro(frame(b), L));
  add(zone(ZONES.asis), b => drawAsIs(frame(b), L));
  add(zone([STAIR.u - 6, STAIR.v0 - 2, HALF - 1, DEPTH - 1]), b => drawStaffArea(frame(b), L));
  add(zone([EXIT.u0 - 4, 1, EXIT.u1 + 1, 12]), b => drawExitHall(frame(b), L));
}
