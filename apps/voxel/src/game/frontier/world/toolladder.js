/**
 * ONE tool ladder for every trade (acts17; not approved by the owner as a whole). A person who needs a tool of a KIND (hatchet, pickaxe, hoe: the part of the item key after the tier) gets it by three rungs, in order, never by a gift:
 *   (i) his own store: the tool, or its parts, in his pack, his work crate or his house crate;
 *   (ii) a purchase: what is missing is bought from whoever sells it (the market's shop errand: `buy.head` for the head material, `buy.logs` for logs);
 *   (iii) by hand with the player's own recipes (items.js `recipes`) at a workbench: planks from a log, sticks from planks, a bench from planks if none stands by his crate, then the tool.
 * The head material is the tier's (rubble, or planks for the wood tier). Tiers are tried in the order the caller gives: the first whose head he holds or can buy.
 * A buy callback either returns steps (he does them) or throws ActorRefusal in words (the shop errand is under way, or nobody sells it: the errand ends with the words and is tried again later).
 * Generalises farm/hoechain.js hoeSteps and pickchain.js pickSteps (rubble tier); those files are not changed here.
 *
 * Glossary: kind = the tool's type (hatchet, pickaxe, hoe, spade, sword); tier = its material (items.js TIERS); head = the tool's head material item; ladder = the three rungs above; chain = the steps that make a tool from its parts.
 */
import {ActorRefusal} from "../../actor/actor.js";
import {inventoryOver} from "../../inventory.js";
import {recipes} from "../../items.js";
import {stationsNear} from "../../blockwork.js";
import {blocks} from "../../blocks.js";
import {stockAt} from "./crateladder.js"; // a crate that does not stand holds nothing (no "is not a container" from slotsAt)

const STICK_KEY = "stick", BENCH_ITEM = "workbench", HAND = "hand", PLANK_TAG = "#plank", LOG_TAG = "#log";

/**
 * Pure function. What a tool is made of, from the recipes.
 *
 * @param {Array<{out: string, in: Array<[string, number]>, n?: number, station?: string}>} all - items.js `recipes`
 * @param {string} key - the tool's item key
 * @returns {{tool: string, station: string, head: string, headN: number, sticks: number, stickN: number, stickPlanks: number, benchPlanks: number, plankN: number}} stickN = sticks one craft makes; stickPlanks = planks one stick craft takes; plankN = planks one log makes
 *
 * @example toolNeeds(recipes, "rubble_hatchet") // {tool: "rubble_hatchet", station: "bench", head: "rubble", headN: 3, sticks: 2, stickN: 4, stickPlanks: 2, benchPlanks: 4, plankN: 4}
 * @example toolNeeds(recipes, "wood_hoe").head // "#plank"
 */
export function toolNeeds(all, key) {
  const tool = all.find(r => r.out === key), stick = all.find(r => r.out === STICK_KEY && r.station === HAND);
  const plank = all.find(r => r.out.endsWith("_planks")), bench = all.find(r => r.out === BENCH_ITEM), [head, headN] = tool.in.find(([k]) => k !== STICK_KEY);
  return {tool: tool.out, station: tool.station, head, headN, sticks: tool.in.find(([k]) => k === STICK_KEY)[1], stickN: stick.n, stickPlanks: stick.in.find(([k]) => k === PLANK_TAG)[1], benchPlanks: bench.in.find(([k]) => k === PLANK_TAG)[1], plankN: plank.n};
}

/**
 * Pure function. What is still to do for one tool, given what he holds in all his stores together (pack and crates): the head to buy, the logs to get, the crafts to make.
 *
 * @param {object} needs - toolNeeds
 * @param {{head: number, sticks: number, planks: number, logs: number, bench: boolean}} held - `head` counts the head material (ignored for a plank head), `bench` whether a bench stands by the crate
 * @returns {{headShort: number, logsShort: number, plankCrafts: number, stickCrafts: number, makeBench: boolean}}
 *
 * @example ladderPlan(toolNeeds(recipes, "rubble_hatchet"), {head: 0, sticks: 0, planks: 0, logs: 0, bench: false}) // {headShort: 3, logsShort: 2, plankCrafts: 2, stickCrafts: 1, makeBench: true}
 * @example ladderPlan(toolNeeds(recipes, "rubble_hatchet"), {head: 3, sticks: 0, planks: 0, logs: 1, bench: true}) // {headShort: 0, logsShort: 0, plankCrafts: 1, stickCrafts: 1, makeBench: false}
 * @example ladderPlan(toolNeeds(recipes, "wood_hoe"), {head: 0, sticks: 2, planks: 0, logs: 0, bench: true}) // {headShort: 0, logsShort: 1, plankCrafts: 1, stickCrafts: 0, makeBench: false}
 */
export function ladderPlan(needs, held) {
  const stickCrafts = Math.ceil(Math.max(0, needs.sticks - held.sticks) / needs.stickN), woodHead = needs.head === PLANK_TAG;
  const planksNeeded = stickCrafts * needs.stickPlanks + (held.bench ? 0 : needs.benchPlanks) + (woodHead ? needs.headN : 0);
  const plankCrafts = Math.ceil(Math.max(0, planksNeeded - held.planks) / needs.plankN);
  return {headShort: woodHead ? 0 : Math.max(0, needs.headN - held.head), logsShort: Math.max(0, plankCrafts - held.logs), plankCrafts, stickCrafts, makeBench: !held.bench, planksNeeded};
}

/** How far a bench may stand from the crate: inside the reach of a workbench from the crate's cell (blockwork.js STATION_REACH is 4; one block short so he stands at the crate and reaches it). */
const BENCH_FROM_CRATE = 3;
/** How many cells deep inside a lot's door the door's way runs (the way a body walks in and out; not approved by the owner). */
const DOOR_WAY_DEPTH = 2;

/**
 * Pure function. Where a bench may be set on a workplace lot when none stands by his crate (a player's rule, not approved by the owner): a free cell INSIDE the lot, on solid ground that is not a path, not in the door's way (the door's outside cell and the cells
 * DOOR_WAY_DEPTH deep inside it, one block either side), and within BENCH_FROM_CRATE of the crate; the nearest to the crate first.
 *
 * @param {(x: number, y: number, z: number) => number} get - block id at a cell
 * @param {{x0: number, z0: number, x1: number, z1: number}} lot @param {{door: number[], out: number[]}} door - paint.js doorOf: [x, z] of the door cell and the cell outside it
 * @param {{x: number, y: number, z: number}} crate @param {(id: number) => boolean} solidGround - ground a bench may stand on (not a path, not replaceable)
 * @returns {{x: number, y: number, z: number}|null}
 *
 * @example benchCellInLot(() => 0, {x0: 0, z0: 0, x1: 6, z1: 6}, {door: [3, 6], out: [3, 7]}, {x: -1, y: 5, z: 7}, () => true) // null (no ground under any cell)
 * @example benchCellInLot((x, y, z) => (y < 5 ? 1 : 0), {x0: 0, z0: 0, x1: 6, z1: 6}, {door: [3, 6], out: [3, 7]}, {x: -1, y: 5, z: 7}, id => id === 1) // {x: 0, y: 5, z: 6}
 */
export function benchCellInLot(get, lot, {door, out}, crate, solidGround) {
  const inward = [door[0] - out[0], door[1] - out[1]], way = [out, ...Array.from({length: DOOR_WAY_DEPTH + 1}, (_, k) => [door[0] + inward[0] * k, door[1] + inward[1] * k])];
  const inWay = (x, z) => way.some(([wx, wz]) => Math.abs(wx - x) <= 1 && Math.abs(wz - z) <= 1), cells = [];
  for (let z = lot.z0; z <= lot.z1; z++) for (let x = lot.x0; x <= lot.x1; x++) {
    const d = Math.hypot(x - crate.x, z - crate.z);
    if (d <= BENCH_FROM_CRATE && !inWay(x, z) && get(x, crate.y, z) === 0 && solidGround(get(x, crate.y - 1, z))) cells.push({x, y: crate.y, z, d});
  }
  cells.sort((a, b) => a.d - b.d);
  return cells[0] ? {x: cells[0].x, y: cells[0].y, z: cells[0].z} : null;
}

/**
 * Pure function. The uses a tool in a pack has left, or 0 when he holds none of that key (inventory.js stack.dur: a player sees it as the wear bar).
 *
 * @param {Array<{id: number, n: number, dur?: number}|null>} slots @param {number} id - item id
 * @returns {number} the most uses left among the stacks of that item
 *
 * @example usesLeft([{id: 7, n: 1, dur: 40}, null, {id: 7, n: 1, dur: 90}], 7) // 90
 * @example usesLeft([null], 7) // 0
 */
export const usesLeft = (slots, id) => slots.reduce((best, s) => s && s.id === id ? Math.max(best, s.dur ?? Infinity) : best, 0);

/** How far from the crate a workbench is looked for: the reach of a station (blockwork.js STATION_REACH is 4). */
const BENCH_SCAN = 4;

/**
 * Query. The cell of the workbench nearest to a crate within BENCH_SCAN of it; refuses in words when none stands.
 * @param {{getBlock: Function}} actor @param {{x: number, y: number, z: number}} crate @returns {{x: number, y: number, z: number}}
 * @example benchCellOf(actor, {x: 10, y: 41, z: 20}) // {x: 11, y: 41, z: 18} (a bench block two blocks from the crate)
 */
export function benchCellOf(actor, crate) {
  let best = null;
  for (let y = crate.y - 1; y <= crate.y + 1; y++) for (let z = crate.z - BENCH_SCAN; z <= crate.z + BENCH_SCAN; z++) for (let x = crate.x - BENCH_SCAN; x <= crate.x + BENCH_SCAN; x++) {
    const id = actor.getBlock(x, y, z), d = Math.hypot(x - crate.x, y - crate.y, z - crate.z);
    if (id > 0 && blocks[id].station === "bench" && (!best || d < best.d)) best = {x, y, z, d};
  }
  if (!best) throw new ActorRefusal("no workbench stands by his crate");
  return {x: best.x, y: best.y, z: best.z};
}

/**
 * Pure function. The uses all the tools of some items have left together in a pack (stack.dur, inventory.js: what a player reads as the wear bar); a stack of n tools counts n times its `dur`.
 *
 * @param {Array<{id: number, n: number, dur?: number}|null>} slots @param {Set<number>} ids - item ids of the tools
 * @returns {number}
 *
 * @example usesHeld([{id: 7, n: 1, dur: 40}, null, {id: 7, n: 1, dur: 90}, {id: 8, n: 1, dur: 5}], new Set([7])) // 130
 * @example usesHeld([null], new Set([7])) // 0
 */
export const usesHeld = (slots, ids) => slots.reduce((sum, s) => s && ids.has(s.id) ? sum + (s.dur ?? 0) * s.n : sum, 0);

/**
 * Query (reads the pack and crates as the steps run). The steps to get a tool of `kind` for a person standing anywhere: take what he has in pack and crates, buy the head and logs he lacks (rung ii), make the rest by hand at a bench (rung iii).
 * Refuses in words before any walk when no tier can be made. Each step is built when its turn comes, from what the pack holds then.
 *
 * @param {object} o
 * @param {string} o.kind - "hatchet", "pickaxe", "hoe" ...
 * @param {string[]} o.tiers - tiers he may make, tried in this order (e.g. ["rubble", "wood"])
 * @param {Array<{crate: {x: number, y: number, z: number}, name: string}>} o.crates - his crates; he makes the tool beside the first
 * @param {(cell) => Array} o.near - walk steps to within reach of a cell
 * @param {(cell) => {x: number, y: number, z: number}|null} o.benchSpotOf - where a bench may stand for a crate cell (null: no cell)
 * @param {{head: (actor, n: number) => Array, logs: (actor, n: number) => Array, canBuyHead?: (key: string) => boolean}} o.buy - rung (ii): both return steps or throw ActorRefusal in words; canBuyHead says whether anyone sells that head material (default: nobody)
 * @returns {Array} errand steps
 *
 * @example toolSteps({kind: "hatchet", tiers: ["rubble"], crates: [{crate: c, name: "crate"}], near: () => [], benchSpotOf: () => null, buy: {head: () => [], logs: () => []}}).map(s => s.label) // ["take what the hatchet is made of", "make the hatchet"]
 */
export function toolSteps({kind, tiers, crates, near, benchSpotOf, buy}) {
  const inCrate = (a, c, key) => stockAt(a, c.crate, key), allOf = (a, key) => a.count(key) + crates.reduce((s, c) => s + inCrate(a, c, key), 0);
  const benchHere = a => stationsNear(a.getBlock, [crates[0].crate.x, crates[0].crate.y, crates[0].crate.z]).has("bench");
  const needsOf = tier => toolNeeds(recipes, `${tier}_${kind}`);
  const tierOf = a => tiers.find(t => { const n = needsOf(t); return n.head === PLANK_TAG || allOf(a, n.head) >= n.headN || !!buy.canBuyHead?.(n.head); }) ?? (() => { throw new ActorRefusal(`cannot make a ${kind}: no ${tiers.join(" or ")} head in his pack and crates, and nobody sells it to him`); })();
  const plankKey = a => recipes.find(r => r.out.endsWith("_planks") && a.count(r.in[0][0]) > 0)?.out ?? (() => { throw new ActorRefusal("has no log to make planks of"); })();
  const craft = (label, key) => ({label, job: a => a.craftJob(key)});
  let tookReady = false; // rung (i): a finished tool in a crate of his is taken whole, nothing is made
  const take = {label: `take what the ${kind} is made of`, steps: a => {
    const readyKey = tiers.map(t => `${t}_${kind}`).findLast(k => crates.some(c => inCrate(a, c, k) > 0)), readyIn = readyKey && crates.find(c => inCrate(a, c, readyKey) > 0);
    tookReady = !!readyKey;
    if (readyKey) return [...near(readyIn.crate), {label: `take the ${readyKey} from the ${readyIn.name}`, job: b => b.takeJob(readyIn.crate, readyKey, 1)}];
    const need = needsOf(tierOf(a)), steps = [], bench = benchHere(a);
    const held = {head: need.head === PLANK_TAG ? 0 : a.count(need.head), sticks: a.count(STICK_KEY), planks: a.count(PLANK_TAG), logs: a.count(LOG_TAG), bench};
    const grabs = new Map(); // crate -> [[key, n]]
    const grab = (key, want, have) => { // takes up to `want` of key from the crates in order; returns how many it got
      let got = 0;
      for (const c of crates) { const n = Math.min(want - got, inCrate(a, c, key)); if (n > 0) { grabs.set(c, [...(grabs.get(c) ?? []), [key, n]]); got += n; } }
      return got;
    };
    if (need.head !== PLANK_TAG) held.head += grab(need.head, Math.max(0, need.headN - held.head));
    held.sticks += grab(STICK_KEY, Math.max(0, need.sticks - held.sticks));
    held.planks += grab(PLANK_TAG, Math.max(0, ladderPlan(need, held).planksNeeded - held.planks));
    held.logs += grab(LOG_TAG, ladderPlan(need, held).logsShort);
    const plan = ladderPlan(need, held);
    for (const [c, list] of grabs) steps.push(...near(c.crate), ...list.map(([key, n]) => ({label: `take ${n} ${key} from the ${c.name}`, job: b => b.takeJob(c.crate, key, n)})));
    if (plan.headShort > 0) steps.push(...buy.head(a, plan.headShort)); // rung ii: the head he lacks is bought (the call throws in words while the errand is under way or when nobody sells it)
    if (plan.logsShort > 0) steps.push(...buy.logs(a, plan.logsShort)); // rung ii, then iii: logs are bought, else broken from a tree by hand
    return steps;
  }};
  const make = {label: `make the ${kind}`, steps: a => {
    if (tookReady) return [];
    const need = needsOf(tierOf(a)), plan = ladderPlan(need, {head: 0, sticks: a.count(STICK_KEY), planks: a.count(PLANK_TAG), logs: a.count(LOG_TAG), bench: benchHere(a)});
    const bench = plan.makeBench ? [craft("make a workbench by hand", BENCH_ITEM), {label: "set the workbench", steps: () => { const cell = benchSpotOf(crates[0].crate); if (!cell) throw new ActorRefusal("has no free cell by the crate to set a workbench"); return [...near(cell), {label: `set the workbench at ${cell.x},${cell.y},${cell.z}`, job: b => b.placeJob(cell, BENCH_ITEM)}]; }}] : []; // he walks to where he can see and reach the cell first (a block in the way refused the placement from the crate)
    const atBench = {label: "stand at the workbench", steps: b => near(benchCellOf(b, crates[0].crate))}; // the tool is crafted within reach of the bench itself, not of the crate (a bench 3 blocks from the crate can be 7 from where he stood)
    return [...near(crates[0].crate), ...Array.from({length: plan.plankCrafts}, (_, i) => ({label: `make planks ${i + 1} of ${plan.plankCrafts} by hand`, job: b => b.craftJob(plankKey(b))})), ...bench, atBench, ...Array.from({length: plan.stickCrafts}, () => craft("make sticks by hand", STICK_KEY)), craft(`make the ${kind}`, need.tool)];
  }};
  return [take, make];
}
