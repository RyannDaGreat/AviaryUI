/**
 * Villagers buy at a stall with their own body and their own coin, by the same sale the player makes (stallsale.js exchange: coin from pack to pack, goods from the keeper's pack to the buyer's pack). The sim says who still wants food (people().wants:
 * the household's food gap, the holder of the household only); a person who wants food and sees a stall with a keeper standing at it and food on it walks there (duty "shop", day/emergent.js addDuty), buys at the keeper's own ask,
 * and carries it home to the house crate (duty "stow"; the pack desk tells the sim: pack_down to "store"). Nobody there: they see a closed stall and leave; they may come back another day. No town pays, nothing is made out of nothing.
 * Near and far: at the stall the buyer's coin becomes the coin items of their pack (sim command shop_open), the sale is one sim command (stall_deal) with the keeper's open-stall record lowered by the same, and what is left of the coin goes back (shop_close),
 * all in one step of the code with no wait between the sale and the close, so a sim step cannot fall in the middle. Needs a sim that lists shop_open, shop_close, stall_deal and the pack commands (v9 with the packs switch).
 *
 * Glossary: shopper = a villager on the duty "shop"; wants = people().wants {meals}; trip = one visit to one stall, once per sim day at most (RETRY_DAYS); stow = putting the shopping in the house crate.
 * Every value not taken from the game is invented and not approved by the owner.
 */
import {GOOD, ID, G, mealsPerUnit as simMealsPerUnit} from "../v9/data.js";
import {ITEM} from "../../items.js";
import {blocks} from "../../blocks.js";
import {GOOD_ITEM} from "./goods.js";
import {eyeOf, distance, nearestPoint} from "../../actor/reach.js";
import {REACH} from "../../blockwork.js";
import {keeperReached, keeperReachWhy} from "../../actor/stall.js";
import {DAY_SECONDS} from "../../weather/model.js";
import {personName} from "../../actor/actor.js";
import {currentOf, BLOCK_WAIT} from "./day/run.js";
import {housePlaces} from "./places.js";
import {SPRINT_BLOCKED} from "./day/hunger.js";
import {StallDesk, exchange, exchangeWhy, tillCoins, COIN_VALUE, coinWords, putAtStall, takeAtStall, settle, purseOf, valueOf} from "./stallsale.js";
import {hasTabAsk, payNow, creditOf, CENTI_PER_COPPER} from "./tabdesk.js";
import {buyCost, stallCost} from "./contracts.js";
import {lotUnits, lotTaken, lotWorth} from "../v9/lots.js";
import {roomFor} from "./crewstock.js";
import {inventoryOver} from "../../inventory.js";
import {endFailedJob} from "../persongone.js";
import {buyWords, FOOD_GOODS, isHungry, TAB_REFUSED} from "./day/unfed.js";
import {StallLine} from "./stallline.js";

/** The sim commands a shopper needs. */
const COMMANDS = ["shop_open", "shop_close", "stall_deal"];
/** Sim days after a trip before the same person goes again (a person who found the stall closed, or could not pay, comes back the next day). Invented, not approved by the owner. */
export const RETRY_DAYS = 1;
/** KEEPER1 (switch ID.v9.keeper1): the share of the day (0 = dawn) a buyer waits for a market stall to open before he takes a door sale. Invented, not approved by the owner (the first 0.4 of the day is the stretch the stall duty stands in, tests/frontier_farmstall.mjs). */
export const MARKET_WAIT_UNTIL = 0.4;
/** Blocks from a seller's body a door customer stands (inside the stall reach of actor/stall.js keeperReached). Invented, not approved by the owner. */
const DOOR_GAP = 1;
/** The words of a shopper's body at the day's tasks (peoplecard.js shows `doing`). */
const STOW_DOING = "is putting the shopping away";
const WAITS_FOR_COUNT = "waits to be counted in before he puts the shopping in the crate"; // the card note of a shopper the sim has not marked near yet (stow)
/** The person with a pack and a body that a stall sale takes as the buyer (like actor/stall.js playerPerson). */
const buyerPerson = actor => ({inv: actor.inv, body: actor.body, name: personName(actor)});
/** Why a buyer found the stall changed: the keeper is out of their reach (the buyer was pushed off, or the seller walked on). */
const REACH_LOST = "the keeper is out of reach";
/** Pure function. The items of a coin-kind object as `{key, n}` lists. @example itemsOf({copper_coin: 7}) // [{key: "copper_coin", n: 7}] */
const itemsOf = coins => Object.entries(coins).map(([key, n]) => ({key, n}));

/**
 * Pure function. Whether a sim lists the commands a shopper needs.
 * @param {string[]|undefined} capabilities
 * @example hasShopping(["stall_open", "shop_open", "shop_close", "stall_deal"]) // true
 * @example hasShopping(["stall_open"]) // false
 */
export const hasShopping = capabilities => COMMANDS.every(c => (capabilities ?? []).includes(c));

/**
 * Near-pure function (reads the homeBake switch). The meals of food in one unit of a good (0 for a good that is not food). With homeBake a unit of wheat is food at its baked value (the sim's mealsPerUnit: a loaf is 3 wheat; the household bakes it at home, v9/sim.js bakeHome), as the far sim's bids count it.
 * @example mealsPerUnit("bread") // 2.5 (the sim's table)
 * @example mealsPerUnit("stone") // 0
 * @example mealsPerUnit("grain") // 0 without homeBake (wheat is not eaten raw); with homeBake and the kiln: the baked value, a third of a loaf's meals
 */
export const mealsPerUnit = good => (ID.v9.homeBake && G[good] !== undefined ? simMealsPerUnit(G[good]) : GOOD[good]?.food ?? 0);

/**
 * Pure function. Whether a good is a meal a person eats as it is: its pack item is a food (day/unfed.js FOOD_GOODS: bread). Raw fish (it needs a kiln) and wheat grain (it is baked first) are NOT meals, whatever `mealsPerUnit` credits them: a shop that counts them sends a hungry person to a stall for food he cannot eat (owner: villagers eat only what a player can eat).
 * @param {string} [good]
 * @returns {boolean}
 * @example isMeal("bread") // true
 * @example isMeal("fish") // false (raw fish)
 * @example isMeal("grain") // false
 * @example isMeal(undefined) // false
 */
export const isMeal = good => FOOD_GOODS.includes(good);

/**
 * Pure function. The words for a shopper whose pack holds fewer of a bought good than the shopping says when he reaches the crate: a meal was eaten on the way (day/packmeal.js), any other good was taken from the pack by something the pack's own booked uses did (the words do not guess what).
 * @param {string} name @param {string} good @param {number} units - bought @param {number} held - still in the pack
 * @returns {string}
 * @example shortWords("Gus", "bread", 2, 0) // "Gus ate 2 of the 2 bread on the way home"
 * @example shortWords("Gus", "wood", 2, 0) // "Gus carries 2 of the 2 wood fewer than bought: the pack's booked uses took them on the way home"
 */
export const shortWords = (name, good, units, held) => isMeal(good) ? `${name} ate ${units - held} of the ${units} ${good} on the way home` : `${name} carries ${units - held} of the ${units} ${good} fewer than bought: the pack's booked uses took them on the way home`;

/**
 * Pure function. The stall to buy food at: the open stall that sells a meal the cheapest (ask per meal), among those with food on them. Null when none.
 * @param {Array<{id: number, good: string, ask: number, stock: number}>} stalls
 * @returns {{id: number, good: string, ask: number, stock: number}|null}
 * @example cheapestMeal([{id: 1, good: "bread", ask: 5, stock: 3}, {id: 2, good: "fish", ask: 2, stock: 4}]).id // 1 (raw fish is no meal: isMeal)
 * @example cheapestMeal([{id: 1, good: "stone", ask: 1, stock: 9}]) // null (stone is not food)
 */
export const cheapestMeal = stalls => stalls.filter(s => s.stock > 0 && isMeal(s.good)).sort((a, b) => a.ask / mealsPerUnit(a.good) - b.ask / mealsPerUnit(b.good))[0] ?? null;

/**
 * Pure function. What a person wants of one good, as order lines {units (whole), bid (coin per unit at most)}: an errand names the units and pays any price (bid Infinity: a person sent for a block needs it); food is the household's meal gap in
 * units at its food bid (people().wants); any other good is the household's orders for it (people().wantsGoods). Empty when they want none.
 * @param {{wants?: {meals: number, bids?: Object<string, number>}|null, wantsGoods?: {good: string, units: number, bid: number}[]}} person
 * @param {string} good @param {{good: string, units: number}} [errand]
 * @returns {{units: number, bid: number}[]}
 * @example linesFor({wantsGoods: [{good: "stone", units: 2, bid: 0.3, kind: "upkeep"}]}, "stone") // [{units: 2, bid: 0.3}]
 * @example linesFor({wants: {meals: 5, bids: {bread: 2.6}}}, "bread") // [{units: 2, bid: 2.6}]  (5 meals at 2.5 a unit)
 * @example linesFor({wants: {meals: 5, bids: {bread: 2.6, grain: 0}}}, "grain") // []  (no order for grain: it is not eaten raw)
 * @example linesFor({}, "stone", {good: "stone", units: 3}) // [{units: 3, bid: Infinity}]
 * @example linesFor({}, "stone", {good: "stone", units: 1, bid: 0.8}) // [{units: 1, bid: 0.8}]  (a hole line, holebuy.js: he pays no more than it is worth to him)
 * @example linesFor({wantsGoods: []}, "stone") // []
 */
export function linesFor(person, good, errand) {
  if (errand?.good === good) return [{units: errand.units, bid: errand.bid ?? Infinity}];
  const eaten = hungerLines(person, good);
  return eaten.length ? eaten : (person.wantsGoods ?? []).filter(x => x.good === good && x.units > 0).map(({units, bid}) => ({units, bid})); // a food that is not eaten can still be an input (a baker's grain: wantsGoods kind "input")
}

/**
 * Pure function. The lines of a hungry person for a food: the meal gap in units at the household's bid for that food. Empty for a good that is no food, no gap, or a food the household has no order for
 * (the sim's bid is 0 for grain it does not bake: it is not eaten raw; mind7's hungry shopper who bought grain and stayed hungry). These are bought at the ask whatever the bid (hunger); any other line is tested against its bid (takeFor).
 * @param {{wants?: {meals: number, bids?: Object<string, number>}|null}} person @param {string} good
 * @returns {{units: number, bid: number}[]}
 * @example hungerLines({wants: {meals: 5, bids: {bread: 2.6}}}, "bread") // [{units: 2, bid: 2.6}]
 * @example hungerLines({wants: {meals: 5, bids: {grain: 0}}}, "grain") // []
 * @example hungerLines({wants: {meals: 5}}, "stone") // []
 */
export function hungerLines(person, good) {
  if (!mealsPerUnit(good) || !person.wants) return [];
  const bid = person.wants.bids?.[good];
  return bid !== undefined && bid <= 0 ? [] : [{units: unitsFor(person.wants.meals, good, Infinity), bid: bid ?? 0}];
}

/**
 * Pure function. What a buyer takes at a stall: the units, or the reason in words. A buyer takes what they want (no more than the stall holds), but a good priced under a copper a unit is sold in lots (v9/lots.js): they take a lot
 * only when it is worth a copper to them. A good that is not food is not bought for more than it is worth to them (lotWorth against stallCost): the most units that stay worth their price.
 * @param {{units: number, bid: number}[]} lines what the buyer wants (linesFor) @param {number} ask coin per unit @param {number} stock units on the stall @param {boolean} [food] food is bought at the ask whatever the bid (hunger) @param {string} [name] the good, for the words @param {boolean} [tabs] a price under a copper goes on a tab (tabdesk.js): no lots, the price is exact
 * @returns {{qty: number}|{why: string}}
 * @example takeFor([{units: 2, bid: 3}], 1.2, 10, false) // {qty: 2}
 * @example takeFor([{units: 1, bid: 0.3}], 0.3, 30, false, "stone") // {why: "they would not give a copper for stone (4 for a copper, and the 1 they want are worth less)"}
 * @example takeFor([{units: 4, bid: 0.3}], 0.3, 30, false) // {qty: 4}
 * @example takeFor([{units: 3, bid: 1}], 2, 10, false, "plank") // {why: "too dear: 1 plank are worth less to them than the 2 copper the stall asks"}
 * @example takeFor([], 1, 10, false) // {why: "they want none"}
 * @example takeFor([{units: 1, bid: 0.3}], 0.3, 30, false, "stone", true) // {qty: 1} (on a tab one stone at 0.3 is a sale)
 */
export function takeFor(lines, ask, stock, food = false, name = "units", tabs = false) {
  const wantsAll = lines.reduce((sum, l) => sum + l.units, 0), wanted = Math.min(wantsAll, stock), lot = tabs ? 1 : lotUnits(ask), cost = q => (tabs ? q * ask : stallCost(q, ask)); // on a tab (tabdesk.js) a price under a copper is paid exactly: no lots
  if (!wantsAll) return {why: "they want none"};
  if (wanted < lot) {
    if (lot > stock) return {why: `only ${stock} ${name} on the stall, and it is sold ${lot} for a copper`};
    if (!lotTaken(lines, lot)) return {why: `they would not give a copper for ${name} (${lot} for a copper, and the ${wantsAll} they want are worth less)`};
  }
  let qty = Math.max(wanted, lot);
  if (!food) { while (qty > lot && lotWorth(lines, qty) < cost(qty)) qty--; if (lotWorth(lines, qty) < cost(qty)) return {why: `too dear: ${qty} ${name} are worth less to them than the ${+cost(qty).toFixed(2)} copper the stall asks`}; }
  return {qty};
}

/**
 * Pure function. Every good a person has for sale: the headline `forSale` first, then the other goods of the sim's `lists`. No `forSale` (null) is no listing at all (the sim's own views agree: no `forSale` means empty `lists`).
 * A stall sells every good that lies on it (main's ruling 12-30, not approved by the owner): a woodcutter who lists grain and wood has both here; `forSale` alone is the headline and hid his wood from every buyer.
 * @param {{lists?: {good: string, units: number}[], forSale?: {good: string, units: number}|null}} person
 * @example listsOfPerson({forSale: {good: "wood", units: 60}, lists: [{good: "wood", units: 60}, {good: "grain", units: 4}]}).map(s => s.good) // ["wood", "grain"]
 * @example listsOfPerson({forSale: {good: "bread", units: 2}}).length // 1 (a hand-made view with no `lists`)
 * @example listsOfPerson({forSale: null, lists: [{good: "grain", units: 4}]}).length // 0
 */
export const listsOfPerson = person => (person.forSale ? [person.forSale, ...(person.lists ?? []).filter(x => x.good !== person.forSale.good)] : []);

/**
 * Pure function. Whether a person wants the good of a sale at all (their order lines for it are not empty): a door sale has no ask to test before the walk, the price is tested at the seller (takeFor).
 * @example takeable({wantsGoods: [{good: "plank", units: 1, bid: 3}]}, {good: "plank"}) // true
 * @example takeable({wantsGoods: []}, {good: "plank"}) // false
 * @example takeable({}, {good: "plank"}, {good: "plank", units: 2}) // true
 */
export const takeable = (person, sale, errand) => linesFor(person, sale.good, errand).length > 0;

/**
 * Pure function. What a shopper puts in the house crate and what stays in his pack: the crate takes what it has room for (27 slots of 64 is a hard limit of the container), the rest is kept in the pack, a named case and no error.
 * @param {number} held - units the pack holds of the good @param {number} room - units the crate has room for (crewstock.js roomFor)
 * @returns {{put: number, kept: number}}
 * @example stowPlan(143, 0) // {put: 0, kept: 143}: a full crate takes nothing
 * @example stowPlan(143, 100) // {put: 100, kept: 43}
 * @example stowPlan(5, 64) // {put: 5, kept: 0}
 */
export const stowPlan = (held, room) => ({put: Math.min(held, room), kept: Math.max(0, held - room)});

/**
 * Pure function. Whether two people (people() views) are of one household: the same head (a person with no head is their own head), as the sim's tab rule reads it (v9/tabs.js headOf).
 * @param {{id: number, home?: {head: number|null}}} a @param {{id: number, home?: {head: number|null}}} b
 * @returns {boolean}
 * @example sameHousehold({id: 5, home: {head: 3}}, {id: 3, home: {head: null}}) // true (5's head is 3; 3 is their own head)
 * @example sameHousehold({id: 5, home: {head: 3}}, {id: 8, home: {head: 8}}) // false
 * @example sameHousehold({id: 5}, {id: 5}) // true
 */
export const sameHousehold = (a, b) => (a.home?.head ?? a.id) === (b.home?.head ?? b.id);

/**
 * Pure function. Whether a good is an input of the person's own trade (the sim's wantsGoods kind "input": a baker's grain). A trip is once a day, so the trade's input goes before the household's food (market12: Milo Drummond, a baker with 60 coin, spent his one trip on another baker's bread and never bought grain; not approved by the owner).
 * @param {{wantsGoods?: {good: string, units: number, kind?: string}[]}} person @param {string} good
 * @returns {boolean}
 * @example isInput({wantsGoods: [{good: "grain", units: 245, kind: "input"}]}, "grain") // true
 * @example isInput({wantsGoods: [{good: "plank", units: 1, kind: "upkeep"}]}, "plank") // false
 * @example isInput({}, "grain") // false
 */
export const isInput = (person, good) => !!person.wantsGoods?.some(x => x.good === good && x.kind === "input" && x.units > 0);

/**
 * Pure function. The stall to buy at: the open stall with stock whose good the person wants and takes (takeFor), errand first, then an input of their trade (isInput), then food (the cheapest meal), then the cheapest other good by ask. Null when none.
 * @param {Array<{id: number, good: string, ask: number, stock: number}>} stalls (ShopDesk.stallsIn) @param {object} person (people() view) @param {{good: string, units: number}} [errand]
 * @returns {{id: number, good: string, ask: number, stock: number}|null}
 * @example pickStall([{id: 1, good: "stone", ask: 0.3, stock: 9}], {wantsGoods: [{good: "stone", units: 1, bid: 0.3}]}) // null (one stone is worth 0.3 of a copper: no lot is taken)
 * @example pickStall([{id: 1, good: "stone", ask: 0.3, stock: 9}], {}, {good: "stone", units: 3}).id // 1 (a person sent for stone takes a lot)
 * @example pickStall([{id: 1, good: "bread", ask: 5, stock: 3}, {id: 2, good: "plank", ask: 2, stock: 4}], {wants: {meals: 2.5, bids: {bread: 9}}, wantsGoods: [{good: "plank", units: 1, bid: 3}]}).good // "bread"
 * @example pickStall([{id: 1, good: "bread", ask: 5, stock: 3}, {id: 2, good: "grain", ask: 0.5, stock: 40}], {wants: {meals: 2.5, bids: {bread: 9}}, wantsGoods: [{good: "grain", units: 30, bid: 1, kind: "input"}]}).good // "grain" (a baker's trip is for his flour)
 */
export function pickStall(stalls, person, errand, tabs = false) {
  const ok = s => s.stock > 0 && "qty" in takeFor(linesFor(person, s.good, errand), s.ask, s.stock, hungerLines(person, s.good).length > 0, s.good, tabs);
  const rank = s => (errand?.good === s.good ? 0 : isInput(person, s.good) ? 1 : mealsPerUnit(s.good) > 0 ? 2 : 3);
  const perUnit = s => (mealsPerUnit(s.good) > 0 ? s.ask / mealsPerUnit(s.good) : s.ask);
  const candidates = errand ? stalls.filter(s => s.good === errand.good) : stalls; // a person sent for a good goes to a seller of THAT good: with the bread stall refusing him (he owes its keeper) he does not walk to a stone stall (mind14: Glenrock day 2, a hungry man walked to buy stone, 3313 s to the first bite)
  return candidates.filter(ok).sort((a, b) => rank(a) - rank(b) || perUnit(a) - perUnit(b))[0] ?? null;
}

/**
 * Pure function. The spot a customer stands at: across the counter from where the keeper stands (the keeper's spot mirrored in the place they face).
 * @param {{spot: number[], target: number[]}} place - the keeper's stall place, spot and target as [x, z]
 * @returns {number[]} [x, z]
 * @example customerSpot({spot: [10.5, 20.5], target: [10.5, 19.5]}) // [10.5, 18.5]
 */
export const customerSpot = ({spot, target}) => [2 * target[0] - spot[0], 2 * target[1] - spot[1]];

/**
 * Pure function. Whole units that cover `meals` of food in a good, no more than the stall holds.
 * @example unitsFor(5, "bread", 10) // 2 (5 meals at 2.5 a unit)
 * @example unitsFor(5, "bread", 1) // 1 (only one on the stall)
 */
export const unitsFor = (meals, good, stock) => Math.min(stock, Math.ceil(meals / mealsPerUnit(good)));

/**
 * Query. A place for a duty that follows a person: asked with the body every frame (day/tasks.js placeFor), it stands DOOR_GAP behind the seller wherever their body is now; when the seller has no body (gone in) it stays where they were last seen.
 * @param {{mob: {body: {x: number, z: number}}}} seller - the seller's entry @param {string} doing @returns {Function} place (with `doing` on it, which the day's card reads)
 * @example followSeller({mob: {body: {x: 5, z: 7}}}, "is buying bread from Ann")().spot // [5, 8]
 */
export function followSeller(seller, doing) {
  let last = seller.mob.body;
  const place = () => { last = seller.mob?.body ?? last; return {doing, spot: [last.x, last.z + DOOR_GAP], target: [last.x, last.z], hidden: false}; };
  return Object.assign(place, {doing});
}

/**
 * Pure function. Whether a body is within the player's reach of a block cell (the same test as Actor.mustTouch: the nearest point of the cell from the eye, REACH.survival; sight is not tested here, a blocked put refuses loudly).
 * @param {{x: number, y: number, z: number}} body - the body box @param {{x: number, y: number, z: number}} cell - an aimed block
 * @returns {boolean}
 * @example crateReached({x: 5.5, y: 40, z: 5.5}, {x: 6, y: 40, z: 6}) // true
 * @example crateReached({x: 5.5, y: 40, z: 5.5}, {x: 30, y: 40, z: 6}) // false
 */
export const crateReached = (body, cell) => { const eye = eyeOf(body); return distance(eye, nearestPoint(cell, eye)) <= REACH.survival; };

/**
 * Query. A place for a buyer's trip to a stall, asked with the body every frame (day/tasks.js placeFor): the cell he holds in the line, and before he holds one (the claim starts at first sight of the stall: ShopDesk.sightClaims) the customer spot in front of the counter.
 * @param {{claimOf: Function}} line - the StallLine @param {number} id - the buyer @param {{spot: number[], target: number[]}} place - the keeper's stall place @param {string} doing - the card words @returns {Function} place (with `doing` on it, which the day's card reads, and `spot` = the customer spot, which the retry guard compares)
 * @example stallPlace({claimOf: () => undefined}, 7, {spot: [10.5, 20.5], target: [10.5, 19.5]}, "is buying grain")().spot // [10.5, 18.5]
 * @example stallPlace({claimOf: () => ({cell: [11.5, 18.5]})}, 7, {spot: [10.5, 20.5], target: [10.5, 19.5]}, "is buying grain")().spot // [11.5, 18.5]
 */
export function stallPlace(line, id, place, doing) {
  const front = customerSpot(place), at = () => ({doing, spot: line.claimOf(id)?.cell ?? front, target: place.target, hidden: false});
  return Object.assign(at, {doing, spot: front}); // `spot` on the function: emergent.js offerDuties asks place.spot for refusedPlace (the retry guard after a dropped walk) and run.js drop records it; without it a stall trip lost that guard
}

export class ShopDesk {
  /** @param {object} rt - the FrontierRuntime (stalls, packs, avatars, actors, sim, state) */
  constructor(rt) {
    this.rt = rt;
    this.target = new Map(); // person id -> keeper id the trip goes to
    this.over = new Map(); // person id -> why the trip is over (read by the duty's stops)
    this.unreached = new Map(); // person id -> game seconds when he first could not reach or see the stall's keeper (waitUnreached)
    this.tried = new Map(); // person id -> sim day of their last trip
    this.toldNoFood = new Map(); // person id -> sim day they last said no one sells food (once a day: no flapping)
    this.toldStall = new Map(); // person id -> sim day they last said they hold a stall's goods and so make no trip (once a day)
    this.toldBlocked = new Map(); // person id -> sim day they last said a block is between them and the house crate (once a day)
    this.carrying = new Map(); // person id -> [{good, units}] bought and not yet in the house crate
    this.errands = new Map(); // person id -> {good, units, state: "waiting" | "carrying" | "done", bought} an errand sent by errand() (a person, a good, units)
    this.line = new StallLine(rt); // the buyers' own cells at a stall, and whose turn it is (stallline.js)
    this.toldNoPlace = new Map(); // person id -> sim day they last said a stall had no place for them (once a day: no flapping)
    this.purse = new Set(); // person ids whose pack holds their purse as coin items right now (between shop_open and putCoinBack): no door stall opens on them
    this.busy = new Set(); this.failed = new Set(); this.goneWords = [];
    this.said = []; // the words of a trip that bought nothing (a test reads them; a card could show them)
  }

  /** Query. The sim day (the snapshot's). @returns {number} */
  day() { return this.rt.state.snap.day; }

  /**
   * Query. The open stalls of a town whose keeper stands at their post, as {id, good, ask, stock}. With a `shopper` (an entry) the stalls of the shopper's own household are left out: one household is one purse, nobody buys from it or owes it (v9/tabs.js; mind13: Glenrock day 4, a tab_sale between two of one household threw).
   * @param {number} townId @param {object} [shopper] - the buyer's entry
   */
  stallsIn(townId, shopper) {
    const out = [];
    for (const [id, rec] of this.rt.stalls.open) {
      if (rec.town !== townId || this.rt.stalls.busy.has(id) || this.rt.stalls.paused.has(id) || !StallDesk.selling(rec.entry)) continue;
      if (shopper && sameHousehold(shopper.person, this.rt.avatars.entries.get(id)?.person ?? rec.entry.person)) continue;
      out.push({id, good: rec.good, ask: rec.ask, stock: this.rt.stalls.onStall(rec)});
    }
    return out;
  }

  /**
   * Query. Whether the buyer was refused at this offer (the unfed desk's memory: day/unfed.js wasRefused). A runtime built without the unfed desk (the shop's own tests) remembers no refusals.
   * @param {number} id - the buyer @param {{id: number, good: string, ask: number|null, stock?: number}} offer @returns {boolean}
   * @example desk.refusedAt(7, {id: 3, good: "bread", ask: null}) // true after a trip of person 7 to seller 3 bought nothing (unfed or stock errand), else false
   */
  refusedAt(id, offer) { return !!this.rt.unfed?.wasRefused(id, offer); }

  /**
   * Query. Whether a person is hungry (the bar at the level where the player cannot sprint) and the town's stock holds a whole serving of the dish they would eat (emergent.js decideMeal's test, claims aside): then home is where they eat, not a seller.
   * @param {object} e - the person's entry @returns {boolean}
   * @example desk.hungryWithFoodAtHome({bar: {hunger: 2}, person, town: {stock: {bread: 5}}}) // true when the person eats bread
   */
  hungryWithFoodAtHome(e) {
    if (!e.bar || e.bar.hunger > SPRINT_BLOCKED) return false;
    return !!this.rt.avatars.emergent.mealAtHome(e); // the day's own test (emergent.js mealAtHome: a real food item with a whole serving left today, never grain): the same answer the meal itself gives
  }

  /**
   * Query. The seller to buy food from where they are (no stall needed): a person of the shopper's town, not of their household, with a body out (not asleep) and food of their own listed for sale (the sim's `forSale`).
   * Never one who is mid-trip themselves (busy): their pack holds their purse as coin items, and a door stall opened on it would take the stall's coin and the purse together (shop_close then says the pack's coin is not the sim's: found by tests/frontier_nonfoodbuy.mjs).
   * The one nearest the shopper by body (the first when the shopper has no body yet); null when nobody is there.
   * @param {object} shopper - the shopper's entry
   * @param {{good: string, units: number, state: string, bought: number}|undefined} [errand] - the errand the answer is for: the shopper's active one by default; a LOOK (unfed.js offersFor) passes a plain probe object, so it makes no errand and clears no `tried` gate
   * @returns {{entry: object, good: string, units: number}|null}
   * @example desk.doorSeller(entry) // {entry: <the baker's entry>, good: "bread", units: 3}
   * @example desk.doorSeller(entry, {good: "bread", units: 1, state: "waiting", bought: 0}) // the same answer as with a real errand for 1 bread, nothing changed
   */
  doorSeller(shopper, errand = this.activeErrand(shopper.person.id)) {
    const at = shopper.mob?.body, away = s => (at ? Math.hypot(s.mob.body.x - at.x, s.mob.body.z - at.z) : 0), found = [];
    for (const s of this.rt.avatars.entries.values()) {
      if (s === shopper || this.busy.has(s.person.id) || s.town.id !== shopper.town.id || !this.rt.stalls.alive(s) || !s.mob?.body || /asleep/.test(s.mob.doing ?? "") || StallDesk.selling(s)) continue; // a keeper at his stall is bought from at the stall's customer spot (pickStall), never at the door: the spot behind him is behind his counter, out of his sight (market20: 8 person-hours a day of buyers standing there, never reached)
      if ((s.places?.homeLot && s.places.homeLot === shopper.places?.homeLot) || sameHousehold(s.person, shopper.person)) continue; // the household's own food is not bought from itself
      for (const sale of listsOfPerson(s.person)) if (sale.units > 0 && (!errand || sale.good === errand.good) && takeable(shopper.person, sale, errand) && !this.refusedAt(shopper.person.id, {id: s.person.id, good: sale.good, ask: null})) found.push({entry: s, good: sale.good, units: sale.units}); // every good they list: a woodcutter's wood behind his grain
    }
    const rank = s => (errand?.good === s.good ? 0 : isInput(shopper.person, s.good) ? 1 : 2); // the errand first (as pickStall does), then the input of the trade, then the nearest of anything he might take
    return found.sort((a, b) => rank(a) - rank(b) || away(a.entry) - away(b.entry))[0] ?? null;
  }

  /**
   * Query. KEEPER1 (ID.v9.keeper1): whether a buyer waits for the market instead of taking a door sale now: no open stall lists a good he can take, but a person of another household with a stall place lists one (his stall duty will open it), it is before MARKET_WAIT_UNTIL in the day, and the buyer is not hungry (a hungry person does not wait; the unfed duty and the door serve him). Off (false) with the switch off.
   * @param {object} e - the buyer's entry @param {object[]} open - the open stalls (stallsIn) @param {object|undefined} errand @returns {boolean}
   */
  marketDue(e, open, errand) {
    if (!ID.v9.keeper1 || this.rt.clock % 1 >= MARKET_WAIT_UNTIL || isHungry(e.bar)) return false;
    const mine = sale => (!errand || sale.good === errand.good) && sale.units > 0 && takeable(e.person, sale, errand);
    if (open.some(s => mine(s))) return false;
    return [...this.rt.avatars.entries.values()].some(s => s !== e && s.town.id === e.town.id && s.places?.stall && !sameHousehold(s.person, e.person) && this.rt.stalls.alive(s) && listsOfPerson(s.person).some(mine));
  }

  /**
   * Query. The duty "shop" for the day's addDuty: wants = go to a stall when the sim says the person's household wants food, they have not been today, and a keeper stands at a stall with food; else to the seller where they are (doorSeller: a sale does not need a stall); stops when the trip is over.
   * @returns {{id: string, wants: Function, stops: Function}}
   */
  shopDuty() {
    return {
      id: "shop",
      wants: e => {
        const id = e.person.id, last = this.tried.get(id);
        if (this.over.has(id)) this.over.delete(id); // a stale ending from the last trip
        this.reached(id); // a stale wait from the last trip
        const errand = this.activeErrand(id);
        if (!(e.person.wants || e.person.wantsGoods?.length || errand) || this.failed.has(id) || this.carrying.has(id) || (last !== undefined && this.day() - last < RETRY_DAYS)) return null;
        if (!errand && this.hungryWithFoodAtHome(e)) return null; // the ruling: a hungry person eats at home when home has a meal (the hunger stop sends them: day/tasks.js needStop), and buys only when it has none
        const open = this.stallsIn(e.town.id, e).filter(s => !this.noPlaceAt(e, this.rt.stalls.open.get(s.id).entry) && !this.refusedAt(id, s)); // (wasRefused: a seller that refused him is not walked to again: the unfed duty picks an offer by what it remembers, but this duty chose the seller by itself and went back to the refuser, errand after errand) a stall with no cell for him is passed over, with the reason said: he goes to another seller he knows, or to a door
        const stall = pickStall(open, e.person, errand, hasTabAsk(this.rt.state.capabilities)), keeper = stall && this.rt.stalls.open.get(stall.id).entry;
        if (!keeper?.places?.stall) {
          this.line.release(id);
          if (this.marketDue(e, this.stallsIn(e.town.id, e), errand)) return null; // KEEPER1: the market first, a door sale when no stall lists the good
          const door = this.doorSeller(e), body = door?.entry.mob.body;
          if (!door) { if (errand || e.person.wants) this.sayNoFood(e, errand); return null; }
          this.target.set(id, {door: door.entry.person.id, good: door.good});
          return followSeller(door.entry, buyWords(errand, door.good, door.entry.person.name, "door") ?? `is buying ${door.good} from ${door.entry.person.name}`); // a place that is asked again every frame: the seller walks on
        }
        this.target.set(id, stall.id);
        return stallPlace(this.line, id, keeper.places.stall, buyWords(errand, stall.good, keeper.person.name, "stall") ?? `is buying ${stall.good} at the stall`); // no cell yet: the claim is made at first sight of the stall (sightClaims)
      },
      feeds: true, // buying food is how a hungry person eats: hunger does not stop this duty (emergent.js stopRule)
      stops: e => this.over.get(e.person.id) ?? this.doorGone(e) ?? this.hungerEnds(e),
      reached: e => this.doorReached(e),
    };
  }

  /**
   * Query. The good a person's running shopping trip goes for: the door's good, or the open stall's good. Undefined when no trip runs or the stall is closed.
   * @param {number} id - the shopper @returns {string|undefined}
   * @example desk.tripGood(7) // "fireworks" (a door trip), or "bread" (a stall trip)
   */
  tripGood(id) {
    const target = this.target.get(id);
    return typeof target === "object" ? target.good : this.rt.stalls.open.get(target)?.good;
  }

  /**
   * Command. A starving person does not finish a trip for a good that is not food: when an unfed errand (day/unfed.js: he is hungry and goes for food) is active and his running trip goes for another, non-food good, the trip ends at once (need15: Coldfield's baker walked on to a fireworks door for days while her bread errand waited, because errand() never touches a running trip).
   * Says why once in `said` (the town log) and returns the reason (the card's words); the next `wants` sends him to a seller of the errand's good. The trip is not spent (`tried` unset). Mutates `over`, `target`, `said` and the stall line (leaveStall).
   * @param {object} e - the shopper's entry @returns {string|null}
   * @example desk.hungerEnds(entry) // "hungry: left the fireworks trip for bread" (desk.said ends with "Elsa Penn is hungry and left the trip to buy fireworks for bread")
   */
  hungerEnds(e) {
    const id = e.person.id, errand = this.activeErrand(id), good = this.tripGood(id);
    if (!errand?.unfed || !good || good === errand.good || FOOD_GOODS.includes(good)) return null;
    this.said.push(`${personName(e.person)} is hungry and left the trip to buy ${good} for ${errand.good}`);
    const why = `hungry: left the ${good} trip for ${errand.good}`;
    this.leaveStall(id, why, false); this.target.delete(id); // the same ending as a stall that closed: the trip is over, not spent, and a cell of the line is let go
    return why;
  }

  /**
   * Query. The door seller a person's trip goes to, as an entry: undefined when the trip is not to a door or the seller has no entry.
   * @param {object} e - the shopper's entry @returns {object|undefined}
   */
  doorSellerOf(e) { const target = this.target.get(e.person.id); return typeof target === "object" ? this.rt.avatars.entries.get(target.door) : undefined; }

  /**
   * Query. Whether a door buyer stands within the player's reach of his seller (the same test as the sale: keeperReached). The seller walks on, so the plan's point behind him is never met to the last 0.3 block: this says when the body is there. False for a trip to a stall.
   * @param {object} e - the shopper's entry @returns {boolean}
   */
  doorReached(e) {
    const seller = this.doorSellerOf(e);
    return !!seller?.mob?.body && !!e.mob?.body && keeperReached(this.rt.stalls.actorOf(seller), eyeOf(this.rt.stalls.actorOf(e).body));
  }

  /**
   * Command. Ends a door trip whose seller is no longer there (dead, no body: gone in, or asleep) and says so, once: the buyer goes on with his day, he never follows a body that is not about. Returns why it ended, or null (a stall trip, or the seller is about).
   * Mutates `over`, `tried` and `said` (through finish).
   * @param {object} e - the shopper's entry @returns {string|null}
   * @example desk.doorGone(entry) // "closed: the seller is not about" (desk.said ends with "Cyril Wright went to buy plank from Ida Yarrow and found they are not about")
   */
  doorGone(e) {
    const target = this.target.get(e.person.id);
    if (typeof target !== "object") return null;
    const seller = this.rt.avatars.entries.get(target.door);
    if (seller && this.rt.stalls.alive(seller) && seller.mob?.body && StallDesk.selling(seller) && !this.over.has(e.person.id)) { this.over.set(e.person.id, "the seller now stands at his stall"); return this.over.get(e.person.id); } // the trip ends but is not spent (`tried` unset): the next look picks the stall's customer spot or another seller; the spot behind a keeper is out of his sight
    if (seller && this.rt.stalls.alive(seller) && seller.mob?.body && !/asleep/.test(seller.mob.doing ?? "")) return null;
    this.said.push(`${personName(e.person)} went to buy ${target.good} from ${seller ? personName(seller.person) : "someone"} and found they are not about`);
    this.finish(e.person.id, "closed: the seller is not about");
    return this.over.get(e.person.id);
  }

  /**
   * Command. Says once a day that a person who wants food finds no seller who has any (a stall keeper at the stall, or a seller at a door), and goes on. Mutates `said` and `toldNoFood`.
   * @param {object} e - the shopper's entry @example desk.sayNoFood(entry) // desk.said ends with "Cyril Wright wants food and no one sells any"
   */
  sayNoFood(e, errand) {
    const id = e.person.id;
    if (this.toldNoFood.get(id) === this.day()) return;
    this.toldNoFood.set(id, this.day());
    this.said.push(errand ? `${personName(e.person)} wants ${errand.good} and no one sells any` : `${personName(e.person)} wants food and no one sells any`);
  }

  /**
   * Command. Whether a stall has no cell for a buyer (no cell where the player's test passes, or every one is held): says why once a day, with where he goes next left to the duty (another seller, a door). Mutates `said` and `toldNoPlace`.
   * @param {object} e - the shopper's entry @param {object} keeper - the keeper's entry @returns {boolean} true when the stall is passed over
   * @example desk.noPlaceAt(entry, tomas) // true; desk.said ends with "Cyril Wright found every place at Tomas Stone's stall taken and looks for another seller"
   */
  noPlaceAt(e, keeper) {
    if (!keeper.places?.stall) return false;
    const id = e.person.id, why = this.line.noPlaceWhy(id, keeper, customerSpot(keeper.places.stall));
    if (!why) return false;
    if (this.toldNoPlace.get(id) !== this.day()) { this.toldNoPlace.set(id, this.day()); this.said.push(`${personName(e.person)} found ${why} and looks for another seller`); }
    return true;
  }

  /**
   * Command. A buyer leaves a stall that cannot serve him (closed, nobody at it) with the reason said, and the trip is over but not spent (`tried` unset): the next look re-plans at once, to another seller he knows or to a door. Mutates `over`, `said`, the line and the card note.
   * @param {number} id - the buyer @param {string} why @param {boolean} [say] - false when the caller has said the reason already
   */
  leaveStall(id, why, say = true) {
    if (say) this.said.push(`${personName(this.rt.avatars.entries.get(id).person)} went to buy at a stall and left: ${why}`);
    this.over.set(id, why); this.reached(id); this.line.release(id);
  }

  /**
   * Command. Sends a person to buy `units` of a good: a person, a good, units. They walk to a stall (or a seller's door) that lists the good, pay at the seller's ask in coin, carry it home and put it in the house crate (the duties shop and stow); the
   * errand is `done` when it is in the crate. They take the units whatever the price (an errand is a need), as many as the stall holds and their coin pays. A good that is not listed anywhere: they wait and try again the next day. Mutates `errands` and `tried` (a trip that ended earlier today no longer holds the new errand back).
   * Needs a sim with the shop commands (hasShopping). Read the progress with errandOf(id); it ends with cancelErrand(id) or when done.
   * @param {number} personId @param {string} good - a sim good name (people().wantsGoods names them) @param {number} units - whole, 1 or more
   * @example desk.errand(7, "stone", 4) // person 7 buys 4 stone at the stall of whoever lists it
   * @example desk.errand(7, "stone", 1, {bid: 0.8, words: "H wants stone, ..."}) // a hole line: he pays 0.8 a unit at most (linesFor)
   */
  errand(personId, good, units, hole) {
    if (!GOOD_ITEM[good]) throw new Error(`errand: no game item for the good ${good}`);
    if (!Number.isInteger(units) || units < 1) throw new Error(`errand: units are whole and 1 or more, not ${units}`);
    if (this.activeErrand(personId)) throw new Error(`errand: person ${personId} is already on an errand for ${this.errands.get(personId).good}`);
    this.tried.delete(personId); // a new errand is a new need: a trip that ended earlier today (a plank trip that was too dear) must not hold a hungry person back until the next sim day (need15: Coldfield's baker asked for bread at 1.49, her plank trip had ended at 1.03: the retry gate waited for day 2, bread bought at 2.04)
    this.errands.set(personId, {good, units, state: "waiting", bought: 0, ...(hole ? {bid: hole.bid, words: hole.words} : {})}); // hole (holebuy.js, a hole line tagged H): {bid (coin a unit at most), words (the H tag)}: the price is capped; without it an errand pays any price
  }

  /** Query. The state of a person's errand: {good, units, state: "waiting" | "carrying" | "done", bought (units bought so far)}, or undefined. @param {number} personId @example desk.errandOf(7) // {good: "stone", units: 4, state: "carrying", bought: 4} */
  errandOf(personId) { return this.errands.get(personId); }

  /** Query. A person's errand that is still to do (not done), or undefined. @param {number} personId */
  activeErrand(personId) { const errand = this.errands.get(personId); return errand?.state === "done" ? undefined : errand; }

  /** Command. Ends a person's errand (nothing already bought is taken back). @param {number} personId @example desk.cancelErrand(7) */
  cancelErrand(personId) { this.errands.delete(personId); }

  /** Query. The duty "stow": wants = go to the house crate with what was bought; stops when it is in. @returns {{id: string, wants: Function, stops: Function}} */
  stowDuty() {
    return {
      id: "stow",
      homeward: true, // its place is the person's own house crate: the sunset and the host task's bell do not end it (emergent.js stopRule, offerDuties)
      wants: e => this.stowPlace(e),
      stops: (e, run) => (this.carrying.has(e.person.id) ? stowMoved(currentOf(run)?.place, this.stowPlace(e)) : "put away"), // a task keeps the place it was offered with: when the first thing carried changes (the wheat left over goes, the bread is next) the task ends and the duty is offered again with the new cell
    };
  }

  /**
   * Query. The place the stow duty sends a person to now: the standing spot of the cell of the first thing still carried (the larder's for bread; the tool cell's own spot as before). Null with nothing carried or no house.
   * @param {object} e - the shopper's entry @returns {{doing: string, spot: number[], target: number[], hidden: boolean}|null}
   */
  stowPlace(e) {
    const shopping = this.carrying.get(e.person.id);
    if (!shopping?.length || !e.places?.homeLot) return null;
    const cells = this.stowCells(e), cell = stowCellOf(shopping[0].good, cells), {spot, target} = stowSpotOf(cell, cells, housePlaces(e.places.homeLot));
    return {doing: STOW_DOING, spot, target, hidden: false};
  }

  /**
   * Command (sim commands, packs). One look at every villager: a shopper who has reached the stall buys; a shopper who has reached the house crate puts the shopping in. Returns the promises started (a test waits on them).
   * @returns {Promise<void>[]}
   */
  update() {
    const started = [];
    if (this.rt.sim.busy) return started; // the worker is stepping days
    this.line.sweep(this.failed);
    this.sightClaims();
    for (const e of this.rt.avatars.entries.values()) {
      const id = e.person.id, task = e.day && currentOf(e.day);
      if (this.busy.has(id) || this.failed.has(id) || task?.kind !== "work" || this.rt.sells?.busy.has(id)) continue; // (rt.sells.busy: the player is selling to them: their purse is open for that sale, and a trip would open a second one)
      if (task.duty === "shop" && !this.over.has(id)) started.push(this.run(id, () => this.shop(e)));
      else if (task.duty === "stow" && this.carrying.has(id)) started.push(this.run(id, () => this.stow(e)));
    }
    return started;
  }

  /**
   * Command. FIRST SIGHT claims (ruling T36-5): a buyer on his way to a stall (walking or waiting, not yet holding a cell) takes his cell the first frame he passes the keeper's own test (keeperReachWhy from his eye, the stall's counter excepted: the one rule of reach and sight that the deal, the player's buy and the cells use).
   * A claim made at set-out would be a reservation from a buyer who cannot see the stall. When no cell is free then, he leaves with the reason said and re-plans (leaveStall). Service order is not touched: StallLine.turn, first to stand in reach. Mutates the line, `over`, `said`.
   */
  sightClaims() {
    const rt = this.rt;
    for (const e of rt.avatars.entries.values()) {
      const id = e.person.id, task = e.day && currentOf(e.day), stall = this.target.get(id), rec = typeof stall === "object" ? null : rt.stalls.open.get(stall);
      if (task?.duty !== "shop" || !rec || this.over.has(id) || this.failed.has(id) || this.line.claimOf(id) || !e.mob?.body || !StallDesk.selling(rec.entry)) continue;
      if (keeperReachWhy(rt.stalls.actorOf(rec.entry), eyeOf(e.mob.body), rt.stalls.counterOf(rec.entry))) continue; // not in sight of the keeper yet
      const at = customerSpot(rec.entry.places.stall), why = this.line.noPlaceWhy(id, rec.entry, at);
      if (why) this.leaveStall(id, why); else this.line.claim(id, rec.entry, at);
    }
  }

  /** Command. Runs one trip step for a person, one at a time; an error goes up and the person is not tried again (nothing is swallowed). @param {number} id @param {() => Promise<void>} job */
  async run(id, job) {
    this.busy.add(id);
    try { await job(); } catch (error) { endFailedJob(this, id, error); } finally { this.busy.delete(id); } // a person gone when the sim ran the command: said in goneWords, not thrown (persongone.js)
  }

  /** Command. Ends a trip for a person: the reason is read by the duty's stops, and the day is the day of the trip. @param {number} id @param {string} why */
  finish(id, why) { this.over.set(id, why); this.tried.set(id, this.day()); this.reached(id); this.line.release(id); }

  /**
   * Command. A buyer at a stall who cannot reach or see the keeper: says why on his card now, and after BLOCK_WAIT game seconds the trip ends with that reason (no silent wait of hours). Mutates `unreached`, the card note, `over`, `said`.
   * @param {number} id - the buyer @param {string} why - keeperReachWhy's words @param {string} [at] - where he waits: "the stall" or "the seller's door"
   */
  waitUnreached(id, why, at = "the stall") {
    const rt = this.rt, now = rt.clock * (rt.g.ages?.daySeconds ?? DAY_SECONDS), since = this.unreached.get(id) ?? now;
    this.unreached.set(id, since);
    if (now - since < BLOCK_WAIT) return void rt.avatars.notes?.set(id, `waits at ${at}: ${why}`);
    this.said.push(`${personName(rt.stalls.actorOf(rt.avatars.entries.get(id)))} went to buy at ${at} and could not: ${why}`);
    this.finish(id, why);
  }

  /** Command. The buyer reaches the keeper again (or the trip ended): his wait and card note go. Mutates `unreached` and the card note. @param {number} id */
  reached(id) { if (this.unreached.delete(id)) this.rt.avatars.notes?.delete(id); }

  /**
   * Command (sim commands, packs). At the stall: the buyer's coin becomes coin items, buys what the household wants at the keeper's ask (as many whole units as it wants, the stall holds and the coin pays), the sim books the deal
   * and takes the coin that is left back. No keeper, no food or no coin: nothing is bought and the words say why (the person leaves). Mutates both packs, the keeper's open-stall record, the sim and the pack desk.
   * @param {object} e - the shopper's entry
   */
  async shop(e) {
    const id = e.person.id, rt = this.rt, target = this.target.get(id), door = typeof target === "object";
    if (rt.stalls.busy.has(id) || [...rt.stalls.open.values()].some(rec => rec.entry === e)) return this.sayStallHeld(e); // (busy:their own stall is being opened or closed this moment) they hold a stall's goods and coin in their pack (the lister, or a household member standing in): that coin is the stall's, not theirs to spend; they shop when the stall has closed
    let rec = door ? rt.stalls.open.get(target.door) : rt.stalls.open.get(target);
    if (door) { // a sale where the seller is: they must still be out and have the food listed; the stall opens in the sim when the shopper has walked up, and closes with the deal
      const seller = rt.avatars.entries.get(target.door);
      if (seller && !rt.stalls.alive(seller)) return this.finish(id, "closed: the seller has died"); // died in the last step: the entry and its body stay until the next select pass (kernel9's Glenrock run, person 271)
      if (!seller?.mob?.body || /asleep/.test(seller.mob.doing ?? "")) return this.finish(id, "closed: the seller is not about");
      const upWhy = keeperReachWhy(rt.stalls.actorOf(seller), eyeOf(rt.stalls.actorOf(e).body));
      if (upWhy) return this.waitUnreached(id, upWhy, "the seller's door"); // no silent wait: the reason on his card at once, the trip ends with it after BLOCK_WAIT
      this.reached(id);
      if (rt.stalls.busy.has(target.door) || this.purse.has(target.door)) return; // (this.purse: the seller's own trip has drawn his purse into his pack as coin items just now, and a stall opened on it would put the stall coin and the purse together: shop_close then fails; a seller who is only ON a shop task, walking or waiting, holds no purse and is served: this.busy held every seller earlier in the same frame's loop, so a buyer at the door of a shopper was never served) another shopper (or the buy window) is opening or closing this seller's listing this very moment: wait a frame; a second stall_open would find the listing already taken (Dunfell crash, market8)
      if (!rec) { await rt.stalls.run(target.door, () => rt.stalls.openStall(seller, target.good, true)); rec = rt.stalls.open.get(target.door); if (!rec) return this.finish(id, "closed: the seller has nothing listed now"); } // the listing was sold since the view (openStall corrected it)
    } else if (!rec || !StallDesk.selling(rec.entry)) return this.leaveStall(id, "closed: nobody is at the stall"); // every waiter of the line leaves with this reason the same frame and re-plans
    const standing = () => (door ? rt.stalls.open.get(target.door) === rec : StallDesk.selling(rec.entry));
    const buyer = rt.stalls.actorOf(e), keeper = rt.stalls.actorOf(rec.entry), item = GOOD_ITEM[rec.good], town = rec.town, keeperId = rt.stalls.listerOf(rec.entry);
    if (!door) { const why = keeperReachWhy(keeper, eyeOf(buyer.body), rt.stalls.counterOf(rec.entry)); if (why) return this.waitUnreached(id, why); this.reached(id); if (!this.line.turn(id, target)) return; } // (turn: one buyer at a time, in the order they got there; the others stand in their cells with "waits his turn at the stall") the stall's own counter does not block the deal (it is the player's test); no silent wait: a card word at once, the trip ends after BLOCK_WAIT
    else { const why = keeperReachWhy(keeper, eyeOf(buyer.body)); if (why) return this.waitUnreached(id, why, "the seller's door"); this.reached(id); } // the seller walked on while the stall was opened: said, not silent
    if (rt.stalls.onStall(rec) < 1) { if (door) await this.closeDoor(target.door); this.said.push(`${personName(buyer)} found ${personName(keeper)} sold out of ${rec.good}`); return this.finish(id, "sold out"); } // an open stall with nothing on it: no sale of 0 units (the sim refuses one)
    if (rt.stalls.busy.has(id) || [...rt.stalls.open.values()].some(r => r.entry === e)) return; // the walk above awaited: a shopper may have opened THIS person's own door stall meanwhile; their pack would hold the stall coin and the purse together
    this.purse.add(id); // his purse is out from the moment shop_open is asked, not from its answer (the sim answers late): in that window the stall desk opened HIS stall on him and the stall's coin went into the pack with the purse (need19, shop_close: pack 62, sim 44)
    let opened;
    try { opened = await rt.sim.command({kind: "shop_open", town, person: id, household: true}); } catch (error) { this.purse.delete(id); throw error; } // the purse never opened: re-raised
    let unplaced = 0; // copper value of the drawn coin that found no room in the pack: it goes back to the sim with the rest
    const left = Object.entries(tillCoins(opened.coin)).reduce((sum, [key, n]) => { const l = putAtStall(buyer.inv, [{id: ITEM[key], n}]); unplaced += l * COIN_VALUE.find(([k]) => k === key)[1]; return sum + l; }, 0);
    const packed = valueOf(purseOf(buyer.inv)); // the invariant at the START of the trip: the pack holds exactly the coin the sim drew, so drift shows here, not only at shop_close
    if (packed !== opened.coin - unplaced) throw new Error(`shop trip of ${personName(buyer)} (${id}): the pack holds ${packed} coin after the purse of ${opened.coin} was put in (${unplaced} did not fit): coin that is not the purse is in the pack`);
    if (left) { await this.putCoinBack(id, town, buyer, unplaced); this.said.push(`${personName(buyer)} went to buy ${rec.good} from ${personName(keeper)} and did not buy: the coin of the purse does not fit the pack (it is full), so the coin went back`); return this.finish(id, "pack full"); } // an honest refusal in words (it was a throw that killed a 14-day run, mind16: Otto Smith); the coin that fitted goes back to the purse
    const stopped = () => (rt.sim.busy ? "the sim is stepping a day" : rt.stalls.open.get(keeperId) !== rec ? "another sale closed or reopened the stall" : rt.stalls.paused.has(keeperId) ? "the stall is paused for a day step" : !standing() ? "the keeper no longer stands at it" : !keeperReached(keeper, eyeOf(buyer.body), rt.stalls.counterOf(rec.entry)) ? REACH_LOST : null), still = !stopped();
    const lookAgain = () => { const why = stopped(); return !!why && (door || why === REACH_LOST); }; // a door sale that changed, or any stall the buyer drifted from (a crowd pushed them): not over, the next frame looks again
    if (!rt.sim.busy && lookAgain()) { await this.putCoinBack(id, town, buyer); return; } // the door stall changed while the purse was drawn (another shopper's sale or refusal closed it, or the seller walked on) (the page's sim answers late; v9page: 4 of 6 trips "the stall closed" beside a keeper with 2090 grain): the trip is not over, the next frame looks again and a fresh door stall opens at the seller (market11; the purse is back in the sim first)
    const k = {actor: keeper, rec}, stock = rt.stalls.onStall(rec), tabs = hasTabAsk(rt.state.capabilities), lot = tabs ? 1 : lotUnits(rec.ask); // with tabs a price under a copper is paid on a tab: no lots
    const take = takeFor(linesFor(e.person, rec.good, this.activeErrand(id)), rec.ask, stock, hungerLines(e.person, rec.good).length > 0, rec.good, tabs), refusal = take.why ?? null;
    const room = roomFor(buyer.inv, item); let qty = Math.min(take.qty ?? lot, room), plan = !still ? {why: `the stall closed: ${stopped()}`} : refusal ? {why: refusal} : qty < 1 ? {why: "their pack has no room for it"} : tabs ? await this.tabQuote(id, k, qty, buyer, keeperId, town, isMeal(rec.good) && isHungry(e.bar)) : rt.stalls.quote(k, qty, buyer.inv); // under a copper a unit the stall sells a lot (v9/lots.js), taken when it is worth a copper to the household; with tabs the price is exact and the part under a copper goes on the tab
    if (tabs && !plan.why && stopped()) plan = {why: `the stall closed: ${stopped()}`}; // the quote awaited the sim: the stall may have closed meanwhile
    while (plan.why && !refusal && qty > lot && still && !tabs) plan = rt.stalls.quote(k, --qty, buyer.inv); // buys as many as the coin pays
    if (!plan.why) { const full = rt.stalls.dealFromCrate(rec, keeper.inv, qty, () => exchangeWhy(buyer.inv, keeper.inv, itemsOf(plan.pay), [{key: item, n: qty}, ...itemsOf(plan.change)], personName(buyer), personName(keeper))); if (full) plan = {why: full}; } // a keeper whose pack is full of goods cannot be paid (4600 grain on the stall): a refusal in words, not a crash of the shop desk
    if (plan.why && !rt.sim.busy && lookAgain()) { await this.putCoinBack(id, town, buyer); return; } // the same: the stall was closed by another shopper while the quote waited for the sim (the answer is not about the goods): look again next frame
    const purseWords = coinWords(Object.fromEntries(COIN_VALUE.map(([key]) => [key, buyer.inv.count(key)])));
    if (plan.why) { await this.putCoinBack(id, town, buyer); if (door) await this.closeDoor(target.door); this.said.push(`${personName(buyer)} went to buy ${rec.good} from ${personName(keeper)} and did not buy: ${plan.why.replace(/^You have/, "they have")} (holds ${purseWords})`); return !door && stopped() ? this.leaveStall(id, plan.why, false) : this.finish(id, plan.tabRefused ? TAB_REFUSED : "could not buy"); } // a stall that closed under him: the trip is not spent, he re-plans at once (the words above are his reason)
    const pay = itemsOf(plan.pay), back = itemsOf(plan.change);
    const why = rt.stalls.dealFromCrate(rec, keeper.inv, qty, () => exchange(buyer.inv, keeper.inv, pay, [{key: item, n: qty}, ...back], personName(buyer), personName(keeper)));
    if (why) throw new Error(`shopper ${personName(buyer)}: the sale was checked and still refused: ${why}`);
    keeper.handed(buyerPerson(buyer), [{spec: item, n: qty}, ...back.map(c => ({spec: c.key, n: c.n}))], pay.map(c => ({spec: c.key, n: c.n})));
    rec.from = {units: rec.from.units - qty, coin: rec.from.coin + plan.price}; // the keeper's pack now holds the deal: stall_close must not book it as a sale to the player
    rt.packs.stallGain(buyer.inv, rec.good, qty);
    rt.bakers.noteSale(keeperId, rec.good, qty); // bakerwork.js: the baker's plan looks back on his sales
    this.carrying.set(id, [...(this.carrying.get(id) ?? []), {good: rec.good, units: qty}]);
    const errand = this.errands.get(id);
    if (errand?.good === rec.good) { errand.state = "carrying"; errand.bought += qty; }
    const deal = rt.sim.command(plan.tab ? {kind: "tab_sale", deal: {kind: "stall_deal", town, keeper: keeperId, buyer: id, good: rec.good, units: qty, coin: plan.price, price: plan.tab.price}, centi: plan.tab.price, settle: plan.price} : {kind: "stall_deal", town, keeper: keeperId, buyer: id, good: rec.good, units: qty, coin: plan.price});
    const closing = this.putCoinBack(id, town, buyer);
    await Promise.all([deal, closing]);
    if (door) await this.closeDoor(target.door);
    await this.refreshWants(e);
    this.finish(id, "bought");
  }

  /**
   * Command. Says once a day that a person who would shop holds a stall's goods (their own listing is open, or they stand at one) and so makes no trip until the stall has closed. Mutates `said` and `toldStall`.
   * @param {object} e - the shopper's entry @example desk.sayStallHeld(entry) // desk.said ends with "Anton Hale holds a stall's goods and coin and makes no trip until the stall closes"
   */
  sayStallHeld(e) {
    const id = e.person.id;
    if (this.toldStall.get(id) === this.day()) return;
    this.toldStall.set(id, this.day());
    this.said.push(`${personName(e.person)} holds a stall's goods and coin and makes no trip until the stall closes`);
  }

  /**
   * Command. Says once a day why a shopper at the house cannot put the shopping in the crate yet (the actor's touchProblem: a block is in the way). Mutates `said` and `toldBlocked`.
   * @param {object} e - the shopper's entry @param {string} problem @example desk.sayCrateBlocked(entry, "cannot see 854,41,394: a block is in the way") // desk.said ends with "Harl Thatcher cannot put the shopping in the crate: cannot see 854,41,394: a block is in the way"
   */
  sayCrateBlocked(e, problem) {
    const id = e.person.id;
    if (this.toldBlocked.get(id) === this.day()) return;
    this.toldBlocked.set(id, this.day());
    this.said.push(`${personName(e.person)} cannot put the shopping in the crate: ${problem}`);
  }

  /**
   * Command (asks the sim). Re-reads what the household of a person wants to buy after their food changed (a purchase; call it after a meal too), so they do not go on wanting all day what the day step said at its start (sim query wants_of, switch wantsHeld).
   * Does nothing when the sim does not list wants_of. Mutates `e.person.wants` (null when the household wants nothing now).
   * @param {object} e - the entry of the buyer
   */
  async refreshWants(e) {
    if (!(this.rt.state.capabilities ?? []).includes("wants_of")) return; // (a rig with no capability list has no wants_of)
    e.person.wants = await this.rt.sim.command({kind: "wants_of", person: e.person.id});
  }

  /**
   * Command (asks the sim; changes nothing). What buying `qty` units from a keeper would be with tabs on: the price exactly (centi-copper), the whole coppers handed over now (every whole copper of the tab after the sale, if the buyer holds them and the copper they keep),
   * and the rest on the buyer's tab: the keeper is asked first (sim tab_ask: the creditor's rule, v9/tabrule.js, floorCenti 0: the goods are listed for sale; not approved by the owner). When the keeper does not lend the buyer pays whole coppers as before (stallCost) if they can.
   * @param {number} buyerId @param {{actor: object, rec: object}} k @param {number} qty @param {object} buyer - the actor @param {number} keeperId - the lister @param {number} town @param {boolean} [need] - the buyer is hungry and the good is a meal (tab_ask need: kin or a close friend of the keeper get it on the tab whatever they owe)
   * @returns {Promise<{price: number, pay: object, change: object, tab: {price: number, owed: number}}|{price: number, pay: object, change: object}|{why: string}>} price = the coin handed over now
   */
  async tabQuote(buyerId, k, qty, buyer, keeperId, town, need = false) {
    const sim = this.rt.sim, name = personName(k.actor), price = Math.round(qty * k.rec.ask * CENTI_PER_COPPER);
    if (price < 1) return this.rt.stalls.quote(k, qty, buyer.inv); // a free good: no tab entry of nothing (the sim wants 1 centi or more)
    const owed = await sim.command({kind: "tab_owes", debtor: buyerId, creditor: keeperId}), paid = payNow(owed, price, valueOf(purseOf(buyer.inv)), ID.v9.credit.repayKeep), credit = creditOf(owed, price, paid);
    const lend = credit === 0 ? {ok: true} : await sim.command({kind: "tab_ask", town, debtor: buyerId, creditor: keeperId, centi: credit, floorCenti: 0, ...(need ? {need} : {})});
    if (!lend.ok) { const cash = this.rt.stalls.quote(k, qty, buyer.inv); return cash.why ? {why: `${name}: "${lend.words}"`, tabRefused: true} : cash; } // not lent to: whole coppers, or nothing
    const plan = settle(paid, purseOf(buyer.inv), purseOf(k.actor.inv), name);
    return plan.why ? plan : {price: paid, ...plan, tab: {price, owed}};
  }

  /** Command (sim, packs). Closes the stall a door sale opened at the seller: what is left goes back to the sim and the deal is booked as the seller's own (stallsale.js closeStall). @param {number} sellerId */
  closeDoor(sellerId) { const stalls = this.rt.stalls; return stalls.open.has(sellerId) && !stalls.busy.has(sellerId) ? stalls.run(sellerId, () => stalls.closeStall(this.rt.avatars.entries.get(sellerId))) : Promise.resolve(); } // two shoppers at one door: the second finds it closed already (or being closed): nothing to close

  /** Command (sim). Takes the coin items out of the buyer's pack and gives the purse back to the sim, exactly what the pack holds. @param {number} id @param {number} town @param {object} buyer - the actor @returns {Promise<void>} */
  putCoinBack(id, town, buyer, unplaced = 0) {
    const coin = unplaced + COIN_VALUE.reduce((sum, [key, value]) => sum + takeAtStall(buyer.inv, key, Infinity).reduce((s, st) => s + st.n, 0) * value, 0);
    this.purse.delete(id); // the coin items are out of his pack now: it holds no purse
    return this.rt.sim.command({kind: "shop_close", town, person: id, coin});
  }

  /**
   * Command (packs). At the house crate: the shopping goes in (the put of the player's own verb; the pack desk tells the sim pack_down to "store"). A refusal goes up loudly.
   * @param {object} e - the shopper's entry
   */
  async stow(e) {
    const id = e.person.id, actor = this.rt.stalls.actorOf(e), cells = this.stowCells(e), shopping = this.carrying.get(id), cell = stowCellOf(shopping[0].good, cells), here = shopping.filter(c => sameCell(stowCellOf(c.good, cells), cell)); // one cell at a time: a trip can end at two cells (bread in the larder, wood in the tool cell); the first is stowed, the duty then walks to the next
    const problem = actor.touchProblem(cell); // the actor's own rule for a put: in reach AND in sight
    if (problem?.startsWith("cannot reach")) return; // still walking home: the body is not within reach of the crate yet (the duty goes on until the put is done)
    if (problem) return this.sayCrateBlocked(e, problem); // in reach but a block is in the way: the goods stay in the pack, the duty goes on, the page says why once a day
    if (!blocks[actor.getBlock(cell.x, cell.y, cell.z)]?.container) { // the house has no crate (the page: "nothing at 546,41,422 is not a container"): the goods stay in the pack, and the words say so; the shopping is not carried home again
      this.said.push(`${personName(actor)} has no crate at home (${blocks[actor.getBlock(cell.x, cell.y, cell.z)]?.name ?? "nothing"} at ${cell.x},${cell.y},${cell.z}): keeps ${here.map(c => `${c.units} ${c.good}`).join(", ")} in their pack`);
      this.carrying.set(id, shopping.filter(c => !here.includes(c))); // the shopping is not carried home again
      this.endStow(id);
      return;
    }
    if (actor.job) return; // a hungry body eating from its pack holds the actor (day/packmeal.js): the put waits until the bite is done, the duty goes on
    this.rt.packs.registerHouseCrate(cell, id, e.person.home?.head ?? id); // the household is the head's: a member who is not the head is not a thief of the crate
    if (actor.mustWait?.(cell)) { // kernel26: the sim has not marked him near_eat yet and would refuse the put (packdesk.js mustWaitForMark; the other stashers wait since 5c8d84de3): he waits, the duty goes on, the next look tries again. Before this the put's refusal was thrown (stallbuy "could not put 3 wood in the house crate: waits to be counted in") and the trip died
      this.rt.avatars.notes?.set(id, WAITS_FOR_COUNT);
      return this.sayCrateBlocked(e, "he waits to be counted in before he stores it; the goods stay in the pack");
    }
    if (this.rt.avatars.notes?.get(id) === WAITS_FOR_COUNT) this.rt.avatars.notes.delete(id);
    for (const {good, units} of here) {
      const held = Math.min(units, this.rt.packs.told(actor.inv, good)); // a hungry body eats from its pack on the way home (day/packmeal.js, booked at the sink "eaten"): only what the pack still holds goes in
      if (held < units) this.said.push(shortWords(personName(actor), good, units, held)); // kernel17: only a meal can have been eaten (acts20: "Gus Yarrow ate 2 of the 2 wood on the way home": the old words called every shortage an eating)
      if (held === 0) continue;
      const {put, kept} = stowPlan(held, roomFor(inventoryOver(this.rt.g.crateSlots(cell.x, cell.y, cell.z)), GOOD_ITEM[good]));
      if (kept) this.said.push(`${personName(actor)}'s house crate is full: keeps ${kept} ${good} in their pack`); // units with no place (kernel13): they stay in the pack, booked as the pack's, and are not carried home again
      if (put === 0) continue;
      const done = actor.put(cell, GOOD_ITEM[good], put);
      if (!done.ok) throw new Error(`shopper ${personName(actor)} could not put ${put} ${good} in the house crate: ${done.why}`);
    }
    this.carrying.set(id, shopping.filter(c => !here.includes(c)));
    this.endStow(id);
  }

  /**
   * Command. After a stow: when nothing is left to carry the person's carrying entry goes and his errand is done. Mutates `carrying` and the errand.
   * @param {number} id - person id
   */
  endStow(id) {
    if (this.carrying.get(id)?.length) return; // another cell is still to be visited
    this.carrying.delete(id);
    const errand = this.errands.get(id);
    if (errand?.state === "carrying") errand.state = "done";
  }

  /**
   * Query. The cells where a person's shopping is stowed: the household's FOOD crate (the larder when it is a container: nearwork.js foodCellOf, the cell packs.houseCellOf holds, where houseFood reads and the bodies eat) or null when the desk knows none, and the tool cell.
   * @param {object} e - the shopper's entry @returns {{food: {x: number, y: number, z: number}|null, tool: {x: number, y: number, z: number}}}
   * @example desk.stowCells(entry) // {food: {x: 98, y: 41, z: 471}, tool: {x: 94, y: 41, z: 476}}
   */
  stowCells(e) {
    const tool = housePlaces(e.places.homeLot).tool, food = this.rt.packs.houseCellOf.get(e.person.id)?.split(",").map(Number);
    return {food: food ? {x: food[0], y: food[1], z: food[2]} : null, tool: {x: Math.floor(tool.x), y: Math.floor(tool.y), z: Math.floor(tool.z)}};
  }
}

/**
 * Pure function. The cell a bought good is stowed in: a meal (bread) in the household's food crate when it has one, everything else (wood, stone, grain for the oven) in the tool cell. A house with no food crate keeps the tool-cell rule.
 * @param {string} good @param {{food: object|null, tool: object}} cells @returns {object} the cell
 * @example stowCellOf("bread", {food: {x: 98, y: 41, z: 471}, tool: {x: 94, y: 41, z: 476}}) // {x: 98, y: 41, z: 471}
 * @example stowCellOf("wood", {food: {x: 98, y: 41, z: 471}, tool: {x: 94, y: 41, z: 476}}) // {x: 94, y: 41, z: 476}
 * @example stowCellOf("bread", {food: null, tool: {x: 94, y: 41, z: 476}}) // {x: 94, y: 41, z: 476}
 */
export const stowCellOf = (good, cells) => (isMeal(good) && cells.food ? cells.food : cells.tool);

/**
 * Pure function. Where a person stands to put his shopping in a crate, and what he faces: the tool cell's own spot as before, but for the larder the cell housePlaces names for taking from it (food.stand). The larder is a container block: its own centre is not a place
 * to stand, so a body sent there never arrived and the bread stayed in his pack all day (market14: the Dunfell baker's 9 loaves, 7.4 blocks from the larder from noon of day 0).
 * @param {{x: number, y: number, z: number}} cell the crate cell @param {{tool: object}} cells (stowCells) @param {{tool: {x: number, z: number}, food: {stand: {x: number, z: number}}}} places (housePlaces)
 * @returns {{spot: number[], target: number[]}} [x, z] each
 * @example stowSpotOf({x: 735, y: 41, z: 626}, {tool: {x: 742, y: 41, z: 622}}, {tool: {x: 742.5, z: 622.5}, food: {stand: {x: 736.5, z: 626.5}}}) // {spot: [736.5, 626.5], target: [735.5, 626.5]}
 * @example stowSpotOf({x: 742, y: 41, z: 622}, {tool: {x: 742, y: 41, z: 622}}, {tool: {x: 742.5, z: 622.5}, food: {stand: {x: 736.5, z: 626.5}}}) // {spot: [742.5, 622.5], target: [742.5, 622.5]}
 */
export const stowSpotOf = (cell, cells, places) => (sameCell(cell, cells.tool) ? {spot: [places.tool.x, places.tool.z], target: [places.tool.x, places.tool.z]} : {spot: [places.food.stand.x, places.food.stand.z], target: [cell.x + 0.5, cell.z + 0.5]});

/**
 * Pure function. The stop word of a stow task whose place is no longer the one the duty wants: "next cell" (the task ends, the duty is offered again), else null.
 * @param {{spot: number[]}|null|undefined} had the place the task was offered with @param {{spot: number[]}|null} wants the place the duty wants now
 * @returns {string|null}
 * @example stowMoved({spot: [742.5, 622.5]}, {spot: [736.5, 626.5]}) // "next cell" (the wheat left over was first, the bread is next)
 * @example stowMoved({spot: [742.5, 622.5]}, {spot: [742.5, 622.5]}) // null
 * @example stowMoved(undefined, {spot: [1, 2]}) // null (a task with no place of its own)
 */
export const stowMoved = (had, wants) => (had && wants && (had.spot[0] !== wants.spot[0] || had.spot[1] !== wants.spot[1]) ? "next cell" : null);

/** Pure function. Whether two cells are the same. @example sameCell({x: 1, y: 2, z: 3}, {x: 1, y: 2, z: 3}) // true */
const sameCell = (a, b) => a.x === b.x && a.y === b.y && a.z === b.z;
