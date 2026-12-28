/**
 * Hailing a passing shuttle. The shuttles crossing the sky (traffic.js) are drawn only, so there is nothing to fly into; what a pilot can do is call
 * one on the radio. A ship held at the helm in the air, within HAIL_RANGE of a shuttle, presses the hail key: the shuttle's hauler answers and opens a
 * trade window (the game's own, as any trader's) that sells what a ship needs on a long trip (fuel, cells) and buys what the other worlds give
 * (the Space Outfitter's list), at the neutral prices of the one price table (shops/value.js). The shuttle keeps flying; the call is over when the
 * window closes.
 */
import {sellOffer, buyOffer} from "../shops/offers.js";
import {KIND} from "../shops/kinds.js";
import {hash3, rand01} from "../noise.js";

/**
 * Blocks within which a pilot can hail a shuttle. A shuttle is 19 blocks long, so at this range it still shows as a clear shape (about 2.4 degrees),
 * which is what the hint promises: call the ship you can see.
 */
export const HAIL_RANGE = 450;
/** What a hauler sells to a ship in the air: goods of the Space Outfitter's list that keep a ship flying (item, amount per offer). */
const SELLS = [["fuel_can", 1], ["power_cell", 2]];
/** Haul lines, one per shuttle by its lane: what it carries and where from. */
const HAULS = ["Hauling ice from the Frost Cube", "Hauling ore from the Moon", "Carrying seed crates from the Garden Cube", "Carrying pearl crates from the Tide Cube", "Running mail to the Orbital Station", "Hauling glass from the launch yard"];
/** The compass words of a heading in eighth turns, counter-clockwise seen from above (yaw 0 flies toward -z, so north; yaw a quarter turn flies west). */
const COMPASS = ["north", "northwest", "west", "southwest", "south", "southeast", "east", "northeast"];

/**
 * Pure function. The nearest ship to a place, within a range, or null.
 *
 * @param {Array<{x: number, y: number, z: number}>} ships - the shuttles in the sky (traffic.js)
 * @param {number[]} pos - [x, y, z] world blocks
 * @param {number} [range] - blocks
 * @returns {{ship: object, distance: number}|null}
 * @example nearestShip([{x: 100, y: 900, z: 0}, {x: 0, y: 900, z: 300}], [0, 900, 0]) // {ship: {x: 100, y: 900, z: 0}, distance: 100}
 * @example nearestShip([{x: 9000, y: 900, z: 0}], [0, 900, 0]) // null
 */
export function nearestShip(ships, pos, range = HAIL_RANGE) {
  let best = null;
  for (const ship of ships) {
    const distance = Math.hypot(ship.x - pos[0], ship.y - pos[1], ship.z - pos[2]);
    if (distance < range && (!best || distance < best.distance)) best = {ship, distance};
  }
  return best;
}

/**
 * Pure function. What the hauler says about itself: a title and lines for the trade window.
 *
 * @param {{lane: string, yaw: number}} ship
 * @returns {{title: string, lines: string[]}}
 * @example cardOf({lane: "0,1,1", yaw: 0}).lines[1] // "Flying north. No time to land, but I can trade across the gap."
 */
export function cardOf(ship) {
  const eighths = Math.round(ship.yaw / (Math.PI / 4)), way = COMPASS[((eighths % 8) + 8) % 8];
  const haul = HAULS[Math.floor(rand01(hash3(...ship.lane.split(",").map(Number), 7)) * HAULS.length)];
  return {title: "Passing shuttle, hauler", lines: [`${haul}.`, `Flying ${way}. No time to land, but I can trade across the gap.`]};
}

/**
 * Query. What a hauler trades: fuel and cells for coins, and the goods of the other worlds bought for coins, at neutral prices.
 * @returns {Array<{give: [string, number], get: [string, number]}>}
 * @example tradeOffers().some(o => o.get[0] === "fuel_can") // true
 */
export function tradeOffers() {
  return [...SELLS.map(([item, n]) => sellOffer(item, n)), ...KIND.spaceoutfit.buys.map(item => buyOffer(item))];
}
