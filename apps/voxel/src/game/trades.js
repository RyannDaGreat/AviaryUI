/**
 * Gnome trading for brass coins: a storekeeper sells its shop theme's stock, any other gnome trades what its job makes and needs (shops/jobtrades.js).
 * Storekeepers in towns and the city district have a shop theme and sell that theme's stock.
 */
import {ITEM} from "./items.js";
import {TRINKETS} from "./finds/items.js";
import {FURNITURE_SHOPS} from "./furniture/shops.js";
import {MILITARY_SHOPS} from "./military/shops.js";
import {ARMORY_SHOPS} from "./weapons/armory.js";
import {NIGHT_SHOPS} from "./sundries/nightwares.js";
import {FEN_SHOPS} from "./wild/fen_shop.js";
import {KEEPER_SHOPS} from "./wild/keeper_shops.js";
import {MINE_SHOPS} from "./deepmine/shops.js";
import {KINDS} from "./shops/kinds.js";
import {offersOfKind, reprice} from "./shops/offers.js";
import {jobOffers} from "./shops/jobtrades.js";
import {folkShops} from "./deep/folk/roles.js";
import {AIRPORT_SHOPS} from "./airport/shops.js";

const sell = (coins, item, n) => ({give: ["gnome_coin", coins], get: [item, n]});
const buy = (item, n, coins) => ({give: [item, n], get: ["gnome_coin", coins]});

/**
 * Shop themes of the towns, the city and the villages: the name on the sign and the stock, one per shop kind of shops/kinds.js (the catalog
 * holds the stock; the prices come from the one table, shops/value.js). Each shop sells every `sells` offer and buys every `buys` offer.
 * Keys are used by the structure code (structures/townparts.js) to dress each shop. `kind` is the catalog row.
 */
export const SHOPS = {};
for (const k of KINDS) { const {sells, buys} = offersOfKind(k); SHOPS[k.key] = {name: k.name, tunic: k.tunic, kind: k, sells, buys}; }
/** Pure function. Collectors pay brass coins for every trinket of the vaults. @example trinketBuys().length // 7 */
const trinketBuys = () => TRINKETS.map(([key, , coins]) => buy(key, 1, coins));
// Shops that are people, not buildings (`special`): Pell the cartographer and the road caravans. Towns do not draw these.
SHOPS.cartographer = {name: "Pell's Maps", tunic: "#2f7f8a", special: true, sells: [sell(8, "wayfarer_map", 1), sell(3, "pointer", 1), sell(10, "spyglass", 1)], buys: [...trinketBuys(), buy("lens_fragment", 1, 4)]};
// The teller of a tower bank (structures/towerlife.js): pays well for every trinket, sells a little copper and light.
SHOPS.banker = {name: "Tower Bank", tunic: "#2f3f5c", special: true, sells: [sell(4, "copper_ingot", 2), sell(4, "iron_ingot", 2)], buys: [...trinketBuys(), buy("copper_lump", 3, 2)]};
Object.assign(SHOPS, FURNITURE_SHOPS); // the Nookery departments (furniture/shops.js; all special)
Object.assign(SHOPS, MILITARY_SHOPS); // the gunsmith of the gun shop (military/shops.js)
Object.assign(SHOPS, ARMORY_SHOPS); // the Armory keeper of the Front and the carriers: sells for Supply Credits (weapons/armory.js)
Object.assign(SHOPS, NIGHT_SHOPS); // the traders of the night markets (sundries/nightwares.js; all special)
Object.assign(SHOPS, FEN_SHOPS); // the hermit of the Moonspore Fen (wild/fen_hermit.js; special)
Object.assign(SHOPS, KEEPER_SHOPS); // the keepers of the other rare vivid biomes: Toadcap Hollow, Bloom Meadow, Blossom Dell (wild/vivid_keepers.js; special)
Object.assign(SHOPS, MINE_SHOPS); // the assay office of the Deep Mine (deepmine/shops.js; special)
Object.assign(SHOPS, AIRPORT_SHOPS); // the cafe, the shop, the pilot, the ground crew and the tower of the airport (airport/shops.js; all special)
Object.assign(SHOPS, folkShops()); // the traders of the cave folk camps in the nooks (deep/folk/roles.js; all special)
SHOPS.caravan = {name: "Caravan Wares", tunic: "#b8743a", special: true, sells: [sell(2, "trail_loaf", 3), sell(1, "torch", 12), sell(1, "rope", 6), sell(4, "bridge_roll", 1), sell(8, "wayfarer_map", 1)], buys: trinketBuys()};
for (const shop of Object.values(SHOPS)) if (shop.special) { shop.sells = reprice(shop.sells); shop.buys = reprice(shop.buys); } // one table for every price (shops/value.js)
/** Pure function. Shop theme keys of the town shops, in a fixed order. @example SHOP_KEYS[0] // "bakery" */
export const SHOP_KEYS = Object.keys(SHOPS).filter(k => !SHOPS[k].special);

/**
 * Pure function. The offers of a gnome at neutral prices. A storekeeper with a shop theme offers that theme's stock; any other gnome offers what its
 * job trades (shops/jobtrades.js), and a gnome with no job is a plain villager. The same every time for the same arguments.
 *
 * @param {number} id - the gnome's numeric id (kept for callers; the offers no longer depend on it)
 * @param {string} [shop] - shop theme key from SHOPS
 * @param {number} [day] - whole days since the world began (shops whose stock rotates)
 * @param {string} [job] - key of JOB_TRADES, used when there is no shop (default: a plain villager)
 * @returns {Array<{give: [string, number], get: [string, number]}>}
 *
 * @example tradesFor(1, "bakery")[0].get[0] // "trail_loaf"
 * @example tradesFor(1, null, 0, "fisher")[0].get[0] // "raw_fish"
 * @example tradesFor(1, null, 0, "farmer").some(o => o.get[0] === "wheat") // true
 */
export function tradesFor(id, shop, day = 0, job = "resident") {
  if (shop) {
    const s = SHOPS[shop];
    if (!s) throw new Error(`unknown shop theme "${shop}"`);
    if (s.kind?.rotate) { const o = offersOfKind(s.kind, day); return [...o.sells, ...o.buys]; } // a stock that changes by day (the Linking Book Shop)
    return [...s.sells, ...s.buys];
  }
  const {sells, buys} = jobOffers(job);
  return [...sells, ...buys];
}

/** Pure function. Item ids of an offer. @example tradeIds({give: ["gnome_coin", 1], get: ["torch", 8]}).get.n // 8 */
export const tradeIds = o => ({give: {id: ITEM[o.give[0]], n: o.give[1]}, get: {id: ITEM[o.get[0]], n: o.get[1]}});
