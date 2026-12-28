/**
 * The storekeepers of the Nookery, the flat-pack superstore: one shop theme per department. trades.js merges these into SHOPS (all `special`, so
 * towns never dress a shop with them; the superstore draws them itself). The price of a piece in brass coins comes from its recipe: one coin per
 * two units of material, never less than two.
 */
import {CATALOG, pieceOf} from "./catalog.js";
import {FURNITURE_KINDS} from "./multi.js";

/** Name of the store. Invented; teal and coral are its colours. */
export const STORE_NAME = "IKEA";
/** Coins asked per unit of material value, and the value of one ingredient (planks, fluff and fiber 1; iron, copper, glass, clay 2). */
const COIN_PER_VALUE = 0.5, VALUE_OF = {iron_ingot: 2, copper_ingot: 2, glass: 2, clay: 2, lens: 2, lumen: 3, coal: 1, stone: 1, stone_brick: 1};
/** Cheapest price. */
const MIN_PRICE = 2;

/**
 * Pure function. Price in brass coins of a piece, from its recipe.
 *
 * @example priceOf(pieceOf("chair_oak")) // 3
 */
export const priceOf = p => Math.max(MIN_PRICE, Math.ceil(p.recipe.reduce((sum, [k, n]) => sum + (VALUE_OF[k] ?? 1) * n, 0) * COIN_PER_VALUE));

/** Query. The recipe holder of a key: a catalogue piece or a multiblock kind (multi.js). Throws for an unknown key. */
const specOf = key => FURNITURE_KINDS.find(k => k.key === key) ?? pieceOf(key);
const sell = key => ({give: ["gnome_coin", priceOf(specOf(key))], get: [key, 1]});
const sellMany = (coins, key, n) => ({give: ["gnome_coin", coins], get: [key, n]});
const keysWhere = test => CATALOG.filter(p => p.recipe && test(p)).map(p => p.key);
const starts = (...prefixes) => keysWhere(p => prefixes.some(x => p.key.startsWith(x)));
const pick = (list, n) => list.filter((_, i) => i % Math.max(1, Math.floor(list.length / n)) === 0).slice(0, n);

/** Department definitions: shop key, sign name, tunic colour, the pieces on sale. */
const DEPARTMENTS = [
  ["nook_seating", "IKEA Sofas And Chairs", "#2a8c8a", [...pick(starts("sofa_"), 6), ...starts("armchair_").slice(0, 3), "chair_oak", "chair_white", "chair_cushion_blue", "stool_oak", "bench_oak", "ottoman_blue", "beanbag_red"]],
  ["nook_beds", "IKEA Beds", "#e0673c", ["crib", "nightstand_oak", "nightstand_white"]],
  ["nook_storage", "IKEA Storage", "#2a8c8a", [...starts("wardrobe_"), ...starts("dresser_").slice(0, 3), ...starts("bookcase_").slice(0, 3), ...starts("shelf_cubes_").slice(0, 2), "shoe_rack", "toy_chest", "trunk", "filing_cabinet", "coat_rack"]],
  ["nook_tables", "IKEA Tables And Desks", "#e0673c", [...starts("table_dining_").slice(0, 4), ...starts("table_coffee_"), "table_round_oak", "table_side_oak", "table_console", "desk_oak", "desk_pc_white", "desk_drawers", "kids_table"]],
  ["nook_kitchen", "IKEA Kitchens", "#2a8c8a", [...starts("counter_").slice(0, 6), "sink_kitchen_white", "stove", "fridge", "cabinet_wall_white", "range_hood", "microwave", "kitchen_island", "coffee_machine"]],
  ["nook_lights", "IKEA Lamps", "#e0673c", [...starts("lamp_"), "candle_holder", "fireplace"]],
  ["nook_green", "IKEA Plants", "#2a8c8a", [...starts("plant_").slice(0, 12), "planter_box", "hanging_plant"]],
  ["nook_home", "IKEA Home Bits", "#e0673c", [...starts("rug_"), ...starts("curtain_").slice(0, 4), ...starts("picture_"), "clock_dark", "mirror", "cushion_red", "cushion_teal", "poster_sun"]],
  ["nook_bath", "IKEA Bathrooms", "#2a8c8a", ["sink_bath", "toilet", "shower_cabin", "washing_machine", "laundry_basket", "towel_rail_teal", "mirror_white"]],
];

/** Shop themes for trades.js: {key: {name, tunic, special, sells, buys}}. */
export const FURNITURE_SHOPS = Object.fromEntries(DEPARTMENTS.map(([key, name, tunic, pieces]) => [key, {name, tunic, special: true, sells: pieces.map(sell), buys: [{give: ["fiber", 12], get: ["gnome_coin", 2]}, {give: ["hide", 3], get: ["gnome_coin", 2]}]}]));
FURNITURE_SHOPS.nook_market = {name: "IKEA Marketplace", tunic: "#e0673c", special: true, buys: [{give: ["fiber", 12], get: ["gnome_coin", 2]}],
  sells: [...starts("goods_").map(sell), ...starts("price_tag_").slice(0, 1).map(sell), sell("shopping_trolley"), sell("shopping_basket"), sell("flatpack_parcel"), sell("flatpack_stack"), sell("floor_arrow")]};
FURNITURE_SHOPS.nook_warehouse = {name: "IKEA Warehouse Desk", tunic: "#2a8c8a", special: true, buys: [{give: ["fiber", 12], get: ["gnome_coin", 2]}],
  sells: [sell("flatpack_long"), sell("flatpack_tall"), sell("flatpack_parcel"), sell("pallet_flat"), sell("pallet_loaded"), sell("rack_bay"), sell("rack_bay_boxes"), ...starts("aisle_sign_").slice(0, 3).map(sell), sell("bin_tag_1")]};
FURNITURE_SHOPS.nook_cafe = {name: "IKEA Cafe", tunic: "#e0673c", special: true, buys: [],
  sells: [sellMany(1, "trail_loaf", 2), sellMany(1, "jelly_pop", 3), sellMany(2, "grilled_chop", 2), sellMany(1, "berries", 8), sellMany(2, "glow_stew", 1)]};
FURNITURE_SHOPS.nook_checkout = {name: "IKEA Checkout", tunic: "#e0673c", special: true, buys: [{give: ["fiber", 12], get: ["gnome_coin", 2]}, {give: ["hide", 3], get: ["gnome_coin", 2]}, {give: ["feather", 6], get: ["gnome_coin", 1]}],
  sells: [sell("shopping_basket"), sell("price_tag_9"), sell("floor_arrow"), sell("bin_tag_1")]};
/** One in this many kinds of a department with many colours is sold (the rest are made at the bench). */
const KIND_STEP = {nook_seating: 2, nook_tables: 2};
/**
 * Query. The offers of the multiblock kinds (beds, long sofas, tall wardrobes...) of a department. Their items exist only after the spawn eggs are registered
 * (summon/register.js), which is after this file runs, so that file appends these offers to the shops and prices them then.
 *
 * @param {string} department - shop key @returns {Array<{give: [string, number], get: [string, number]}>}
 * @example kindOffers("nook_beds").map(o => o.get[0]).includes("bed_bunk") // true
 */
export const kindOffers = department => FURNITURE_KINDS.filter(k => k.department === department).filter((_, i) => i % (KIND_STEP[department] ?? 1) === 0).map(k => sell(k.key));
/** Shop keys of the departments, in the order the showroom and the marketplace use them. */
export const DEPARTMENT_KEYS = DEPARTMENTS.map(d => d[0]);
