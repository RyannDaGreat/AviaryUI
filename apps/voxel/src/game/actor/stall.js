/**
 * A stall with a person behind it: the keeper's REAL pack is the stock, so the player's trade (game.js `trade`, the game's offers `{give, get}`) works through the keeper's hands
 * instead of a vending machine. The offers get the game's own two hooks, `blocked()` (asked before the trade) and `done()` (after it): no keeper within reach of the player means no
 * trade ("Nobody is at the stall"), a keeper without the goods or without room for the payment means no trade, and when the trade happens the keeper's pack gives the goods and takes the payment.
 * Nothing says who owns the stock: the keeper holds it (custody), and the event `hooks.handed` carries both names.
 */
import {REACH} from "../blockwork.js";
import {ITEM} from "../items.js";
import {sellerProblem} from "../exchange.js";
import {eyeOf, distance, blockedBetween} from "./reach.js";
import {takeStacks, putStacks} from "./carry.js";
import {personName, PERSON_CENTRE} from "./actor.js";

/** How far below the top of a person's body their eyes are, in blocks: the point a buyer looks at over a counter. */
const HEAD_BELOW_TOP = 0.2;
/** The text when no keeper can be reached. */
export const NOBODY = "Nobody is at the stall";

/**
 * Query. The player as a person for `Actor.give` / `Actor.trade` (a pack and a body to reach).
 *
 * @param {{inventory: object, player: {body: object}}} g - the game
 * @returns {{inv: object, body: object, name: string}}
 *
 * @example playerPerson(g).name // "the player"
 */
export const playerPerson = g => ({inv: g.inventory, body: g.player.body, name: "the player"});

/**
 * Pure function. The cells of a stall's counter column: the cell at the stall place's `target` (x, z), from the keeper's feet to their head. A deal across the stall is a deal over its own counter, so these cells do not
 * block the sight of a deal (any other block does).
 *
 * @param {number[]} target - [x, z] of the stall place's target (the counter), world coordinates
 * @param {{y: number, h: number}} body - the keeper's body: feet height and height
 * @returns {Array<{x: number, y: number, z: number}>}
 *
 * @example counterCells([854.5, 352.5], {y: 41, h: 1.8}) // [{x: 854, y: 41, z: 352}, {x: 854, y: 42, z: 352}]
 */
export function counterCells([tx, tz], {y, h}) {
  const low = Math.floor(y), high = Math.floor(y + h - HEAD_BELOW_TOP); // the cells the keeper's body fills
  return Array.from({length: high - low + 1}, (_, i) => ({x: Math.floor(tx), y: low + i, z: Math.floor(tz)}));
}

/**
 * Query. Why a keeper is not within the player's reach and in view of the eye, in words; null when they are. THE one test of a deal at a stall: the player's buy and sell and the villager's shop all ask it (keeperReached is its yes/no).
 *
 * @param {import("./actor.js").Actor} keeper
 * @param {number[]} eye - [x, y, z] of the customer's eye
 * @param {Array<{x: number, y: number, z: number}>} [except] - cells that do not block sight: the keeper's own counter (counterCells)
 * @returns {string|null}
 *
 * @example keeperReachWhy(keeper, [0.5, 42, 0.5]) // null when the keeper is within reach and in view; "too far from Tomas Stone" or "a block is in the way" otherwise
 */
export function keeperReachWhy(keeper, eye, except = []) {
  const {x, y, z, h} = keeper.body, at = [x, y + PERSON_CENTRE, z], head = [x, y + h - HEAD_BELOW_TOP, z];
  if (distance(eye, at) > REACH.survival) return `too far from ${personName(keeper)}`;
  return !blockedBetween(keeper.getBlock, eye, at, except) || !blockedBetween(keeper.getBlock, eye, head, except) ? null : `a block is in the way of ${personName(keeper)}`; // the counter in front of the keeper hides their middle from a buyer 3 blocks away, not their head: seeing either is seeing them
}

/**
 * Query. Whether a keeper is within the player's reach and in view of the player's eye.
 *
 * @param {import("./actor.js").Actor} keeper
 * @param {number[]} eye - [x, y, z] of the customer's eye
 * @param {Array<{x: number, y: number, z: number}>} [except] - cells that do not block sight (the keeper's own counter)
 * @returns {boolean}
 */
export const keeperReached = (keeper, eye, except) => keeperReachWhy(keeper, eye, except) === null;

/**
 * Command (makes new offers; the offers' hooks change the keeper's pack when the player trades). The game's offers backed by a keeper's pack.
 *
 * @param {() => import("./actor.js").Actor|null} keeperOf - the keeper now behind the stall, or null when nobody is
 * @param {Array<{give: [string, number], get: [string, number]}>} offers - from the buyer's side, as trades.js
 * @param {{inventory: object, player: {body: object, eye: number[]}}} g - the game (the customer is the player)
 * @returns {Array<object>} the offers with `blocked()` and `done()`
 *
 * @example stallOffers(() => keeper, [{give: ["copper_coin", 12], get: ["wheat", 4]}], g)[0].blocked() // "" when the keeper is near and has 4 wheat
 */
export function stallOffers(keeperOf, offers, g) {
  return offers.map(offer => ({
    ...offer,
    blocked: () => {
      const keeper = keeperOf();
      if (!keeper || !keeperReached(keeper, g.player.eye)) return NOBODY;
      const why = sellerProblem(keeper.inv, offer);
      return why ? `${personName(keeper)} ${why}` : offer.blocked?.() ?? "";
    },
    done: () => {
      const keeper = keeperOf(), [giveKey, giveN] = offer.give, [getKey, getN] = offer.get;
      takeStacks(keeper.inv, getKey, getN); // the goods leave the keeper's hands (the game's trade put them in the player's)
      if (putStacks(keeper.inv, [{id: ITEM[giveKey], n: giveN}])) throw new Error("stall: the keeper's pack lost room between the check and the trade"); // checked in blocked(): cannot happen
      keeper.handed(playerPerson(g), [{spec: getKey, n: getN}], [{spec: giveKey, n: giveN}]);
      offer.done?.();
    },
  }));
}
