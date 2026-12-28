/**
 * What an astronaut gnome has earned. A light, funny ladder and no economy: each trip that does its errand pays a few brass coins into a savings
 * number kept per named gnome; trips and savings raise the rank (a better suit, then a pet and a hut, then the title of tycoon). The numbers live
 * in the world's memory (alive/memory.js, kind "astronaut"), which the save already writes, so no save format changes.
 */
import {hash3} from "../../noise.js";
import {upFirst} from "./plan.js";

/** The memory kind and the table of ranks: trips needed, the title, suit colour, trim colour, and what comes with it. */
export const KIND = "astronaut";
export const TIERS = [
  {trips: 0, title: "cadet", suit: "#e9e9ef", trim: "#9aa4b4"},
  {trips: 2, title: "pilot", suit: "#e9e9ef", trim: "#ff9a3a"},
  {trips: 4, title: "captain", suit: "#e9e9ef", trim: "#4aa8ff", pet: true, hut: true},
  {trips: 8, title: "tycoon", suit: "#f4d35e", trim: "#fff2b0", pet: true, hut: true, tycoon: true},
];
/** Brass coins per trip by reason: [least, most]. A higher rank earns this much more per rank, and a tycoon's investments pay this share of the savings. */
export const PAY = {trade: [4, 8], mining: [3, 6], research: [2, 4], tourism: [2, 5]};
const RANK_BONUS = 1, INTEREST = 0.1;
/** What a tycoon says, one line per look at it (chosen by the trips and the name). */
export const QUIPS = [
  "Owns a share of the cheese market.",
  "Has bought a small moon. Not the Moon.",
  "Is thinking about a second ship.",
  "Wants to be a billionaire. Counting in brass coins, it has a way to go.",
  "Tips the dock gnome in crumbs of moon cheese.",
  "Wears the suit to bed, in case of meetings.",
];

/**
 * Pure function. The rank of a gnome with a number of trips.
 *
 * @param {number} trips
 * @returns {{index: number, title: string, suit: string, trim: string, pet?: boolean, hut?: boolean, tycoon?: boolean}} a TIERS row with its place in the list
 * @example tierOf(0).title // "cadet"
 * @example tierOf(2).title // "pilot"
 * @example tierOf(7).title // "captain"
 * @example tierOf(40).title // "tycoon"
 */
export function tierOf(trips) {
  let index = 0;
  for (let i = 0; i < TIERS.length; i++) if (trips >= TIERS[i].trips) index = i;
  return {index, ...TIERS[index]};
}

/**
 * Pure function. Trips still needed for the next rank, or null at the top.
 * @param {number} trips
 * @returns {{title: string, trips: number}|null}
 * @example nextTier(1) // {title: "pilot", trips: 1}
 * @example nextTier(8) // null
 */
export function nextTier(trips) {
  const next = TIERS.find(t => t.trips > trips);
  return next ? {title: next.title, trips: next.trips - trips} : null;
}

/**
 * Pure function. Coins one finished trip pays: a number in the reason's range, plus a little for rank, plus a tycoon's interest.
 *
 * @param {string} reason - key of PAY
 * @param {{trips: number, savings: number}} rec - the gnome before this trip
 * @param {number} luck - 0..1 (a hash share)
 * @returns {number} whole coins, at least 1
 * @example payFor("trade", {trips: 0, savings: 0}, 0) // 4
 * @example payFor("trade", {trips: 0, savings: 0}, 0.99) // 8
 * @example payFor("research", {trips: 4, savings: 20}, 0) // 4 (a captain: 2 base, 2 for rank)
 * @example payFor("trade", {trips: 8, savings: 100}, 0) // 17 (a tycoon: 4 base, 3 for rank, 10 interest on 100 coins)
 */
export function payFor(reason, rec, luck) {
  const [lo, hi] = PAY[reason], tier = tierOf(rec.trips);
  const base = lo + Math.floor(luck * (hi - lo + 1)), rank = tier.index * RANK_BONUS, interest = tier.tycoon ? Math.floor(rec.savings * INTEREST) : 0;
  return Math.max(1, base + rank + interest);
}

/**
 * Pure function. A tycoon's line for this look.
 * @param {string} name @param {number} trips
 * @returns {string}
 * @example QUIPS.includes(quip("Pip", 9)) // true
 */
export const quip = (name, trips) => QUIPS[hash3(name.length * 31 + name.charCodeAt(0), trips, 0, 9) % QUIPS.length];

/**
 * Pure function. The lines of an astronaut's card.
 *
 * @param {{name: string, role: string, rec: {trips: number, savings: number}, doing: string, haul: string, next: string}} a - `doing` what it does now, `haul` the ship's line, `next` the ship's next stop
 * @returns {{title: string, lines: string[]}}
 * @example cardOf({name: "Pip", role: "hauler", rec: {trips: 1, savings: 12}, doing: "unloading crates", haul: "Hauling moon cheese from the Moon to the market", next: "Next stop: the Garden Cube"}).lines[2] // "Savings: 12 coins"
 */
export function cardOf({name, role, rec, doing, haul, next}) {
  const tier = tierOf(rec.trips), more = nextTier(rec.trips), coins = n => `${n} coin${n === 1 ? "" : "s"}`;
  const lines = [`Now: ${doing}.`, `${haul}.`, `Savings: ${coins(rec.savings)}`, `Trips flown: ${rec.trips}. ${upFirst(role)} on this ship.`];
  lines.push(tier.tycoon ? quip(name, rec.trips) : `Next rank: ${more.title}, after ${more.trips} more trip${more.trips === 1 ? "" : "s"}.`);
  lines.push(`${next}.`);
  return {title: `${name}, ${tier.title}`, lines};
}

/** The ledger: reads and writes the records of the astronauts in the world's memory. */
export class Ledger {
  /** @param {{record: Function, deed: Function}} memory - alive/memory.js `Memory` @param {() => number} day - the world day now */
  constructor(memory, day) { this.memory = memory; this.day = day; }

  /** Query. The record of a gnome (a new one has no trips). @param {string} key @returns {{trips: number, savings: number, hut: (number[]|null)}} */
  get(key) {
    const d = this.memory.deed(KIND, key);
    return {trips: d?.trips ?? 0, savings: d?.savings ?? 0, hut: d?.hut ?? null};
  }

  /** Command. Pays a finished trip into the record and counts it. @param {string} key @param {string} reason @param {number} luck @returns {{rec: object, paid: number, rankUp: boolean}} */
  pay(key, reason, luck) {
    const rec = this.get(key), paid = payFor(reason, rec, luck), next = {...rec, trips: rec.trips + 1, savings: rec.savings + paid};
    this.memory.record(KIND, key, this.day(), next);
    return {rec: next, paid, rankUp: tierOf(next.trips).index > tierOf(rec.trips).index};
  }

  /** Command. Adds coins to a gnome's savings (a buyer paid it). @param {string} key @param {number} coins */
  earn(key, coins) { const rec = this.get(key); this.memory.record(KIND, key, this.day(), {...rec, savings: rec.savings + coins}); }

  /** Command. Remembers where a gnome's hut stands. @param {string} key @param {number[]} spot */
  setHut(key, spot) { this.memory.record(KIND, key, this.day(), {...this.get(key), hut: spot}); }
}
