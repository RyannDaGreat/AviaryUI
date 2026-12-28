/**
 * The street market of a Lantern City (owner msg 144: "a street market"; review289 idea 20): a paved block of two rows of awning stalls with an aisle between them,
 * a basin and lamps down the middle. Each of the six stalls has a gnome shopkeeper with a shop theme (trades.js SHOP_KEYS, the same keepers the market towns have):
 * walk up and right click to buy and sell. The block frame is 17 wide, like the city's gardens (city.js).
 *
 * Every seller has a front of its own (shops/fronts.js: stall, tent, cart or booth, each rolled from the block's hash and the seller's place); the layout is the only thing here.
 */
import {ID} from "../blocks.js";
import {pick, makeFrame} from "./kit.js";
import {drawLamp} from "./buildings.js";
import {frontSpec, drawFront} from "../shops/fronts.js";
import {CANOPIES} from "./villages/items.js";
import {SHOP_KEYS} from "../trades.js";
import {cityHash} from "./citybuildings.js";
import {hash3} from "../noise.js";

/** Hash salt of the stalls' fronts (shops/fronts.js). */
const MARKET_SALT = 7312;
/** Half width of the block frame. */
const HALF = 8;
/** Stalls per row, the distance between their middles, and the rows' stall middle lines (local v): the north row is turned to face south, the south row faces north. */
const STALLS_PER_ROW = 3, STALL_PITCH = 5, ROW_NORTH = -5, ROW_SOUTH = 5;
/** Cells of clear air above the floor. */
const CLEAR = 12;
/** Floor blocks, a chequer of two stones, and the share (percent) of the second one scattered over the first. */
const FLOOR = [ID.stone_brick, ID.chalk_brick], FLOOR_MIX = 35;
/** Lamp posts down the aisle (local u, v; clear of the basin) and the basin's half width. */
const LAMPS = [[-7, 0], [-3, 0], [3, 0], [7, 0]], BASIN = 1;

/**
 * Pure function. The stalls of the market: where each stands (local u, v of the block frame), which way it is turned (0 faces north, 2 south) and its shop theme.
 *
 * @param {number} seed - the block's hash
 * @returns {{u: number, v: number, turns: number, shop: string, canopy: string[]}[]} six stalls: the north row first, left to right
 *
 * @example marketStalls(7).length // 6
 * @example new Set(marketStalls(7).map(s => s.shop)).size // 6 (no theme twice)
 * @example marketStalls(7).map(s => [s.u, s.v, s.turns]).slice(0, 3) // [[-5, -5, 2], [0, -5, 2], [5, -5, 2]]
 */
export function marketStalls(seed) {
  const out = [], start = seed >>> 3;
  [[ROW_NORTH, 2], [ROW_SOUTH, 0]].forEach(([v, turns], row) => {
    for (let i = 0; i < STALLS_PER_ROW; i++) {
      const n = row * STALLS_PER_ROW + i;
      out.push({u: (i - 1) * STALL_PITCH, v, turns, shop: pick(SHOP_KEYS, start + n), canopy: pick(CANOPIES, (seed >>> 5) + n * 3)});
    }
  });
  return out;
}

/**
 * Command. Draws a street market block (17 x 17, centred on the frame): cobbles, six stalls with shopkeepers, a basin and lamps in the aisle.
 *
 * @param {object} b - column builder
 * @param {object} f - block frame (structures/kit.js makeFrame), 17 wide
 * @param {number} L - ground y
 * @param {number} seed - the block's hash
 */
export function drawStreetMarket(b, f, L, seed) {
  f.fill(-HALF, L + 1, -HALF, HALF, L + CLEAR, HALF, 0, id => id !== 0);
  for (let u = -HALF; u <= HALF; u++) for (let v = -HALF; v <= HALF; v++) f.set(u, L, v, FLOOR[cityHash(seed, u, v) < FLOOR_MIX ? 1 : 0]);
  for (const s of marketStalls(seed)) {
    const g = makeFrame(b, f.wx(s.u, s.v), f.wz(s.u, s.v), (f.rot + s.turns) & 3);
    drawFront(g, L, frontSpec(s.shop, hash3(seed, s.u, s.v, MARKET_SALT), "market"));
  }
  f.fill(-BASIN, L, -BASIN, BASIN, L, BASIN, ID.water_8);
  f.set(0, L + 1, 0, ID.moonlamp);
  for (const [u, v] of LAMPS) drawLamp(f, u, L, v);
}
