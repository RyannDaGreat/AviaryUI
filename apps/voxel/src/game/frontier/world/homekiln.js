/**
 * Rung K of the unfed ladder (need2 wrote it, need3 landed it; main's decision, NOT approved by the owner): a hungry villager whose household holds wheat (enough for one batch of bread in its house crate) and who found no bread to buy
 * bakes it himself at a kiln that stands on his household's lot (the lot and the one-cell ring round it). The ladder is: own larder, buy, THIS, forage. Nothing is built here: a household with no kiln gets no rung
 * (the building rungs, bench and kiln made by hand on the lot's yard, are a later job; the kiln recipe is read from the player's recipes: items.js, 8 rubble at a bench).
 * He takes the wheat out of the house crate (booked by the crate's own take), bakes with the actor's craft (booked pack_make) at the kiln, and keeps the loaves as shopping (rt.shop.carrying): the hunger eats from the pack
 * (day/packmeal.js) and the stow duty puts what is left in the crate. The errand is steps built when their turn comes from the world and the pack, so a refusal or the dusk ends it and it is built again from what is left.
 *
 * Glossary: rung = one step of the unfed ladder (own larder, buy, kiln, forage); batch = the wheat one bread recipe takes (3) and the loaves it makes (1); ring = the one-cell ring of ground round a lot.
 */
import {Errand} from "../../actor/errands.js";
import {bodyWalker} from "./actorwork.js";
import {currentOf} from "./day/run.js";
import {recipes} from "../../items.js";
import {ID} from "../../blocks.js";
import {inventoryOver} from "../../inventory.js";
import {serving} from "./day/hunger.js";
import {HUNGER_MAX} from "../../actor/actor.js";
import {kilnFire, KILN_FIRE, loadCap, firingSeconds} from "../../actor/kilnfire.js";
import {KILN_SPECS, hours, GAME_HOUR_S, canLoad} from "../../actor/kilnheat.js";
import {ID as V9} from "../v9/data.js";
import {reportLoudly} from "./systems.js";

/**
 * Pure function. A step that waits `seconds` (game time) with nothing else done. @param {string} label @param {number} seconds
 * @example waitStep("waits", 1).job().seconds // 1
 */
export const waitStep = (label, seconds) => ({label, job: () => ({verb: "wait", seconds, finish: () => ({})})});

/**
 * Pure function. A step that repeats `each` (a list of steps) until `done(actor)` says so, built when its turn comes (an errand expands a step with `steps` then).
 * @param {string} label @param {(a: object) => boolean} done @param {(a: object) => Array} each
 * @example whileStep("w", () => true, () => []).steps({}) // []
 */
export const whileStep = (label, done, each) => ({label, steps: a => (done(a) ? [] : [...each(a), whileStep(label, done, each)])});

/**
 * Query. The steps of one firing at the kiln in `cell` (switch kilnFire; main's ruling 12-31, not approved by the owner), after he stands at it: light it with logs if it is cold (logs from his pack: a refusal ends the errand),
 * wait for it to heat, load `loaves` loaves of the wheat in his pack, shut the door, tend the fire while they bake, take them out. The words of each step are the card's.
 * @param {{x: number, y: number, z: number}} cell @param {number} loaves @param {{n: number}} baked - set to the loaves the batch gave (0 when it burnt)
 * @returns {Array}
 */
export const fireSteps = (cell, loaves, baked, kind = "kiln") => [...heatSteps(cell, kind), ...loadSteps(cell, loaves, baked, kind)];

/**
 * Query. The first steps of a firing: light the kiln with logs if it is cold, then wait until it is hot (a refusal of the feed verb, no logs, ends the errand loudly).
 * @param {{x: number, y: number, z: number}} cell @param {string} [kind] - "kiln" or "oven" @returns {Array}
 */
export function heatSteps(cell, kind = "kiln") {
  const spec = KILN_SPECS[kind], stateOf = a => a.kilnsOfRealm().stateAt(cell);
  return [
    {label: `lights the ${kind}`, steps: a => (stateOf(a).phase === "cold" ? [{label: `lights the ${kind} with ${spec.logsToLight} logs`, job: b => b.feedKilnJob(cell, spec.logsToLight)}] : [])},
    whileStep(`waits for the ${kind} to heat`, a => ["hot", "cold"].includes(stateOf(a).phase), () => [waitStep(`waits for the ${kind} to heat`, KILN_FIRE.pollSeconds)]),
  ];
}

/**
 * Query. The steps of a hot kiln: load the loaves, shut the door, tend, take them out (takeSteps).
 * @param {{x: number, y: number, z: number}} cell @param {number} loaves @param {{n: number}} baked @param {string} [kind] @returns {Array}
 */
export const loadSteps = (cell, loaves, baked, kind = "kiln") => [
  {label: `loads ${loaves} loaves`, job: a => a.loadKilnJob(cell, loaves)},
  {label: `shuts the ${kind} door`, job: a => a.shutKilnJob(cell)},
  ...takeSteps(cell, baked, kind),
];

/**
 * Query. The last steps of a firing: tend the fire while the loaves bake, then take them out. Alone, they finish a batch he loaded on an earlier day (the day's end cut the errand: the batch stays in the kiln and is his).
 * @param {{x: number, y: number, z: number}} cell @param {{n: number}} baked - set to the loaves the batch gave (0 when it burnt) @param {string} [kind] - "kiln" or "oven"
 * @returns {Array}
 */
export function takeSteps(cell, baked, kind = "kiln") {
  const spec = KILN_SPECS[kind], stateOf = a => a.kilnsOfRealm().stateAt(cell), tending = hours(spec.stokeEveryH) - KILN_FIRE.tendSeconds;
  return [
    whileStep("tends the fire while the loaves bake", a => stateOf(a).tray !== "baking", () => [{label: "tends the fire while the loaves bake", job: a => a.tendKilnJob(cell)}, waitStep("tends the fire while the loaves bake", tending)]),
    {label: "takes the loaves out", job: a => { const job = a.takeLoavesJob(cell), fin = job.finish; job.finish = () => { const r = fin(); baked.n = r.out === BREAD ? r.n : 0; return r; }; return job; }},
  ];
}

const GRAIN = "wheat", BREAD = "bread";
/** Cells of ground round a lot's own cells that still count as the lot (the margin the houses leave: Glenrock's lots are built full, so a household's kiln stands in this ring). */
const LOT_RING = 1;

/**
 * Pure function. What one batch of bread costs and makes, read from the recipes.
 * @param {Array<{out: string, n: number, in: Array<[string, number]>}>} all - items.js recipes
 * @returns {{wheat: number, bakeN: number}} wheat a batch takes; loaves a batch makes
 * @example batchOf([{out: "bread", n: 1, in: [["wheat", 3]]}]) // {wheat: 3, bakeN: 1}
 */
export function batchOf(all) {
  const bread = all.find(r => r.out === BREAD && r.in.some(([k]) => k === GRAIN));
  return {wheat: bread.in.find(([k]) => k === GRAIN)[1], bakeN: bread.n};
}

/**
 * Pure function. The x, z cells of a lot and its ring, the lot's own cells last (a kiln in the ring is found as soon as one in the house).
 * @param {{x0: number, z0: number, x1: number, z1: number}} lot - x1 and z1 inclusive @param {number} ring - cells outside the lot
 * @returns {Array<[number, number]>}
 * @example lotCells({x0: 0, z0: 0, x1: 1, z1: 0}, 1).length // 12 (2 by 1 cells inside a 4 by 3 box)
 * @example lotCells({x0: 5, z0: 5, x1: 5, z1: 5}, 0) // [[5, 5]]
 */
export function lotCells({x0, z0, x1, z1}, ring) {
  const out = [];
  for (let x = x0 - ring; x <= x1 + ring; x++) for (let z = z0 - ring; z <= z1 + ring; z++) out.push([x, z]);
  return out.sort((a, b) => Number(inside(b, {x0, z0, x1, z1})) - Number(inside(a, {x0, z0, x1, z1})));
}
const inside = ([x, z], {x0, z0, x1, z1}) => x >= x0 && x <= x1 && z >= z0 && z <= z1;

/**
 * Pure function. How many whole loaves fill the bar without waste (the player's rule: a food is eaten only when the whole item fits), at least 1.
 * @param {{hunger: number}} bar @returns {number}
 * @example loavesToFill({hunger: 3}) // 2 (17 points of room, a loaf is 8)
 * @example loavesToFill({hunger: 19}) // 1 (room for less than one: still one)
 */
export const loavesToFill = bar => Math.max(1, Math.floor((HUNGER_MAX - bar.hunger) / serving("bread").points));

/**
 * Pure function. Where the wheat a farmer brings home comes from: his own share of the field chest first (the harvest), the seed grain in his pack last (seed is the last thing a farmer eats).
 * @param {number} need - wheat wanted in the house crate beyond what it holds @param {{chest: number, pack: number}} held - his own share of the field chest, wheat in his field pack
 * @returns {{fromChest: number, fromPack: number}}
 * @example carryPlan(5, {chest: 3, pack: 9}) // {fromChest: 3, fromPack: 2}
 * @example carryPlan(2, {chest: 3, pack: 9}) // {fromChest: 2, fromPack: 0}
 * @example carryPlan(4, {chest: 0, pack: 1}) // {fromChest: 0, fromPack: 1} (all he has: less than wanted)
 */
export function carryPlan(need, {chest, pack}) {
  const fromChest = Math.min(need, chest);
  return {fromChest, fromPack: Math.min(need - fromChest, pack)};
}

/** Card words of the kiln errand. */
export const KILN_WORDS = "has no bread to buy; is baking the wheat of his house at his kiln";
/** Card words of the seed corn errand (main's ruling, NOT approved by the owner): the farmer's wheat goes to the house crate so the kiln errand can bake it. */
export const SEED_WORDS_CHEST = "fetches wheat from his field chest: nothing else to eat";
export const SEED_WORDS_PACK = "takes his seed grain home: nothing else to eat";export const KILN_WORDS_RENT = "has no bread to buy; rents";
/**
 * STAND-IN, invented, NOT approved by the owner (main's ruling 12-31, rung R): wheat paid to the owner of a kiln for one bake, by pack_give (a real goods move). The fee wanted was a tab_add in coin, but a tab entry needs a real goods
 * move (v9/tabs.js TAB_REFS, needRef: a service has none) and no sim command moves coin from one person to another. A person-to-person coin payment is on kernel16's queue: when it exists the fee moves to coin first. The size
 * (1 wheat, a third of the loaf's 3) is invented: the Qwen nobread deals give no median coin per kept rental.
 */
export const KILN_TOLL_WHEAT = 1;

/**
 * Pure function (theory35 T35-9, main's ruling 4, NOT approved by the owner). The toll in wheat for one owner's loaves in one firing of the baker's oven, worked out from the books and not from a coded number:
 * toll wheat of the firing = (logs of the firing x the wood price + the baker's hours for the firing x his pay an hour) / the wheat price; each owner pays his share of it in proportion to his loaves.
 * Whole wheat items are paid (items are integers: the hard reason), so the wheat is rounded UP. A price of 0 or less is refused loudly (the caller says which price is missing and passes the listed one, printed as such).
 * @param {{loaves: number, firingLoaves: number, logs: number, woodPrice: number, hours: number, payHour: number, wheatPrice: number}} p - loaves: this owner's; firingLoaves: all owners' loaves in the firing (at least `loaves`); logs: the firing's fuel; hours: the baker's hours for it; prices and pay in coin
 * @returns {{wheat: number, perLoaf: number, firingWheat: number}} wheat this owner pays (whole items), wheat a loaf (before rounding), wheat of the whole firing (before rounding)
 * @example ovenToll({loaves: 10, firingLoaves: 10, logs: 3, woodPrice: 2, hours: 3, payHour: 1, wheatPrice: 1.5}) // {wheat: 6, perLoaf: 0.6, firingWheat: 6} (3 logs x 2 + 3 h x 1 = 9 coin = 6 wheat)
 * @example ovenToll({loaves: 3, firingLoaves: 12, logs: 3, woodPrice: 2, hours: 3, payHour: 1, wheatPrice: 1.5}) // {wheat: 2, perLoaf: 0.5, firingWheat: 6} (a quarter of the firing: 1.5 wheat, rounded up to 2)
 */
export function ovenToll({loaves, firingLoaves, logs, woodPrice, hours, payHour, wheatPrice}) {
  if (!(wheatPrice > 0)) throw new Error(`ovenToll: the wheat price is ${wheatPrice}: no toll can be worked out`);
  if (!(firingLoaves >= loaves && loaves > 0)) throw new Error(`ovenToll: ${loaves} loaves of ${firingLoaves} in the firing`);
  const firingWheat = (logs * woodPrice + hours * payHour) / wheatPrice, perLoaf = firingWheat / firingLoaves;
  return {wheat: Math.ceil(perLoaf * loaves - 1e-9), perLoaf, firingWheat}; // 1e-9: a share that is a whole number in coin must not round up for float noise
}

/** Query (reads the switches). Whether renting a baker's oven is on: ovenRent needs kilnFire (the oven burns wood). @returns {boolean} */
export const ovenRentOn = () => kilnFire.enabled && !!V9.v9.ovenRent;

/**
 * Pure function. The price to work the toll from and the words that say where it came from: the realized price, else the listed one with the words "no realized sale of <good> yet".
 * @param {{listed: number, real: {price: number, basis: string}|null}} side - one good of oven_books @param {string} name
 * @returns {{price: number, words: string}}
 * @example priceFrom({listed: 2, real: null}, "wood") // {price: 2, words: "no realized sale of wood yet: listed price 2"}
 * @example priceFrom({listed: 2, real: {price: 1.5, basis: "realized: 3 coin for 2 units sold so far"}}, "wheat") // {price: 1.5, words: "1.5 (realized: 3 coin for 2 units sold so far)"}
 */
export const priceFrom = ({listed, real}, name) => (real ? {price: real.price, words: `${+real.price.toFixed(2)} (${real.basis})`} : {price: listed, words: `no realized sale of ${name} yet: listed price ${+listed.toFixed(2)}`});

/**
 * Pure function. What one firing of the baker's oven costs in coin by the books: the logs to light at the wood price plus the baker's hours for it at his pay an hour (the first part of ovenToll). A pay an hour below 0 (the books say a baker loses) can make it 0 or less.
 * @param {{wood: object, grain: object, payHour: number}} books @returns {{spec: object, wood: object, wheat: object, hoursOf: number, cost: number}}
 * @example +ovenCost({wood: {listed: 2, real: null}, grain: {listed: 1, real: null}, payHour: 1}).cost.toFixed(2) // 8.88 (3 logs x 2 + 2.88 h x 1)
 * @example ovenCost({wood: {listed: 0.7, real: {price: 4, basis: "b"}}, grain: {listed: 1, real: null}, payHour: -8.48}).cost < 0 // true (a baker's pay that is negative eats the fuel)
 */
export function ovenCost(books) {
  const spec = KILN_SPECS.oven, wood = priceFrom(books.wood, "wood"), wheat = priceFrom(books.grain, "wheat"), hoursOf = firingSeconds(spec, 0) / GAME_HOUR_S;
  return {spec, wood, wheat, hoursOf, cost: spec.logsToLight * wood.price + hoursOf * books.payHour};
}

/** Pure function. The books' own words for a cost: its parts. @param {object} books @returns {string} @example ovenCostWords(books) // "3 logs at wood 4.04 (realized ...) + 2.88 h at -8.48 coin an hour (jobPay of a baker (realPay off))" */
export function ovenCostWords(books) {
  const {spec, wood, hoursOf} = ovenCost(books);
  return `${spec.logsToLight} logs at wood ${wood.words} + ${+hoursOf.toFixed(2)} h at ${+books.payHour.toFixed(2)} coin an hour (${books.payBasis})`;
}

/**
 * Pure function. The toll of one lone renter's firing of the baker's oven from the books (oven_books): the fuel (logs to light) at the wood price and the baker's hours for the firing (lighting and heating, no loaves) at his pay an hour, over the wheat price (ovenToll).
 * The renter is alone in the firing (firingLoaves = loaves: he pays all of it). Throws (ovenToll) when the wheat price is missing.
 * @param {{wood: object, grain: object, payHour: number, payBasis: string}} books @param {number} loaves @returns {{wheat: number, perLoaf: number, firingWheat: number, words: string}}
 * @example ovenTollOf({wood: {listed: 2, real: null}, grain: {listed: 1.1, real: {price: 1.5, basis: "realized"}}, payHour: 1, payBasis: "jobPay"}, 10).wheat // 6 (3 logs x 2 + 2.88 h x 1 = 8.88 coin = 5.92 wheat, rounded up)
 */
export function ovenTollOf(books, loaves) {
  const {spec, wood, wheat, hoursOf, cost} = ovenCost(books);
  if (!(cost > 0)) throw new Error(`ovenTollOf: the books price the firing at ${cost} coin (${ovenCostWords(books)}): no toll can be worked out (ovenCost says so first: callers ask it)`);
  const toll = ovenToll({loaves, firingLoaves: loaves, logs: spec.logsToLight, woodPrice: wood.price, hours: hoursOf, payHour: books.payHour, wheatPrice: wheat.price});
  return {...toll, words: `${toll.wheat} wheat, ${+toll.perLoaf.toFixed(2)} a loaf: ${spec.logsToLight} logs at wood ${wood.words}, ${+hoursOf.toFixed(2)} h at ${+books.payHour.toFixed(2)} coin an hour (${books.payBasis}), over wheat ${wheat.words}`};
}

/**
 * Pure function. The loaves a renter's wheat makes at the oven when he pays `toll` of it and bakes ALL the rest, at most the tray (loadCap: a hard cap, the hot window of the oven).
 * @param {number} wheat - all he holds @param {number} toll @param {number} perLoaf - wheat a loaf takes @param {number} cap @returns {number}
 * @example ovenLoaves(30, 6, 3, 100) // 8
 * @example ovenLoaves(900, 6, 3, 100) // 100 (the tray)
 * @example ovenLoaves(7, 6, 3, 100) // 0
 */
export const ovenLoaves = (wheat, toll, perLoaf, cap) => Math.max(0, Math.min(cap, Math.floor((wheat - toll) / perLoaf)));

/**
 * Pure function. Whether a renter's loaves are worth more to him than the toll wheat: the loaves at the bread price of the books (realized, else listed) against the toll at the wheat price (the same books). Not approved by the owner: this test, and the bread price as the value of a loaf (the code holds no other value of a loaf: a hungry man's need shows in the town's bread price).
 * @param {{bread: object, grain: object}} books @param {number} loaves @param {number} toll - wheat
 * @returns {{ok: boolean, value: number, cost: number, words: string}}
 * @example ovenWorth({bread: {listed: 3, real: null}, grain: {listed: 1, real: null}}, 8, 6).ok // true (8 loaves at 3 = 24 coin for 6 wheat at 1 = 6 coin)
 * @example ovenWorth({bread: {listed: 0.5, real: null}, grain: {listed: 2, real: null}}, 2, 6).ok // false (1 coin of bread for 12 coin of toll)
 */
export function ovenWorth(books, loaves, toll) {
  const bread = priceFrom(books.bread, "bread"), wheat = priceFrom(books.grain, "wheat"), value = loaves * bread.price, cost = toll * wheat.price;
  return {ok: value > cost, value, cost, words: `${loaves} loaves at bread ${bread.words} are worth ${+value.toFixed(2)} coin, the toll of ${toll} wheat at wheat ${wheat.words} costs ${+cost.toFixed(2)} coin`};
}

export class KilnDesk {
  /** @param {object} rt - the FrontierRuntime */
  constructor(rt) {
    this.turnedAway = []; // switch ovenRent: each renter turned away at a baker's oven: {day, renter, owner, why}, once a renter a day
    this.said = []; // switch ovenRent: the town log lines (tolls, refusals)
    this.books = new Map(); this.booksAsked = new Map(); // switch ovenRent: baker id -> the sim's books {day, value} of the day (the baker's time is in them), and baker id -> the day they were asked for
    this.declined = new Map(); // switch ovenRent: renter id -> {day, words} when the loaves are not worth the toll to him
    this.rt = rt;
    this.batch = batchOf(recipes);
    this.running = new Map(); // person id -> {errand, e}
    this.over = new Map(); // person id -> why the errand ended ("baked" or the refusal)
    this.log = []; // how each errand ended, for a test and the town log
    this.failedOn = new Map(); // person id -> sim day of his last refused errand (the duty goes down the ladder for that day)
    this.found = new Map(); // lot -> the kiln's cell last found there
    this.baked = 0; // loaves made
    this.rents = []; // each kiln rent paid: {day, renter, owner, wheat}
  }

  /**
   * Query. The cell {x, y, z} of the kiln that stands on a person's home lot (or its ring), or null. A kiln found once is looked at again before it is used (the block may be gone).
   * @param {object} e - the person's entry @returns {{x: number, y: number, z: number}|null}
   */
  kilnOf(e) { return this.kilnAt(e.places?.homeLot); }

  /**
   * Query. The cell {x, y, z} of the kiln that stands on a lot (or its ring), or null. A kiln found once is looked at again before it is used.
   * @param {object|undefined} lot @returns {{x: number, y: number, z: number}|null}
   */
  kilnAt(lot) {
    const world = this.rt.g.world;
    if (!lot) return null;
    const known = this.found.get(lot);
    const isKiln = id => id === ID.kiln || (kilnFire.enabled && id === ID.kiln_lit); // a lit kiln is the same kiln
    if (known && isKiln(world.getBlock(known.x, known.y, known.z))) return known;
    for (const [x, z] of lotCells(lot, LOT_RING)) {
      const y = this.rt.ground.heightAt(x, z) + 1;
      if (isKiln(world.getBlock(x, y, z))) { this.found.set(lot, {x, y, z}); return {x, y, z}; }
    }
    this.found.delete(lot);
    return null;
  }

  /**
   * Query. Whether the rung applies: his household's house crate holds a batch of wheat, his lot has a kiln, and the errand did not fail for him today.
   * @param {object} e @returns {boolean}
   */
  applies(e) {
    const food = this.rt.packs?.houseFood(e.person.id);
    if (!food || this.failedOn.get(e.person.id) === this.rt.state.snap.day) return false;
    const run = this.running.get(e.person.id), carried = this.rt.fieldwork?.grainToCarry(e), grain = (food.goods.grain ?? 0) + (carried ? carried.chest + carried.pack : 0); // a farmer's wheat in his field chest and pack goes home first (bringSteps)
    if (run?.rent || run?.bring) return true; // under way
    if (this.kilnOf(e)) return grain >= this.batch.wheat;
    const best = grain >= this.batch.wheat + KILN_TOLL_WHEAT ? this.rentFor(e).best : null; // an oven's toll is at least a wheat: a cheaper test first
    if (!best) return false;
    const toll = this.tollWheat(e, best);
    if (toll === null || grain < this.batch.wheat + toll) return false; // an oven's toll waits for the books (null)
    if (best.kind !== "oven") return true;
    const worth = ovenWorth(this.booksFor(best.owner), this.loavesFor(e, grain, toll, true), toll);
    if (!worth.ok) this.decline(e, best.owner, worth.words);
    return worth.ok;
  }

  /**
   * Command (once a renter a day: mutates `declined`, `said`). A renter who works out that the loaves are not worth the toll: the words are kept for his card and the town log.
   * @param {object} e @param {object} owner @param {string} words
   */
  decline(e, owner, words) {
    const day = this.rt.state.snap.day, id = e.person.id;
    if (this.declined.get(id)?.day === day) return;
    this.declined.set(id, {day, words: `finds the toll at ${owner.person.name}'s oven not worth it: ${words}`});
    this.said.push(`${e.person.name} ${this.declined.get(id).words}`);
  }

  /**
   * Query (asks the sim once a day per baker: mutates `books`, `booksAsked`). The sim's books for the toll of a baker's oven (oven_books: prices, and the baker's time at his dayValue), or null until the answer is there. The answer is late (a worker round trip): the desk asks once a day and says nothing until it comes; a failed ask is reported loudly.
   * @param {object} owner - the baker's entry @returns {object|null}
   */
  booksFor(owner) {
    const day = this.rt.state.snap.day, id = owner.person.id;
    if (this.books.get(id)?.day === day) return this.books.get(id).value;
    if (this.booksAsked.get(id) !== day) {
      this.booksAsked.set(id, day);
      this.rt.sim.command({kind: "oven_books", baker: id}).then(value => { this.books.set(id, {day, value}); }, error => reportLoudly("oven books", error));
    }
    return null;
  }

  /**
   * Query (booksFor). The wheat toll of an offer: an oven's from the books (null while they are on the way), a kiln's the stand-in KILN_TOLL_WHEAT.
   * @param {object} e @param {{kind: string, owner: object}} offer @returns {number|null}
   */
  tollWheat(e, offer) {
    if (offer.kind !== "oven") return KILN_TOLL_WHEAT;
    const books = this.booksFor(offer.owner);
    return books ? ovenTollOf(books, 1).wheat : null;
  }

  /**
   * Query (reads his bar, the recipe batch). The loaves he bakes of `grain` wheat when he pays `toll`: at an oven all that is left beyond the toll (at most the tray), at a kiln what his hunger needs (at least 1).
   * @param {object} e @param {number} grain @param {number} toll @param {boolean} oven @returns {number}
   */
  loavesFor(e, grain, toll, oven) {
    return oven ? ovenLoaves(grain, toll, this.batch.wheat, loadCap(KILN_SPECS.oven).loaves) : Math.max(1, Math.min(loavesToFill(e.bar), Math.floor((grain - toll) / this.batch.wheat)));
  }

  /**
   * Query. Rung R (rent), main's ruling 12-31, NOT approved by the owner: a kiln of another household that its owner lets him use now. The owner refuses when he is asleep, has no body, or is baking (draws at his kiln, bakes his shopping,
   * or another renter's errand is at it); the refusals are kept for the card. The nearest agreeing kiln is `best`.
   * @param {object} e - the renter's entry
   * @returns {{best: {owner: object, cell: object}|null, refused: Array<{owner: object, why: string}>}}
   * @example desk.rentFor(entry).best // {owner: <the baker's entry>, cell: {x, y, z}}
   */
  rentFor(e) {
    const rt = this.rt, mine = e.places?.homeLot, at = e.mob?.body, offers = [], refused = [], seen = new Set();
    for (const o of rt.avatars.entries.values()) {
      if (o === e || !o.mob?.body || (mine && o.places?.homeLot === mine)) continue;
      const cells = [o.places?.homeLot, o.places?.workLot].map(lot => ({cell: this.kilnAt(lot), kind: "kiln"}));
      if (ovenRentOn()) cells.push({cell: rt.bakes.ovenCellOf(o), kind: "oven"}); // switch ovenRent: the baker's oven is for rent too
      for (const {cell, kind} of cells) {
        if (!cell || seen.has(`${cell.x},${cell.y},${cell.z}`)) continue;
        seen.add(`${cell.x},${cell.y},${cell.z}`);
        const why = this.refusalOf(o, cell, e.person.id, kind);
        if (why) refused.push({owner: o, why, kind}); else offers.push({owner: o, cell, kind});
      }
    }
    const away = c => (at ? Math.hypot(c.cell.x - at.x, c.cell.z - at.z) : 0);
    return {best: offers.sort((a, b) => away(a) - away(b))[0] ?? null, refused};
  }

  /**
   * Query. Why the owner of a kiln will not let it be used now, or null when he agrees.
   * @param {object} owner - the owner's entry @param {{x: number, y: number, z: number}} cell @param {number} renterId - the one who asks (his own running errand is not "another renter") @param {string} [kind] - "kiln" or "oven" (switch ovenRent)
   * @returns {string|null} words ("is asleep", "is baking"; an oven: "is firing his own oven", "has his oven in use", "has no wood for the oven")
   */
  refusalOf(owner, cell, renterId, kind = "kiln") {
    const rt = this.rt, id = owner.person.id, duty = owner.day && currentOf(owner.day)?.duty;
    if (/asleep/.test(owner.mob.doing ?? "")) return "is asleep";
    if (kind === "oven") {
      if (rt.bakers?.busy.has(id) || duty === "draw") return "is baking"; // his duty "bake" is the lighting for a renter: it does not refuse
      if (rt.bakes.firings.has(id)) return "is firing his own oven";
      const ks = rt.stalls.actorOf(owner).kilnsOfRealm(), key = ks.key(cell);
      if (ks.batches.get(key) || rt.bakes.claims.has(key)) return "has his oven in use"; // loaves of another in it, or a firing claimed
      if (rt.bakes.asks.has(id) && rt.bakes.asks.get(id).renter !== renterId) return "has another renter at his oven";
      if (ks.stateAt(cell).phase === "cold" && rt.bakes.logsHeld(owner) < KILN_SPECS.oven.logsToLight) return "has no wood for the oven"; // the baker lights it with HIS logs: none, no firing
      const books = this.books.get(id)?.value; // not there yet: applies waits for them
      if (books && !(ovenCost(books).cost > 0)) return `will not fire it: the books price the firing at ${+ovenCost(books).cost.toFixed(2)} coin (${ovenCostWords(books)}), no toll`; // no toll can be worked out from a firing that costs nothing: said on the card, never a made-up price
    } else if (rt.bakers?.busy.has(id) || duty === "draw" || duty === "bake") return "is baking";
    if ([...this.running].some(([renter, r]) => renter !== renterId && r.rent && r.rent.cell.x === cell.x && r.rent.cell.z === cell.z)) return `has another renter at his ${kind}`;
    return null;
  }

  /**
   * Command (counts a turned-away renter once a day: mutates `turnedAway`, `said`). The words for the card when the wheat is there and the kilns or ovens of others stand but every owner refuses now, or null.
   * @param {object} e @returns {string|null}
   * @example desk.refusalLine(entry) // "Otto Ashby is baking: no kiln to rent"
   * @example desk.refusalLine(entry) // "Otto Ashby has no wood for the oven: no oven to rent"
   */
  refusalLine(e) {
    const food = this.rt.packs?.houseFood(e.person.id);
    if (!food || this.kilnOf(e) || (food.goods.grain ?? 0) < this.batch.wheat + KILN_TOLL_WHEAT) return null;
    const {best, refused} = this.rentFor(e), day = this.rt.state.snap.day, id = e.person.id, declined = this.declined.get(id);
    if (declined?.day === day) return `${best?.owner.person.name ?? "he"} ${declined.words}`; // his own refusal: the loaves are not worth the toll
    if (best || !refused.length) return null;
    const first = refused[0];
    for (const r of refused) if (r.kind === "oven" && !this.turnedAway.some(t => t.day === day && t.renter === id)) {
      this.turnedAway.push({day, renter: id, owner: r.owner.person.id, why: r.why});
      this.said.push(`${e.person.name} was turned away at ${r.owner.person.name}'s oven: ${r.owner.person.name} ${r.why}`);
    }
    return `${first.owner.person.name} ${first.why}: no ${first.kind} to rent`;
  }

  /**
   * Query. Where he bakes: his own kiln, else a rented one. null when none.
   * @param {object} e @returns {{cell: object, owner: object|null}|null}
   */
  route(e) {
    const run = this.running.get(e.person.id);
    if (run?.rent) return run.rent; // the errand under way keeps the kiln it was agreed at
    const own = this.kilnOf(e);
    if (own) return {cell: own, owner: null};
    const {best} = this.rentFor(e);
    return best ? {cell: best.cell, owner: best.owner, kind: best.kind} : null;
  }

  /** Query. The place the duty goes to: the kiln cell (his own, or the owner's he rents; a baker's oven: "carries his wheat to N's oven"). @param {object} e @returns {{doing: string, spot: number[], hidden: boolean}} */
  place(e) {
    const {cell, owner, kind} = this.route(e);
    if (kind === "oven") return {doing: `carries his wheat to ${owner.person.name}'s oven`, spot: [cell.x + 0.5, cell.z + 0.5], hidden: false};
    return {doing: owner ? `${KILN_WORDS_RENT} ${owner.person.name}'s kiln and pays ${KILN_TOLL_WHEAT} wheat` : KILN_WORDS, spot: [cell.x + 0.5, cell.z + 0.5], hidden: false};
  }

  /**
   * Query. The steps of the kiln errand, built when their turn comes: wheat out of the house crate (booked by the crate's own take) for the loaves his hunger needs, walk to the kiln, bake each loaf with the craft verb,
   * keep the loaves as shopping.
   * @param {object} e @returns {Array}
   */
  steps(e) {
    const rt = this.rt, {near, nearMob} = rt.actors, id = e.person.id, desk = this, baked = {n: 0}; // baked.n: the loaves the batch gave (switch kilnFire)
    return [{label: "bake the wheat of the house", steps: a => {
      const rent = this.running.get(id)?.rent ?? null, kiln = rent ? rent.cell : this.kilnOf(e), food = rt.packs.houseFood(id), toll = rent ? rent.toll.wheat : 0, oven = rent?.kind === "oven";
      if (!kiln || !food) return [];
      const loaves = this.loavesFor(e, food.goods.grain ?? 0, toll, oven), wheat = loaves * this.batch.wheat + toll;
      if (oven && loaves < 1) return [];
      const take = Math.min(wheat - a.count(GRAIN), inventoryOver(a.slotsAt(food.cell)).count(GRAIN));
      const takeSteps = take > 0 ? [...near(food.cell), {label: `take ${take} wheat from the house crate`, job: b => b.takeJob(food.cell, GRAIN, take)}] : [];
      if (oven) return [...takeSteps, ...this.ovenSteps(e, rent, loaves, baked)];
      return [
        ...takeSteps,
        ...(rent ? [...nearMob(rent.owner.mob), {label: `pay ${toll} wheat for the kiln`, job: b => b.giveJob(rt.actors.actorOfPerson(rent.owner), GRAIN, toll)},
          {label: "the rent is booked", job: () => ({verb: "check", seconds: 0, finish: () => { desk.rents.push({day: rt.state.snap.day, renter: id, owner: rent.owner.person.id, wheat: toll}); return {}; }})}] : []),
        ...near(kiln),
        ...(kilnFire.enabled ? fireSteps(kiln, loaves, baked) : [{label: `bake ${loaves} bread`, steps: b => Array.from({length: Math.floor(b.count(GRAIN) / desk.batch.wheat) * desk.batch.bakeN}, (_, i) => ({label: `bake loaf ${i + 1}`, job: c => c.craftJob(BREAD)}))}]),
        {label: "keep the loaves as shopping", job: () => ({verb: "check", seconds: 0, finish: () => { const units = kilnFire.enabled ? baked.n : loaves; if (units > 0) rt.shop.carrying.set(id, [...(rt.shop.carrying.get(id) ?? []), {good: BREAD, units}]); desk.baked += units; return {}; }})},
      ];
    }}];
  }

  /**
   * Query (switch ovenRent). The steps of a renter at a baker's oven, after his wheat is in his pack: carry it to the oven, ask the baker to light it (refuses loudly, before any toll is paid, when he cannot), pay the toll in wheat (booked pack_give; the baker's own wheat: his input),
   * wait until the oven is hot and free (the baker lights it with his own logs: homebake.js startLighting; a claim on the oven keeps the baker's own firing off while he loads), load, shut, tend, take the loaves out (loadSteps: the batch is his: Kilns.batches who),
   * carry them home as shopping. Every walk and wait says what it is on the card.
   * @param {object} e - the renter @param {{owner: object, cell: object, toll: object}} rent @param {number} loaves @param {{n: number}} baked - set to the loaves the batch gave @returns {Array}
   */
  ovenSteps(e, rent, loaves, baked) {
    const rt = this.rt, {near, nearMob} = rt.actors, id = e.person.id, desk = this, {owner, cell, toll} = rent, baker = owner.person.name, ownerId = owner.person.id;
    const named = (label, steps) => steps.map(s => ({...s, label})), key = a => a.kilnsOfRealm().key(cell), stateOf = a => a.kilnsOfRealm().stateAt(cell);
    const free = a => { const claim = rt.bakes.claims.get(key(a)), batch = a.kilnsOfRealm().batches.get(key(a)); return (claim === undefined || claim === id) && !batch; }; // no firing of the baker's and no loaves of another's in it
    const ready = a => canLoad(stateOf(a), KILN_SPECS.oven) && free(a);
    return [
      ...named(`carries wheat to ${baker}'s oven`, near(cell)),
      {label: `asks ${baker} to light the oven`, job: () => ({verb: "wait", seconds: KILN_FIRE.pollSeconds, finish: () => { rt.bakes.askLight(owner, {renter: id, name: e.person.name, cell, note: `lets ${e.person.name} use his oven for ${toll.wheat} wheat`}); return {}; }})},
      ...named(`walks to ${baker} to pay him`, nearMob(owner.mob)),
      {label: `pays ${baker} ${toll.wheat} wheat for the firing`, job: b => b.giveJob(rt.actors.actorOfPerson(owner), GRAIN, toll.wheat)},
      {label: "the toll is booked", job: () => ({verb: "check", seconds: 0, finish: () => {
        const paid = ovenTollOf(rent.books, loaves); // the books of the day he set out: this firing's toll, with his loaves
        if (paid.wheat !== toll.wheat) throw new Error(`the oven toll changed from ${toll.wheat} to ${paid.wheat} wheat between the books and the payment`);
        desk.rents.push({day: rt.state.snap.day, renter: id, owner: ownerId, wheat: paid.wheat, kind: "oven", loaves, perLoaf: paid.perLoaf});
        desk.said.push(`${e.person.name} pays ${baker} ${paid.wheat} wheat for the firing of ${loaves} loaves: toll ${paid.words}`);
        return {};
      }})},
      ...named(`walks back to ${baker}'s oven`, near(cell)),
      whileStep("waits for the oven", a => ready(a) || (!rt.bakes.asks.has(ownerId) && stateOf(a).phase === "cold"), () => [waitStep("waits for the oven", KILN_FIRE.pollSeconds)]), // the ask is gone and the oven is cold (nobody will light it): the load refuses with the reason; a lit oven is waited for
      {label: "looks at the oven", steps: a => { rt.bakes.claims.set(key(a), id); return loadSteps(cell, loaves, baked, "oven"); }},
      {label: "carries his bread home", job: () => ({verb: "check", seconds: 0, finish: () => { if (baked.n > 0) rt.shop.carrying.set(id, [...(rt.shop.carrying.get(id) ?? []), {good: BREAD, units: baked.n}]); desk.baked += baked.n; return {}; }})},
    ];
  }

  /**
   * Query. The steps of seed corn (main's ruling, NOT approved by the owner), run on the farmer's FIELD actor (the pack that holds his seed grain; the kiln errand's actor is another pack): when the house crate holds less wheat than the bake needs,
   * he fetches wheat from his own share of the field chest (the harvest), then the seed grain of his pack last, and puts it in the house crate (every move booked by the pack desk). The kiln errand then takes it from the crate as always.
   * @param {object} e - his entry @param {number} toll - wheat the bake also costs (rent) @returns {{words: string, steps: Array}|null} the card words and the steps; null when the crate holds enough or he holds no wheat
   */
  bringSteps(e, toll, oven = false) {
    const rt = this.rt, {near} = rt.actors, food = rt.packs.houseFood(e.person.id), carried = rt.fieldwork?.grainToCarry(e);
    if (!food || !carried) return null;
    const crateWheat = food.goods.grain ?? 0, loaves = this.loavesFor(e, crateWheat + carried.chest + carried.pack, toll, oven);
    const {fromChest, fromPack} = carryPlan(loaves * this.batch.wheat + toll - crateWheat, carried), n = fromChest + fromPack;
    if (n <= 0) return null;
    return {
      words: fromPack > 0 ? SEED_WORDS_PACK : SEED_WORDS_CHEST, // the card says the one act, whatever step (a walk) he is at
      steps: [
        ...(fromChest > 0 ? [...near(carried.crate), {label: "take the wheat from the field chest", job: b => b.takeJob(carried.crate, GRAIN, fromChest)}] : []),
        ...near(food.cell), {label: "put the wheat in the house crate", job: b => b.putJob(food.cell, GRAIN, n)},
      ],
    };
  }

  /** Command. Ends a person's errand: forgets it and takes the renter's words off the kiln owner's card. Mutates `running`, the owner's note. @param {number} id */
  endRun(id) {
    const rent = this.running.get(id)?.rent;
    if (rent?.kind === "oven") { // the baker is let go of the ask and the oven of the renter's claim
      this.rt.bakes.endAsk(rent.owner.person.id);
      for (const [key, who] of this.rt.bakes.claims) if (who === id) this.rt.bakes.claims.delete(key);
    }
    if (rent?.kind === "oven") this.rt.unfed.unsay(id); // his card words of the firing
    if (rent) this.rt.avatars.notes?.delete(rent.owner.person.id);
    else if (kilnFire.enabled || this.running.get(id)?.said) this.rt.unfed.unsay(id);
    this.running.delete(id);
  }

  /**
   * Command. Starts the errand of a person at his duty (his own kiln, or one he rents). A farmer whose house crate lacks the wheat first carries it home from his field (`bring`, on his field actor). Mutates `running`, the owner's note.
   * @param {object} e
   */
  start(e) {
    const id = e.person.id, route = this.route(e), oven = route?.kind === "oven", rent = route?.owner ? route : null;
    if (rent && !rent.toll) {
      const books = oven ? this.booksFor(route.owner) : null;
      if (oven && !books) throw new Error(`${e.person.name}: the oven errand started before the books were there (applies waits for them)`);
      rent.books = books; rent.toll = oven ? ovenTollOf(books, 1) : {wheat: KILN_TOLL_WHEAT}; // the toll's wheat is the same for any number of loaves (a lone renter pays the whole firing); the words with his loaves are made at the payment (ovenSteps)
    }
    const run = {errand: null, bring: null, said: false, e, rent};
    this.running.set(id, run);
    run.errand = new Errand(this.rt.actors.actorOfPerson(e), this.steps(e), bodyWalker(e));
    const bring = this.bringSteps(e, rent ? rent.toll.wheat : 0, oven);
    if (bring) { run.bring = new Errand(this.rt.fieldwork.actorOfPerson(e), bring.steps, bodyWalker(e)); run.bringWords = bring.words; }
    if (rent) this.rt.avatars.notes?.set(rent.owner.person.id, oven ? `lets ${e.person.name} use his oven for ${rent.toll.wheat} wheat` : `lets ${e.person.name} use his kiln for ${KILN_TOLL_WHEAT} wheat`); // the owner's card says the act
  }

  /**
   * Command. Ends a person's run with the errand that ended it (the bring or the bake): forgets it, notes in `over` and `log` how it ended, and a refusal sends the duty down the ladder for the day. Mutates `running`, `over`, `failedOn`, `log`.
   * @param {number} id @param {Errand} errand
   */
  conclude(id, errand) {
    const run = this.running.get(id);
    if (errand.failed && run?.rent?.kind === "oven") this.said.push(`${run.e.person.name}'s errand to ${run.rent.owner.person.name}'s oven failed: ${errand.failed.label}: ${errand.failed.why}`); // the town log: why the firing did not happen
    this.endRun(id);
    if (errand.failed) this.failedOn.set(id, this.rt.state.snap.day); // a refusal: the duty goes down the ladder (forage) for the rest of the day, then he tries again
    this.over.set(id, errand.failed ? `failed: ${errand.failed.why}` : "baked");
    this.log.push({id, why: this.over.get(id), failed: errand.failed});
  }

  /**
   * Command. One frame: a person at the duty with a kiln mode and no errand starts one; every errand goes on; one that ends says why in `over`. Mutates `running`, `over`, `failedOn`, `log`.
   * @param {number} dt - game seconds @param {(id: number) => boolean} mine - whether the duty's mode for the person is the kiln
   */
  update(dt, mine) {
    if (ovenRentOn()) for (const o of this.rt.avatars.entries.values()) if (this.rt.bakes.ovenCellOf(o)) this.booksFor(o); // switch ovenRent: the books of each baker with an oven are asked for before anyone is hungry (the answer is late; a hungry man's first look would go down the ladder without them)
    for (const e of this.rt.avatars.entries.values()) {
      const id = e.person.id, task = e.day && currentOf(e.day);
      if (task?.duty === "unfed" && task.kind === "work" && mine(id) && !this.running.has(id) && !this.over.has(id) && e.mob && !this.rt.actors.cooling(id)) this.start(e);
    }
    this.rt.actors.guardEach("kiln errand", this.running, (id, run) => { // a run that throws ends alone (actorwork.js guardEach)
      const task = run.e.day && currentOf(run.e.day);
      if (!run.e.mob || task?.duty !== "unfed") { for (const errand of [run.errand, run.bring]) if (errand) { errand.walker.release(); errand.actor.job = null; } this.endRun(id); this.log.push({id, why: run.e.mob ? `the day took him off the duty (task now ${task ? `${task.kind} ${task.duty ?? task.id}` : "none"}, errand ${JSON.stringify(run.errand.state)} at step ${run.errand.i ?? "?"})` :"the body is gone", at: run.errand.now}); return; }
      if (run.bring) { // seed corn first: the wheat goes to the house crate, then the bake begins
        run.bring.update(dt);
        this.rt.unfed.say(id, run.bringWords); run.said = true; // the card names where the wheat comes from
        if (!run.bring.over) return;
        if (run.bring.failed) { this.conclude(id, run.bring); return; }
        run.bring = null; this.rt.unfed.unsay(id);
      }
      run.errand.update(dt);
      if (kilnFire.enabled && run.errand.now && (!run.rent || run.rent.kind === "oven")) this.rt.unfed.say(id, run.errand.now); // the card says the step of the firing
      if (run.errand.over) this.conclude(id, run.errand);
    }, id => this.endRun(id));
  }
}
