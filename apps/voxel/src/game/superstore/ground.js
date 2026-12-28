/**
 * The ground floor of the Nookery: entrance hall, checkouts, marketplace of small goods, and the self-serve warehouse with tall racks.
 * Every function draws one zone into the store frame (layout.js) at ground level L, furnishes it and places its storekeeper gnomes.
 */
import {blockId, put} from "../furniture/place.js";
import {hangLights} from "./shell.js";
import {HALL, ZONES, RACK, ENTRANCE, DEPTH, HALF, LANES, FLIGHT_V0} from "./layout.js";

/** Goods module pieces, one theme per shelf aisle. */
const GOODS = ["goods_mugs", "goods_towels", "goods_plants", "goods_candles", "goods_pans", "goods_toys"];
/** Market shelves: first pair u, pair pitch (two shelf columns plus a three block aisle), pairs, rows along v, the cross aisle, stack height. */
const MARKET = {u0: -26, pitch: 5, pairs: 7, v0: 13, v1: 32, cross: [22, 24], stack: 2};
/** Checkouts: first belt u, pitch (customer lane, belt, cashier lane, partition), count, v of the till, belt length, and v of the cashier. */
const CHECKOUT = {u0: -25, pitch: 4, count: 5, till: 4, belt: 3, v0: 5};
/** Rack bay variants and their shares in percent (cumulative). */
const RACK_BAYS = [["rack_bay_boxes", 35], ["rack_bay_stock", 55], ["rack_bay_long", 75], ["rack_bay", 100]];
/** Spacing of the bin tags along a rack (every n-th bay) and the rows (y above the floor) they hang at. */
const TAG_EVERY = 2, TAG_ROWS = [1, 3];
/** Parcels and pallets standing in an aisle: v and piece. */
const AISLE_STOCK = [[5, "flatpack_parcel"], [10, "pallet_loaded"], [14, "flatpack_stack"], [23, "flatpack_long"], [26, "flatpack_parcel"], [30, "pallet_loaded"]];
/** Warehouse partition (wall between market and warehouse) and its opening along v. */
const PARTITION = {u: 9, v0: 16, v1: 20, h: 4};

/** Pure function. Rack bay piece by a random float. @example rackBay(0.1) // "rack_bay_boxes" */
export const rackBay = x => RACK_BAYS.find(([, share]) => x * 100 < share)[0];

/** Command. Spawns a storekeeper gnome standing on the floor at (u, v) with a shop theme. */
const keeper = (f, L, u, v, shop) => f.spawn("gnome", u, L + 1, v, {shop});

/** Command. The entrance hall: teal runner from the doors to the escalators, trolleys, plants, customer service desk, children's corner. */
export function drawHall(f, L) {
  const teal = blockId("fluff_teal");
  f.fill(ENTRANCE.u0 + 1, L, 1, ENTRANCE.u1 - 1, L, FLIGHT_V0 - 1, teal);
  for (let v = 3; v <= 8; v++) put(f, HALL.u0 + 1, L + 1, v, "shopping_trolley", 1);
  put(f, HALL.u0 + 2, L + 1, 3, "shopping_basket"); put(f, HALL.u0 + 2, L + 1, 4, "shopping_basket");
  for (const [u, v, k] of [[-44, 10, "plant_palm"], [-30, 2, "plant_ficus"], [-30, 10, "plant_monstera"], [-44, 34, "plant_bamboo"], [-29, 34, "plant_palm"]]) put(f, u, L + 1, v, k);
  for (const u of [-31, -38]) { put(f, u, L + 1, 6, "bench_cushion", 0); }
  for (let v = 20; v <= 25; v++) put(f, HALL.u0 + 1, L + 1, v, v % 2 ? "counter_teal" : "counter_white", 1);
  put(f, HALL.u0 + 1, L + 2, 22, "coffee_machine", 1); put(f, HALL.u0 + 1, L + 2, 24, "clock_light", 1);
  keeper(f, L, HALL.u0, 22, "nook_home");
  f.fill(-44, L, 28, -39, L, 33, blockId("fluff_yellow"));
  for (const [u, v, k] of [[-43, 29, "toy_blocks"], [-41, 31, "toy_bear"], [-44, 33, "toy_chest"], [-40, 29, "kids_table"], [-39, 31, "beanbag_blue"], [-42, 32, "beanbag_red"]]) put(f, u, L + 1, v, k);
  put(f, -40, L + 1, 30, "kids_chair", 3); put(f, -39, L + 1, 29, "kids_chair", 3);
  put(f, LANES.up, L + 6, FLIGHT_V0 - 2, "aisle_sign_1");
  hangLights(f, L, HALL.u0 + 2, 2, HALL.u1, DEPTH - 2);
}

/** Command. Five checkouts side by side: belt and till on the shop side, a partition between lanes, a cashier gnome behind every till. */
export function drawCheckouts(f, L) {
  for (let i = 0; i < CHECKOUT.count; i++) {
    const u = CHECKOUT.u0 + i * CHECKOUT.pitch;
    put(f, u, L + 1, CHECKOUT.till, "checkout_till", 2);
    for (let k = 0; k < CHECKOUT.belt; k++) put(f, u, L + 1, CHECKOUT.v0 + k, "checkout_belt", 0);
    for (let v = CHECKOUT.till; v <= CHECKOUT.v0 + CHECKOUT.belt; v++) put(f, u + 2, L + 1, v, v % 2 ? "counter_white" : "counter_teal", 3);
    put(f, u + 1, L + 1, CHECKOUT.v0 + CHECKOUT.belt + 1, "shopping_basket"); put(f, u - 1, L + 1, CHECKOUT.v0 + CHECKOUT.belt + 1, "shopping_basket");
    keeper(f, L, u + 1, CHECKOUT.till, "nook_checkout");
    put(f, u, L + 6, CHECKOUT.till + 1, `aisle_sign_${i + 1}`);
  }
  hangLights(f, L, ZONES.checkouts[0], 2, ZONES.checkouts[2], ZONES.checkouts[3]);
}

/** Command. The marketplace: aisles of goods shelves in pairs, a cross aisle, shelf tags, end displays, shopkeepers. */
export function drawMarket(f, L, rnd) {
  for (let i = 0; i < MARKET.pairs; i++) {
    const u = MARKET.u0 + i * MARKET.pitch;
    for (let v = MARKET.v0; v <= MARKET.v1; v++) {
      if (v >= MARKET.cross[0] && v <= MARKET.cross[1]) continue;
      const theme = GOODS[(i + (v > MARKET.cross[1] ? 3 : 0)) % GOODS.length];
      for (let h = 0; h < MARKET.stack; h++) { put(f, u, L + 1 + h, v, theme, 3); put(f, u + 1, L + 1 + h, v, theme, 1); }
      if (v % 4 === 0) { put(f, u, L + 1 + MARKET.stack, v, "price_tag_29", 3); put(f, u + 1, L + 1 + MARKET.stack, v, "price_tag_9", 1); }
    }
    put(f, u + 2, L + 1, MARKET.v0 - 1, rnd() < 0.5 ? "plant_blooms_red" : "plant_blooms_yellow");
    put(f, u + 2, L + 1, MARKET.v1 + 1, "flatpack_stack", 0);
    if (i % 2 === 0) put(f, u - 1, L + 1, MARKET.cross[0], "table_round_oak");
  }
  for (const [u, v] of [[-23, 23], [-8, 23], [6, 23]]) keeper(f, L, u, v, "nook_market");
  hangLights(f, L, ZONES.market[0], ZONES.market[1] + 2, ZONES.market[2], ZONES.market[3]);
}

/** Command. The partition wall between market and warehouse, with an opening and a sign above it. */
export function drawPartition(f, L) {
  const white = blockId("plaster_white"), h = 6;
  f.fill(PARTITION.u, L + 1, 1, PARTITION.u, L + h, DEPTH - 1, white);
  f.fill(PARTITION.u, L + 1, PARTITION.v0, PARTITION.u, L + PARTITION.h, PARTITION.v1, 0);
  f.fill(PARTITION.u, L + PARTITION.h + 1, PARTITION.v0, PARTITION.u, L + PARTITION.h + 1, PARTITION.v1, blockId("plaster_orange"));
}

/**
 * Command. One rack pair of the warehouse (two columns of tall rack bays back to back, five high) with its aisle: bin tags on the posts, a hanging aisle
 * number, hanging lights, stock standing in the aisle.
 *
 * @param {number} i - pair index 0..RACK.pairs - 1
 */
export function drawRackPair(f, L, i, rnd) {
  const u = RACK.u0 + i * RACK.pitch, aisle = u + 3;
  for (let v = RACK.v0; v <= RACK.v1; v++) {
    if (v >= RACK.cross[0] && v <= RACK.cross[1]) continue;
    for (let h = 0; h < RACK.height; h++) { put(f, u, L + 1 + h, v, rackBay(rnd()), 3); put(f, u + 1, L + 1 + h, v, rackBay(rnd()), 1); }
    if (v % TAG_EVERY === 0) for (const dy of TAG_ROWS) { put(f, u + 2, L + dy, v, `bin_tag_${(v >> 1) % 9 + 1}`, 1); put(f, u - 1, L + dy, v, `bin_tag_${((v >> 1) + 3) % 9 + 1}`, 3); }
  }
  for (const v of [2, DEPTH - 2]) put(f, aisle, L + 6, v, `aisle_sign_${i + 1}`);
  for (const [v, key] of AISLE_STOCK) if ((v + i) % 3 !== 0) put(f, aisle, L + 1, v, key, (v + i) & 3);
  for (let v = RACK.v0 + 1; v <= RACK.v1; v += 8) f.set(aisle, L + 6, v, blockId("lumen"));
  if (i === 1 || i === 5) keeper(f, L, aisle, 18, "nook_warehouse");
}

/** Command. The open ground under the warehouse and its cross aisle: dark floor, hanging lights along the cross aisle. */
export function drawWarehouseFloor(f, L) {
  f.fill(PARTITION.u + 1, L, 1, HALF - 1, L, DEPTH - 1, blockId("basalt_brick"));
  hangLights(f, L, PARTITION.u + 2, RACK.cross[0] + 1, HALF - 2, RACK.cross[1] - 1);
}
