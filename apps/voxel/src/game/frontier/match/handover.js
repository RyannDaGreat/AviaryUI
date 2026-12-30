/**
 * Hand-over generators: the state a town keeps while nobody is near (the aggregate), and the world made from it when someone comes back. One kind of state per function pair: stock piles, and a person's place in their day.
 * Glossary: leave = the town goes from embodied to aggregate (what must be remembered is taken); return = the aggregate becomes bodies and piles again; the record is exact (counts), the world drawn from it is a pure function of it.
 */
import {pileSlots, yardPiles} from "../world/goodsshow.js";
import {squareSpots} from "../world/paint.js";
import {legAt, LEGS} from "../world/schedule.js";
import {spawnBody} from "./headtown.js";

/**
 * Pure function. The stock the town leaves with: an exact copy of the counts per good (the piles shown are only a picture of these; the counts are what must survive the time away).
 * @param {Object<string, number>} stock - good -> units @returns {Object<string, number>} a frozen copy
 * @example leaveStock({paper: 10, wood: 0}) // {paper: 10, wood: 0}
 */
export const leaveStock = stock => Object.freeze({...stock});

/**
 * Pure function. The piles a town shows for a stock: the square's pile of every good and the yard pile of every workplace, each with its models (course by course) and where it stands. Goods without a model (pileSlots throws) are not drawn: they are listed in `undrawn`.
 * @param {{cx: number, cz: number, lots: object[], stock: Object<string, number>}} town - plan town (only its geometry is used) @param {Object<string, number>} stock - good -> units
 * @returns {{square: Array<{good: string, at: number[], units: number, slots: object[]}>, yards: Array<{id: string, good: string, at: number[], units: number, slots: object[]}>, undrawn: string[]}}
 * @example pilesOfStock(town, {grain: 10}).square[0].slots.length // 3 (the models of ten units of grain)
 */
export function pilesOfStock(town, stock) {
  const goods = Object.keys(stock), withStock = {...town, stock}, undrawn = [];
  const slotsOf = (good, units) => { try { return pileSlots(good, units); } catch (e) { if (!/no model for good/.test(e.message)) throw e; undrawn.push(good); return null; } }; // only the one named case: a good the picture has no model for
  const square = squareSpots(withStock, goods).piles.map(p => ({good: p.good, at: p.at, units: stock[p.good] ?? 0, slots: slotsOf(p.good, stock[p.good] ?? 0)})).filter(p => p.slots);
  const yards = yardPiles(withStock).map(y => ({...y, slots: slotsOf(y.good, y.units)})).filter(y => y.slots);
  return {square, yards, undrawn: [...new Set(undrawn)]};
}

/**
 * Query. Where a person is in their day at a time of day: the leg of the day, how far through the leg, and the spot the day puts them at. This is all that is kept of a person while their town is aggregate (the day is a pure function of the clock).
 * @param {object} head - makeHeadTown result @param {object} entry - Avatars entry @param {number} tod - time of day 0..1
 * @returns {{leg: string, share: number, x: number, z: number, doing: string, moving: boolean}}
 * @example leaveDay(head, entry, 0.15) // {leg: "work", share: 0.25, x: 818.5, z: 344.5, doing: "works", moving: false}
 */
export function leaveDay(head, entry, tod) {
  const at = head.av.placeAt(entry, tod), leg = legAt(tod), t = tod < leg.from ? tod + 1 : tod;
  return {leg: leg.name, share: (t - leg.from) / (leg.to - leg.from), x: at.x, z: at.z, doing: at.doing, moving: !!at.moving};
}

/**
 * Command. The person comes back after the time away: a body is made standing where the day puts them at `tod` now (nothing remembered from the body that left: the day is a function of the clock). Does nothing for a person who already has a body.
 * @param {object} head @param {object} entry @param {number} tod @returns {{leg: string, share: number, x: number, z: number, doing: string, moving: boolean}} where they were put
 */
export function returnDay(head, entry, tod) {
  const at = leaveDay(head, entry, tod);
  spawnBody(head, entry, at);
  return at;
}

/**
 * Pure function. What a town keeps of its buildings under way: for each work (a lot being built, a change of a house, the wall) the key, how many of its blocks are laid and how many it has. The blocks are laid in order, so the count is the whole state.
 * @param {Map<string, {ops: number[][], laid: number, kind: string}>} works - rt.works.works
 * @returns {Object<string, {laid: number, total: number, kind: string}>}
 * @example leaveBuilds(new Map([["lot:1,2#1", {ops: [[0, 40, 0, 5], [1, 40, 0, 5]], laid: 1, kind: "build"}]])) // {"lot:1,2#1": {laid: 1, total: 2, kind: "build"}}
 */
export const leaveBuilds = works => Object.fromEntries([...works].map(([key, w]) => [key, {laid: w.laid, total: w.ops.length, kind: w.kind}]));

/**
 * Command. The town comes back: a work that stands where it was left shows at least the blocks the hands had laid (the aggregate may have laid more, never fewer): any block of the record the work does not yet show is laid now, in order, through the works' own `put`. A work that is gone (finished or its lot changed while away) is not brought back.
 * @param {{works: Map<string, object>, put: Function}} registry - rt.works @param {Object<string, {laid: number}>} record - leaveBuilds result
 * @returns {{restored: number, kept: number, gone: number}} blocks laid to catch up, works that already showed enough, works no longer there
 */
export function returnBuilds(registry, record) {
  let restored = 0, kept = 0, gone = 0;
  for (const [key, rec] of Object.entries(record)) {
    const w = registry.works.get(key);
    if (!w) { gone++; continue; }
    if (w.laid >= rec.laid) { kept++; continue; }
    while (w.laid < rec.laid) { registry.put(w, w.ops[w.laid]); restored++; }
  }
  return {restored, kept, gone};
}

/**
 * Query. How many of a work's first `count` blocks stand in the world as the work says (a block to take stands gone): the check that the blocks shown are the blocks laid.
 * @param {{getBlock: Function}} world @param {{ops: number[][]}} work @param {number} count @returns {number}
 */
export const blocksStanding = (world, work, count) => work.ops.slice(0, count).filter(([x, y, z, id, take]) => world.getBlock(x, y, z) === (take ? 0 : id)).length;

/**
 * Pure function. Game seconds of working legs of the day (LEGS "work") that have passed at a time of day: what the day says a worker has worked so far, the aggregate's whole idea of "hours worked today".
 * @param {number} tod - time of day 0..1 @param {number} daySeconds - game seconds in a day (720)
 * @returns {number}
 * @example workSecondsPlanned(0.5, 720) // 100.8 (the two work legs, .12-.20 and .38-.44, are 0.14 of the day)
 * @example workSecondsPlanned(0.1, 720) // 0
 */
export const workSecondsPlanned = (tod, daySeconds) => daySeconds * LEGS.filter(l => l.name === "work").reduce((s, l) => s + Math.max(0, Math.min(tod, l.to) - l.from), 0);

/**
 * Query. What a person holds in their hands at a time of day, by the day: {prop, count} or null (a basket of the round, a dish, a pack).
 * @param {object} head @param {object} entry @param {number} tod @returns {{prop: string, count: number}|null}
 */
export const carryAt = (head, entry, tod) => head.av.placeAt(entry, tod).carry ?? null;

/**
 * Pure function. What a person leaves with of their body's needs: the sim's own number (0 = fed, 1 = starving), kept exactly. Today the sim holds 0 for every villager in every town (a food-shortage figure, not a daily hunger): it has no eating time at all.
 * @param {{hunger: number}} person @returns {{hunger: number}}
 * @example leaveHunger({hunger: 0.2}) // {hunger: 0.2}
 */
export const leaveHunger = person => ({hunger: person.hunger});
