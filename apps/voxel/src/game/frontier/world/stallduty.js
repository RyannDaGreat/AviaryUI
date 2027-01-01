/**
 * Who stands at a market stall: only a person who has goods of their own to sell there (spec: "a person with nothing to sell does not stand at a stall; a stall with nobody is closed").
 * It is a duty of the day (day/emergent.js addDuty, body rule): the person goes to their stall place whenever they have goods and someone in town wants them, whatever the hour (main's ruling 12-30, not approved by the owner: no market
 * hours, so a body made in the middle of the day stands as well), and leaves when the goods are sold or the day's own stops (dark, the walk home, hunger) end it. A duty named "stall" also takes the clock's market leg out of a seller's day, so the clock no longer sends everybody of a trade to the square: it is registered only on a sim
 * with stalls (runtime.js), and the stall's open/close with the sim is the stall desk's (stallsale.js).
 *
 * Glossary: for sale = `person.forSale` of the sim's people view (v9): whole units of the person's own good listed on the stall plus what an open stall of theirs holds; own = a person's
 * own listing: a household member standing in for the owner is not built (the goods would first have to be handed over).
 */
import {LEGS} from "./schedule.js";
import {townOf} from "./townof.js";
import {STALL_DOING} from "./stallsale.js";
import {GOOD_ITEM} from "./goods.js";
import {ADULT_AGE, ID} from "../v9/data.js";
import {linesFor, listsOfPerson, isMeal} from "./stallbuy.js";
import {isHungry} from "./day/unfed.js";
import {tooDark, SUNSET} from "./day/tasks.js";
import {partOfDay, hourValue, noted, HOURS_PER_DAY} from "./stallwatch.js";

/**
 * Near-pure function (reads the switch ID.v9.keeper1; the examples hold with it ON, with it off only meals count: bread). Whether a person's view wants a good the way a buyer would act on it (stallbuy.js linesFor: the meal gap for a food the household has an order for, or a listed want of any good: grain as a baker's input, fish, plank, stone, paper, tools).
 * Stall duty asks this of ANY good the seller lists; it is NOT the shop's isMeal (4eeac3d5a: isMeal, bread only, made this test blind to every good but bread, so a grain or plank seller never stood). The hook for "someone wants them": market9 replaces the stall's pay test with dayValue later.
 * @param {{wants?: {meals: number, bids?: Object<string, number>}|null, wantsGoods?: {good: string, units: number, bid: number}[]}} person @param {string} good
 * @returns {boolean}
 * @example wantsGood({wants: {meals: 3, bids: {bread: 2}}}, "bread") // true
 * @example wantsGood({wants: {meals: 3, bids: {bread: 2}}}, "stone") // false
 * @example wantsGood({wantsGoods: [{good: "stone", units: 2, bid: 1}]}, "stone") // true
 * @example wantsGood({wantsGoods: [{good: "grain", units: 30, bid: 1, kind: "input"}]}, "grain") // true (a baker's input)
 * @example wantsGood({wantsGoods: [{good: "plank", units: 0, bid: 1}]}, "plank") // false (nothing short)
 */
export const wantsGood = (person, good) => (ID.v9.keeper1 ? linesFor(person, good).length > 0 : (!!person.wants && isMeal(good)) || !!person.wantsGoods?.some(x => x.good === good)); // switch keeper1 off: the meals-only test of 4eeac3d5a, as before 796d29428 (reverted behind the switch: with it on RIG Brightfield stalls stood 4 a tick but deals fell 95 to about 70)

/**
 * Pure function. Whether the market leg is on at `now` seconds into a person's day (the day's own clock: LEGS fractions times the day's length).
 * @param {number} now @param {number} daySeconds
 * @returns {boolean}
 * @example marketOpenAt(0.22 * 720, 720) // true (the leg is 0.2 to 0.28 of the day)
 * @example marketOpenAt(0.5 * 720, 720) // false
 */
export function marketOpenAt(now, daySeconds) {
  const leg = LEGS.find(l => l.name === "market");
  return now >= leg.from * daySeconds && now < leg.to * daySeconds;
}

/** The share of a work day the market leg takes: standing at the stall costs this much of a person's day (schedule.js LEGS; the leg is 0.2 to 0.28 of the day). */
export const MARKET_SHARE = (leg => leg.to - leg.from)(LEGS.find(l => l.name === "market"));

/**
 * Pure function. Whether standing at the stall pays: the goods on the stall are worth at least what the stander's time is worth over the market leg (dayValue, coin per work-day, times the leg's share of the day). The goods' value is the most the
 * stall can earn (every unit sold at the price): an upper bound, so a person is never kept off a stall that pays; the rule of how many units sell per hour is not given yet (not approved by the owner). No dayValue (switch scarcePay off): it pays.
 * @param {number} goodsValue coin: units x price @param {number|undefined} dayValue coin per work-day of the stander @param {number} [share] share of the day the stall takes
 * @returns {boolean}
 * @example paysToStand(10, 50) // true (the leg is 0.08 of a day: 4 coin of time against 10 of goods)
 * @example paysToStand(2, 50) // false
 * @example paysToStand(2, undefined) // true (no hour value: the seller stands as before)
 */
export const paysToStand = (goodsValue, dayValue, share = MARKET_SHARE) => dayValue === undefined || goodsValue >= dayValue * share;

/**
 * Pure function. Who of a household stands at a listing: the adult (age 18 or more, ADULT_AGE) whose day is worth least, the lister among them whatever their age, when standing pays for them (paysToStand); else nobody. Ties go to the lister, then
 * the lower id. The same answer for every member (each asks the same question of the same views), so nobody needs to agree. Without dayValue on the lister the lister stands.
 * @param {number} listerId @param {number} goodsValue coin @param {{id: number, age: number, dayValue?: number}[]} members the household's views, the lister among them
 * @returns {number|null} person id
 * @example standerFor(1, 10, [{id: 1, age: 30, dayValue: 50}, {id: 2, age: 20, dayValue: 20}]) // 2 (a cheaper hour: 20 x 0.08 = 1.6 coin against 10 of goods)
 * @example standerFor(1, 10, [{id: 1, age: 30, dayValue: 50}, {id: 2, age: 12, dayValue: 5}]) // 1 (a child does not stand)
 * @example standerFor(1, 1, [{id: 1, age: 30, dayValue: 50}]) // null (4 coin of time for 1 coin of goods)
 * @example standerFor(1, 1, [{id: 1, age: 30}]) // 1 (no hour value)
 */
export function standerFor(listerId, goodsValue, members) {
  const lister = members.find(m => m.id === listerId);
  if (lister.dayValue === undefined) return listerId;
  const best = members.filter(m => m.id === listerId || (m.age >= ADULT_AGE && m.dayValue !== undefined)).sort((a, b) => a.dayValue - b.dayValue || (b.id === listerId) - (a.id === listerId) || a.id - b.id)[0];
  return paysToStand(goodsValue, best.dayValue) ? best.id : null;
}

/**
 * Pure function. Whether a person has goods to sell: the units left in their pack while their stall is open, else the units the sim lists for sale. Throws when the sim's people view has no
 * `forSale` field (a sim with stalls must give it: no guessing).
 * @param {{id: number, forSale?: {good: string, units: number}|null}} person @param {number|null} packUnits - units of the good in the open stall's pack, null when no stall is open
 * @returns {boolean}
 * @example hasGoodsToSell({id: 1, forSale: {good: "bread", units: 3}}, null) // true
 * @example hasGoodsToSell({id: 1, forSale: null}, null) // false (no listing: they do not stand at a stall)
 * @example hasGoodsToSell({id: 1, forSale: {good: "bread", units: 0}}, 5) // true (the open stall's pack still holds 5)
 * @example hasGoodsToSell({id: 1, forSale: {good: "bread", units: 3}}, 0) // false (sold out at the open stall)
 */
export function hasGoodsToSell(person, packUnits) {
  if (person.forSale === undefined) throw new Error(`stall duty: the sim's people view has no forSale for person ${person.id}`);
  return packUnits !== null ? packUnits > 0 : (person.forSale?.units ?? 0) > 0;
}

/**
 * Query. The duty "stall" for the day's addDuty (day/emergent.js): wants = go to the stall place with goods to sell once today's own work is done (rt.fieldwork.ownWorkLeft: a farmer's field work comes first); stops = "closed" when the hours end, "sold out" when the goods are gone.
 * @param {{g: {ages: {daySeconds: number}}, stalls: import("./stallsale.js").StallDesk}} rt - the FrontierRuntime
 * @returns {{id: string, wants: Function, stops: Function}}
 * @example av.emergent.addDuty(stallDuty(rt))
 */
export function stallDuty(rt) {
  const packUnits = e => { const rec = rt.stalls.open.get(e.person.id); return rec ? rt.stalls.onStall(rec) : null; };
  const goods = e => { const l = rt.avatars?.entries.get(rt.stalls.standsFor?.get(e.person.id)) ?? e; return hasGoodsToSell(l.person, packUnits(l)); }; // a stander has goods to sell while the listing they stand at has
  /** Query. Whether standing pays for entry `e` when the hour has no value (switch scarcePay off, no dayValue): the listing they stand at (own, or the household lister's) has a good someone of another household in the town wants. */
  const demand = e => {
    const lister = [...rt.avatars.entries.values()].find(l => l.places?.homeLot === e.places?.homeLot && l.town.id === e.town.id && l.person.forSale?.units > 0) ?? e, goods = (ID.v9.keeper1 ? listsOfPerson(lister.person).filter(l => l.units > 0) : [lister.person.forSale].filter(Boolean)).map(l => l.good); // keeper1 on: every good he lists, not only the headline `forSale` (off: the headline alone, as before 796d29428): a stall sells all that lies on it (stallbuy.js listsOfPerson); with the headline alone a wood seller who also lists plank and stone never stood for the plank wanted in town
    return [...rt.avatars.entries.values()].some(b => b.town.id === e.town.id && b.places?.homeLot !== e.places?.homeLot && goods.some(good => wantsGood(b.person, good)));
  };
  const household = e => (e.places?.homeLot ? [...rt.avatars.entries.values()].filter(m => m.mob && m.places?.homeLot === e.places.homeLot && m.town.id === e.town.id) : [e]);
  const DS = rt.g.ages.daySeconds, memories = new Map(), standing = new Map(); // memories: household -> what its keepers saw (stallwatch.js); standing: person -> {now, coin} at the last look while they stand
  const keyOf = l => l.places?.homeLot ?? l.person.id;
  /** Query. Whether a keeper is unfed: hungry (bar at the sprint level) with no meal he may eat in his pack (the pack's stall goods are never his meal: day/packmeal.js toldMeals). An unfed keeper does not stand: the unfed duty (day/unfed.js: larder, buy, forage) takes him. */
  const unfed = e => isHungry(e.bar) && !rt.avatars.emergent.hasPackMeal(e);
  const partNow = run => partOfDay(run.now / DS, SUNSET);
  /** Query. The coin the stall of the listing of `l` has taken so far (the open stall's own record), 0 while none is open. */
  const coinOf = l => rt.stalls.open.get(l.person.id)?.from?.coin ?? 0;
  /** Query. Who stands at the listing of entry `l` (their id), or null when standing does not pay: standerFor over the household's views, the goods valued as the coin the next hour at the stall is expected to bring (stallwatch.js hourValue, from what the household saw in this part of the day) over the market leg's share of the day. */
  const standerOfListing = (l, run) => {
    const sale = l.person.forSale, price = townOf(rt.state.snap, l.town.id).price?.[sale?.good];
    if (!(price >= 0)) throw new Error(`stall duty: dayValue is on but the snapshot has no price of ${sale?.good} in town ${l.town.id}`); // with the hour valued, the goods must be valued too: no guessing
    const expected = hourValue(memories.get(keyOf(l))?.[partNow(run)], price, packUnits(l) ?? sale.units) * HOURS_PER_DAY * MARKET_SHARE;
    return standerFor(l.person.id, expected, household(l).map(m => m.person));
  };
  /** Query. The lister whose listing entry `e` stands at (their own id for their own listing), or null when they stand at none. Without dayValue (switch scarcePay off) a seller stands at their own listing, as before. */
  const standsFor = (e, run) => {
    if (e.person.dayValue === undefined) return goods(e) ? e.person.id : null;
    return household(e).find(l => hasGoodsToSell(l.person, packUnits(l)) && standerOfListing(l, run) === e.person.id)?.person.id ?? null;
  };
  /** Command. One look at a standing keeper: the hours since the last look and a sale since then (the stall took coin) go into his household's memory for this part of the day. Mutates `memories` and `standing`. */
  const watch = (e, run) => {
    const lister = rt.avatars.entries.get(rt.stalls.standsFor?.get(e.person.id)) ?? e, coin = coinOf(lister), last = standing.get(e.person.id);
    standing.set(e.person.id, {now: run.now, coin});
    if (!last || run.now < last.now) return; // the first look of a stand: nothing has passed yet
    const key = keyOf(lister), taken = Math.max(0, coin - last.coin);
    memories.set(key, noted(memories.get(key) ?? {}, partNow(run), (run.now - last.now) / DS * HOURS_PER_DAY, taken > 0 ? 1 : 0, taken));
  };
  return {
    id: "stall",
    wants: (e, run) => {
      if (unfed(e)) { rt.stalls.standsFor?.delete(e.person.id); return null; } // no stand on an empty stomach (else the stop below would end it and the next look start it again)
      if (rt.fieldwork?.ownWorkLeft(e)) { rt.stalls.standsFor?.delete(e.person.id); return null; } // own work first: a farmer with today's field work still to do does it before he stands (no market window: once the work is done he stands freely)
      const lister = e.places?.stall && !e.bd?.dim && (e.person.dayValue !== undefined || demand(e)) ? standsFor(e, run) : null; // with dayValue the pay test is standerFor (the hour at the stall worth his other hour); without it, someone elsewhere wants the good; in the dark nobody opens (he and the buyers must see: bodies.js dim, the light the work uses)
      if (lister === null || lister === e.person.id) rt.stalls.standsFor?.delete(e.person.id); else rt.stalls.standsFor.set(e.person.id, lister); // the desk opens the lister's listing in this person's hands (stallsale.js update)
      if (lister === null) return null;
      standing.delete(e.person.id); // a new stand: its first look sets the baseline
      return {doing: STALL_DOING, spot: e.places.stall.spot, target: e.places.stall.target, hidden: false};
    },
    stops: (e, run, r) => {
      if (r && tooDark(r, true)) return "dark"; // the light at the stall is gone (the test the work uses): he packs up and goes home
      if (unfed(e)) return "hungry"; // a keeper at his stall with a bar at the sprint level and no meal of his own leaves it to eat (the stall closes with the duty); before this nothing but sold-out, dark or no pay released him: Lukas Gale stood at bar 0 with a food errand waiting (market12 trace)
      if (!goods(e)) return "sold out";
      watch(e, run);
      return standsFor(e, run) === null ? "standing no longer pays" : null; // the start question asked again with what he has seen since (a keeper with 7543 grain and no buyer sees his rate fall)
    },
  };
}

/** The market duties in the order the day offers them (first that wants something wins; a duty in progress is not interrupted): the one place that order is written. */
export const MARKET_DUTY_ORDER = ["draw", "bake", "stow", "unfed", "give", "stock", "shop", "stall"]; // "give" (giftbytie.js, need4): a donor who agreed to bring food to a hungry kin or friend goes right after the hungry's own trip; "stock" (day/unfed.js stockDuty, mind14): after the hungry's trip, before the day's trip: a household with less than a day of edible food in its larder sends one adult for bread

/**
 * Command. Adds the market duties to a runtime's emergent days in MARKET_DUTY_ORDER. The order is the rule: a keeper leaves for an errand when one is due, BEFORE he stands: his goods to bring home (stow), his own bake (bake), a hungry body's food (unfed: outranks every other trip),
 * the day's trip (shop: the input of his trade first, then the household's food: stallbuy.js isInput), and only then the stall, which holds its keeper until his goods are sold. Before this a stall (registered first) held its keeper all day and a baker with coin and a grain order never shopped.
 * Not approved by the owner (main's note 12-30: the rule is explicit, one place). Mutates rt.avatars.emergent.
 * @param {object} rt - the runtime (avatars, bakers, bakes, shop, unfed) @param {{shopping: boolean, stalls: boolean}} on - which of the two groups the sim supports (shoppingOn, stallsOn)
 * @example addMarketDuties(rt, {shopping: true, stalls: true}) // [...emergent.duties.keys()] ends with "draw", "bake", "stow", "unfed", "give", "stock", "shop", "stall"
 */
export function addMarketDuties(rt, {shopping, stalls}) {
  const add = duty => rt.avatars.emergent.addDuty(duty);
  if (shopping) { add(rt.bakers.duty()); add(rt.bakes.duty()); add(rt.shop.stowDuty()); add(rt.unfed.duty()); add(rt.unfed.gift.duty()); add(rt.unfed.stockDuty()); add(rt.shop.shopDuty()); }
  if (stalls) add(stallDuty(rt));
  const added = MARKET_DUTY_ORDER.filter(id => rt.avatars.emergent.duties.has(id)), shown = [...rt.avatars.emergent.duties.keys()].filter(id => MARKET_DUTY_ORDER.includes(id));
  if (added.join() !== shown.join()) throw new Error(`market duties are out of order: ${shown.join()} (the rule: ${MARKET_DUTY_ORDER.join()})`);
}
