/**
 * The fisher's plans on the rig: the chains of plans (rigplan.js, written with shopplans.js PlanBuilder) of the three things a fisher does at the shore. FETCH: take the rod from its peg on the rack behind
 * the spot. CATCH (one unit of the sim's fish): cast, wait for the bite, haul (the fish clears the water and flies to the bank), hang the rod on its peg, take the fish, put it into the basket that stands beside the
 * spot, take the rod again. DELIVER: hang the rod on its peg, take the basket in both hands, carry it along the shore to the landing, set it down beside the heap, take the fish out one at a time and lay each on
 * the heap (the sim's fish stock, drawn as a heap), carry the empty basket back and set it down at its place. fishcrew.js decides WHEN (the sim's goods) and plays them.
 *
 * Glossary: unit = one fish (claimed from the ledger when the cast begins, done when it lies on the heap); n = fish in the basket (the basket model basket_n shows them: a new id for each n, as the plan
 * builder's swaps); base = the number of fish already on the heap when a delivery begins (the heap slot of the first fish tipped); landing = fishplaces.js landingOf; place = {pos, rot} in the WORLD.
 * Every duration and offset below not taken from the game is invented and not approved by the owner.
 */
import {PlanBuilder} from "./shopplans.js";

import {lyingAt} from "./rigthings.js";
import {stationAt} from "./woodplans.js";
import {shoreRoute, shoreBack, fishSlot} from "./fishplaces.js";
import {basketSlot} from "./fishstyles.js";
import {BASKET_SLOTS} from "./catchfx.js";
import {swingTimes, arcAt} from "./rigswing.js";

/** The job, the sim's good, and the act name a fisher's plan plays under (workview.js tells a watched town by it). */
export const FISH_JOB = "fisher", FISH_GOOD = "fish", FISH_ACT = "fisher_rig";

/** Seconds the bobber floats before the fish bites (the old cast cycle was 14 s in all), and seconds the bobber dips at the bite before the haul. Not approved by owner. */
export const WAIT_SECONDS = 5, BITE_SECONDS = 0.8;
/** Seconds the bobber is in the air after the release of the cast, the fish after the haul's lift, and the blocks they rise at the top of the arc. Not approved by owner. */
export const BOBBER_FLIGHT = 0.6, FISH_FLIGHT = 0.7, BOBBER_RISE = 1.2, FISH_RISE = 0.9;
/** Blocks along the frontage from the heap's first piece to where the basket is set down, and blocks ahead of the person the basket stands (the arms reach about 0.5). Not approved by owner. */
export const BASKET_ALONG = 1.3, BASKET_AHEAD = 0.4;
/** The sound played at the haul's lift (the fish leaves the water: audio.js "splash") and its volume. Not approved by owner. */
export const HAUL_SOUND = ["splash", 0.4];
/** Blocks the bobber sinks at the bite. Not approved by owner. */
export const DIP = 0.12;

/** Pure function. The ids of a fisher's things: the rod, the basket holding n fish and the n-th fish. @example idsOf(7).basket(2) // "basket:7:2" */
export const idsOf = pid => ({rod: `rod:${pid}`, basket: n => `basket:${pid}:${n}`, fish: c => `fish:${pid}:${c}`});

/**
 * Pure function. The world place of the slot-th fish lying in a basket that lies at a place (the basket's frame turned by its yaw).
 * @param {{pos: number[], rot: number[]}} basket @param {number} i @returns {{pos: number[], rot: number[]}}
 * @example slotWorld({pos: [10, 41, 20], rot: [0, 0, 0]}, 0).pos // [9.79, 40.955, 20]
 */
export function slotWorld(basket, i) {
  const s = basketSlot(i), yaw = basket.rot[1], c = Math.cos(yaw), d = Math.sin(yaw);
  return {pos: [basket.pos[0] + c * s.pos[0] + d * s.pos[2], basket.pos[1] + s.pos[1], basket.pos[2] - d * s.pos[0] + c * s.pos[2]], rot: [0, yaw + s.rot[1], 0]};
}

/** Pure function. The station of a person at their spot turned to face a place (so a hand reaches it without a step). @param {{stand: number[]}} pl - fishplaces.js fisherPlaces @param {{pos: number[]}} place */
const facing = (pl, place) => stationAt(pl.stand, [place.pos[0], place.pos[2]]);

/** Command. Adds a swing step of the rod to the phase being written. @param {PlanBuilder} b @param {string} style - "cast" | "haul" @param {object} st @param {string} tag */
const swing = (b, style, st, tag, sound) => { b.cur.steps.push({kind: "swing", tool: "rod", style, st, tag, ...(sound ? {sound} : {})}); return b; };

/** Command. Declares the rod and the basket (holding n fish, lying at its place) in a builder; the rod hangs on its peg or is held. @param {PlanBuilder} b @param {object} g @param {number} n @param {boolean} held */
function declare(b, g, n, held) {
  const ids = idsOf(g.pid);
  b.object(ids.rod, "rod", "rod", "one_hand", held ? {held: true} : {place: g.pl.rodOnRack}).object(ids.basket(n), "basket", `basket_${n}`, "two_hands", {place: g.pl.basket});
  return b;
}

/**
 * Pure function. The plans that take the rod from its peg and stand at the spot, ready to cast (one phase).
 * @param {{pid: number, pl: ReturnType<import("./fishplaces.js").fisherPlaces>}} g @param {{x: number, z: number, yaw: number}} from - where the fisher stands now
 * @returns {object[]} plans
 * @example fetchPlans({pid: 1, pl: fisherPlaces(site, 0, () => 41)}, st).length // 1
 */
export function fetchPlans(g, from) {
  const b = declare(new PlanBuilder(from), g, 0, false);
  return b.take(idsOf(g.pid).rod, g.pl.rackSt).finish(g.pl.st);
}

/**
 * Pure function. The plans of one fish, from the spot with the rod in hand and `n` fish already in the basket: cast, wait, haul, hang the rod on its peg, take the fish, put it in the basket, take the rod up
 * again. The fish exists from the lift of the haul (it flies to the bank: `appearsDelay`).
 * @param {{pid: number, c: number, pl: object}} g - c: this fish's number (a new id for each) @param {number} n @returns {object[]} plans (two phases: the basket changes model when the fish is in)
 */
export function catchPlans(g, n) {
  const {pl, pid} = g, ids = idsOf(pid), fish = ids.fish(g.c), b = declare(new PlanBuilder(pl.st), g, n, true);
  b.object(fish, "fish", "fish", "two_hands", {place: pl.fishHook});
  swing(b, "cast", pl.st, "cast"); b.pause(pl.st, WAIT_SECONDS, "wait");
  const haulAt = b.cur.steps.length; swing(b, "haul", pl.st, "haul", HAUL_SOUND);
  b.put(ids.rod, pl.rodOnRack, pl.rackSt).take(fish, pl.rackSt).put(fish, slotWorld(pl.basket, n), facing(pl, pl.basket), {tag: "stow"});
  b.next(pl.st, {[ids.basket(n)]: {id: ids.basket(n + 1), model: `basket_${n + 1}`}}).drop(fish);
  const phases = b.take(ids.rod, pl.rackSt).finish(pl.st);
  phases[0].objects[fish] = {...phases[0].objects[fish], hidden: true, appearsAtHit: haulAt, appearsDelay: FISH_FLIGHT};
  return phases;
}

/**
 * Pure function. Where the basket is set down at the landing and where the person stands to do it, for a heap that already holds `base` fish.
 * @param {{heap: object}} landing @param {number} base @returns {{place: {pos: number[], rot: number[]}, st: {x: number, z: number, yaw: number}}}
 */
export function landBasket(landing, base) {
  const {heap} = landing, first = fishSlot(heap, base), stand = [first.stand[0] + heap.along[0] * BASKET_ALONG, first.stand[1] + heap.along[1] * BASKET_ALONG];
  const at = [stand[0] - heap.out[0] * BASKET_AHEAD, stand[1] - heap.out[1] * BASKET_AHEAD];
  return {place: lyingAt("basket_0", at, heap.ground, heap.yaw), st: {x: stand[0], z: stand[1], yaw: heap.yaw}};
}

/**
 * Pure function. The plans of a delivery from the spot, rod in hand and `n` fish in the basket: hang the rod, carry the basket to the landing, tip the fish onto the heap one by one (the fish lie in the
 * heap's slots `base`, `base + 1`...: the "drop" step of each is where the ledger counts it), carry the empty basket back and set it down at its place.
 * @param {{pid: number, pl: object, site: object, slot: number, landing: object}} g @param {number} n - 1.. @param {number} base - fish on the heap now
 * @returns {object[]} plans, a phase for each fish
 */
export function deliverPlans(g, n, base) {
  const {pl, pid, site, slot, landing} = g, ids = idsOf(pid), lb = landBasket(landing, base), b = declare(new PlanBuilder(pl.st), g, n, true);
  b.put(ids.rod, pl.rodOnRack, pl.rackSt).take(ids.basket(n), facing(pl, pl.basket)).walk(shoreRoute(site, slot, [lb.st.x, lb.st.z], landing.via)).put(ids.basket(n), lb.place, lb.st);
  for (let k = n; k >= 1; k--) {
    const s = fishSlot(landing.heap, base + n - k), fish = ids.fish(`${base}:${n - k}`);
    b.next(lb.st, {[ids.basket(k)]: {id: ids.basket(k - 1), model: `basket_${k - 1}`}}).object(fish, "fish", "fish", "two_hands", {place: slotWorld(lb.place, k - 1)});
    b.take(fish, lb.st).walk([s.stand]).put(fish, s.place, {x: s.stand[0], z: s.stand[1], yaw: s.yaw}, {tag: "drop"}).walk([[lb.st.x, lb.st.z]]);
  }
  b.take(ids.basket(0), lb.st).walk(shoreBack(site, slot, [lb.st.x, lb.st.z], landing.via)).put(ids.basket(0), pl.basket, facing(pl, pl.basket));
  return b.finish(facing(pl, pl.basket));
}

/**
 * Pure function. The plan of a fisher standing at the spot with nothing to do: the rod on its peg, the basket (n fish) at its place.
 * @param {{pid: number, pl: object}} g @param {number} n @param {{x: number, z: number, yaw: number}} st @returns {object[]}
 */
export const restPlans = (g, n, st) => declare(new PlanBuilder(st), g, n, false).finish(st);

/**
 * Pure function. The plan that hangs the rod, held, on its peg from where the fisher stands (the basket empty at its place).
 * @param {{pid: number, pl: object}} g @param {{x: number, z: number, yaw: number}} here @returns {object[]}
 */
export const returnPlans = (g, here) => declare(new PlanBuilder(here), g, 0, true).put(idsOf(g.pid).rod, g.pl.rodOnRack, g.pl.rackSt).finish(g.pl.rackSt);

/** Pure function. Seconds a fisher's basket may hold at most before it must be carried to the landing (the basket's own room: the model has BASKET_SLOTS places). @example BASKET_ROOM // 6 */
export const BASKET_ROOM = BASKET_SLOTS;

/**
 * Pure function. What the line, the bobber and the flying fish look like at a moment of a catch plan: `tag` is the step's tag, `b` the seconds since its turn ended.
 * The bobber leaves the rod's tip at the release of the cast, lands on the water at `water` and floats there (it dips at the bite); at the lift of the haul the fish leaves the water and flies to the bank.
 *
 * @param {string} tag - "cast" | "wait" | "haul" @param {number} b @param {number[]} tip - world point of the rod's tip @param {{bobber: number[], fishHook: {pos: number[]}}} pl
 * @returns {{bobber: number[]|null, fish: number[]|null, end: number[]|null}} end = where the line ends (the bobber or the fish), null: no line
 * @example fxAt("wait", 1, [0, 42, 0], {bobber: [4, 40, 0], fishHook: {pos: [0, 41, 1]}}).bobber // [4, 40, 0]
 * @example fxAt("cast", 0.1, [0, 42, 0], {bobber: [4, 40, 0], fishHook: {pos: [0, 41, 1]}}).end // null
 */
export function fxAt(tag, b, tip, pl) {
  const none = {bobber: null, fish: null, end: null}, float = (dip = 0) => { const p = [pl.bobber[0], pl.bobber[1] - dip, pl.bobber[2]]; return {bobber: p, fish: null, end: p}; };
  if (tag === "cast") { const t = b - swingTimes("cast").hits[0]; if (t < 0) return none; const p = t >= BOBBER_FLIGHT ? pl.bobber : arcAt(tip, pl.bobber, BOBBER_RISE, t / BOBBER_FLIGHT); return {bobber: p, fish: null, end: p}; }
  if (tag === "wait") return float(b > WAIT_SECONDS - BITE_SECONDS ? DIP : 0);
  if (tag === "haul") {
    const hit = swingTimes("haul").hits[0];
    if (b < hit) return float(DIP);
    const k = Math.min(1, (b - hit) / FISH_FLIGHT), p = arcAt(pl.bobber, pl.fishHook.pos, FISH_RISE, k);
    return {bobber: null, fish: p, end: p};
  }
  return none;
}
