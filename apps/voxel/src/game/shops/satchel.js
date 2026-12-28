/**
 * The satchel of a gnome that is out and about (owner: gnomes "walking around, just going about their day, would not have massive shops full of
 * things in them. Might be willing to buy things but probably not be able to sell everything").
 *
 * A shop sells its whole catalog from the shop's stock (shops/runtime.js `offersFor`, the town ledger). Anyone out of the shop trades from what
 * they carry: a bag of SLOTS slots, one kind of goods to a slot, a slot filled up to the item's stack size (the same unit as the player's pack).
 * What a gnome sells is therefore a few kinds in a few packs, and it runs out; what it BUYS is not limited by the bag, so it buys more kinds
 * than it sells.
 *
 * The bag follows from one idea, a carrying capacity: slots of room, like the player's slots. A gnome with no trade has a pocket's worth, a
 * trader a basket's worth, a caravan a cart's worth. Which goods fill the slots, and how full, comes from a hash of the gnome and the day, so a
 * gnome carries the same things all day and something else tomorrow. What was sold is kept by the caller (`sold`), so it is not refilled by
 * talking to the gnome again.
 */
import {items, ITEM} from "../items.js";
import {hash3, seedToInt} from "../noise.js";
import {COIN} from "./offers.js";

/**
 * Slots of the bag by trade key (shops/jobtrades.js keys, plus "caravan" and the default for everyone else). NOT APPROVED by the owner: the numbers
 * are my guess at "a handful": a pocket (2), a basket (3), a cart (6). The ratio is the point: the cart carries the most, a plain villager the least.
 */
export const SLOTS = {resident: 2, caravan: 6};
export const DEFAULT_SLOTS = 3;
/**
 * How near (blocks) a shopkeeper is to its counter (`home`) and still counts as in its shop. NOT APPROVED. A counter is a few blocks of floor;
 * beyond this the keeper is walking about and carries only a satchel (mobs.js KEEPER_SLACK is the closer spot it walks back to).
 */
export const COUNTER_REACH = 3;

/**
 * Pure function. Whether a shopkeeper stands in its shop (at its counter, within COUNTER_REACH of its home spot).
 *
 * @param {{shop: (string|null), home: number[], body: {x: number, z: number}}} m - a gnome mob
 * @returns {boolean}
 *
 * @example atCounter({shop: "bakery", home: [10, 20], body: {x: 10.5, z: 20.5}}) // true
 * @example atCounter({shop: "bakery", home: [10, 20], body: {x: 30.5, z: 20.5}}) // false (out walking)
 * @example atCounter({shop: null, home: [10, 20], body: {x: 10.5, z: 20.5}}) // false (no shop to be in)
 */
export const atCounter = m => Boolean(m.shop) && Math.hypot(m.home[0] + 0.5 - m.body.x, m.home[1] + 0.5 - m.body.z) <= COUNTER_REACH;

/** Pure function. Slots of the bag of a trade. @example slotsOf("caravan") // 6 @example slotsOf("farmer") // 3 */
export const slotsOf = trade => SLOTS[trade] ?? DEFAULT_SLOTS;

/** Pure function. Packs of an offer's goods that fit in one slot (at least one: a pumpkin is a whole slot). @example packsPerSlot({get: ["torch", 8]}) // 8 (a stack of 64) */
export const packsPerSlot = o => Math.max(1, Math.floor(items[ITEM[o.get[0]]].stack / o.get[1]));

/**
 * Pure function. Which sells a gnome carries and how many packs of each: `slots` different goods picked by a hash, each a share of a slot.
 *
 * @param {Array<{get: [string, number]}>} sells - every offer that sells goods (the trade's whole list)
 * @param {number} seed - from the gnome and the day
 * @param {number} slots
 * @returns {Array<{offer: object, packs: number}>}
 *
 * @example carried(jobOffers("farmer").sells, 7, 3).length // 3 (of the twelve goods of a farmer)
 * @example carried(jobOffers("farmer").sells, 7, 3).every(c => c.packs >= 1) // true
 * @example carried([], 7, 3) // []
 */
export function carried(sells, seed, slots) {
  return sells
    .map((offer, i) => ({offer, i}))
    .sort((a, b) => hash3(seed, a.i, 1, 11) - hash3(seed, b.i, 1, 11))
    .slice(0, slots)
    .map(({offer, i}) => ({offer, packs: 1 + hash3(seed, i, 2, 13) % packsPerSlot(offer)}));
}

/** Pure function. Whether an offer buys from the player (pays coins). @example buysFromPlayer({give: ["copper_lump", 3], get: ["gnome_coin", 2]}) // true */
export const buysFromPlayer = o => o.get[0] === COIN;

/**
 * Command (changes the `sold` record it is given when a trade is done). The offers of a gnome out of its shop: the carried sells, each with its
 * packs left (`tag`, "Out of ..." in `blocked` once none are), then every buy of the list untouched. A sell keeps the `blocked` and `done` it
 * came with (a town's ledger), so both stocks must have the goods.
 *
 * @param {Array<object>} offers - the whole list the gnome would offer in its shop or at its job
 * @param {{seed: number, slots: number, sold: Object<string, number>, save: Function, say: Function}} bag - `sold` packs sold so far today by item key; `save()` keeps it; `say(text)` the gnome's line when it sells out
 * @returns {Array<object>}
 *
 * @example
 *   const sold = {}, bag = {seed: 7, slots: 2, sold, save() {}, say() {}};
 *   const offers = satchelOffers(jobOffers("farmer").sells.concat(jobOffers("farmer").buys), bag);
 *   offers.filter(o => o.give[0] === "gnome_coin").length // 2 (sells), and every buy of the farmer after them
 */
export function satchelOffers(offers, {seed, slots, sold, save, say}) {
  const sells = offers.filter(o => !buysFromPlayer(o)), buys = offers.filter(buysFromPlayer);
  const mine = carried(sells, seed, slots).map(({offer, packs}) => {
    const [item] = offer.get, name = items[ITEM[item]].name, left = () => packs - (sold[item] ?? 0), o = {...offer};
    o.blocked = () => offer.blocked?.() || (left() > 0 ? "" : `Out of ${name}`);
    o.done = () => {
      offer.done?.();
      sold[item] = (sold[item] ?? 0) + 1;
      save();
      if (left() === 0) say(`I am out of ${name}.`);
    };
    Object.defineProperty(o, "tag", {enumerable: true, get: () => left() > 0 ? `${left()} ${offer.get[1] > 1 ? `pack${left() > 1 ? "s" : ""} ` : ""}left` : "Out"});
    return o;
  });
  return [...mine, ...buys];
}

/** Pure function. The seed of a gnome's bag on a day. @example bagSeed("village:3", 5) === bagSeed("village:3", 5) // true */
export const bagSeed = (key, day) => hash3(seedToInt(key), day, 3, 17);
