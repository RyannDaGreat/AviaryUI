/**
 * Settlements for the zone card (owner msg 274: "the ding-dongs are super irritating when I'm going through a single village and there's multiple
 * biomes in the village"). A village, hamlet, town or city is one place: while the player is inside one, or within SETTLEMENT_MARGIN blocks of
 * its buildings, the zone is that settlement (zones.js `zoneAt`), so the regions under it never announce (announce.js); the settlement announces
 * its own name once. Roads, bridges, towers, ruins and shrines are not settlements (a road runs for hundreds of blocks and would silence every
 * region it crosses). Camps, farms and homesteads are left out too: one or two buildings, and planning a camp cell on the main thread costs up to
 * 600 ms (measured, tests/announce_settlements.mjs).
 *
 * The lookup uses the generator's own plan cache (structures.js `planAt`, the plans the world is drawn from). The main thread has not planned
 * these cells yet (the mesh workers did), and a town or city plan takes 7 to 40 ms, so a look plans at most PLANS_PER_LOOK new cells (the
 * nearest first, looking LOOKAHEAD blocks ahead of the player) and answers from the cells planned so far: the walker's own cell comes first,
 * and the ones ahead are ready before the walker gets there. It runs once per zone poll (bestiary/runtime.js ZONE_EVERY), never per frame.
 */
import {NATURAL, cellsAround, planAt} from "../structures.js";
import {rectsOverlap} from "../structures/kit.js";

/** Settlement kind (structures/kinds.js NATURAL name) -> the word that ends its name. A town plan with K < TOWN_MIN_K is a hamlet (structures/town.js townName). */
export const SETTLEMENT_WORDS = {village: "Village", town: "Town", city: "City"};
/** Blocks around a settlement's buildings that still count as inside it (owner msg 274: about 32), so the walk out of the gate stays quiet. */
export const SETTLEMENT_MARGIN = 32;
/** A town plan whose K (its half size in street blocks) is below this is a hamlet (town.js `K >= 2 ? "Town" : "Hamlet"`). */
const TOWN_MIN_K = 2;
/** Blocks ahead of the player (beyond the margin) whose cells are planned in advance: 20 s of walking at 5 blocks/s, so a cell is planned before it matters. */
const LOOKAHEAD = 100;
/** New cells one look may plan (each is 0 to 40 ms): the budget that keeps a frame from stalling. Tests pass Infinity. */
export const PLANS_PER_LOOK = 1;

/** Per generator: the cells ("kind:ix,iz") this module has planned, so a look can tell a cell that is ready from one that would cost a plan. */
const planned = new WeakMap();

/**
 * Pure function. Whether a plan has a building part within a rectangle (a plan without parts counts as its whole rectangle).
 *
 * @param {{rect: number[], parts?: {rect?: number[]}[]}} plan
 * @param {number[]} rect - [x0, z0, x1, z1]
 * @returns {boolean}
 * @example standsNear({rect: [0, 0, 50, 50], parts: [{rect: [0, 0, 4, 4]}]}, [30, 30, 60, 60]) // false (the plan's box overlaps, its buildings do not)
 * @example standsNear({rect: [0, 0, 50, 50], parts: [{rect: [40, 40, 44, 44]}]}, [30, 30, 60, 60]) // true
 * @example standsNear({rect: [0, 0, 50, 50]}, [30, 30, 60, 60]) // true
 */
export const standsNear = (plan, rect) => !plan.parts?.length || plan.parts.some(part => !part.rect || rectsOverlap(part.rect, rect));

/**
 * Pure function. The name of a settlement: its region's first word and what it is.
 *
 * @param {string} regionName - the name of the region under the settlement's middle, e.g. "Ashvel Reach"
 * @param {string} kind - a key of SETTLEMENT_WORDS
 * @param {number} [k] - a town plan's K (its size); below TOWN_MIN_K the town is a hamlet
 * @returns {string}
 * @example settlementName("Ashvel Reach", "village") // "Ashvel Village"
 * @example settlementName("Ashvel Reach", "town", 1) // "Ashvel Hamlet"
 * @example settlementName("Ashvel Reach", "town", 3) // "Ashvel Town"
 */
export const settlementName = (regionName, kind, k = TOWN_MIN_K) => `${regionName.split(" ")[0]} ${kind === "town" && k < TOWN_MIN_K ? "Hamlet" : SETTLEMENT_WORDS[kind]}`;

/**
 * Pure function. The rectangle [x0, z0, x1, z1] of blocks within `reach` of a point.
 * @example around(10, 20, 5) // [5, 15, 15, 25]
 */
const around = (x, z, reach) => [x - reach, z - reach, x + reach, z + reach];

/**
 * Command (plans cells on the generator's cache). Plans, nearest first, up to `budget` cells of the settlement kinds that lie within LOOKAHEAD of the look
 * and have not been planned by this module yet.
 *
 * @param {object} gen
 * @param {number} x @param {number} z - the look
 * @param {number} budget - how many new cells may be planned
 */
function planAhead(gen, x, z, budget) {
  const done = planned.get(gen) ?? planned.set(gen, new Set()).get(gen);
  const todo = [];
  for (const kind of Object.keys(SETTLEMENT_WORDS)) {
    const {cell} = NATURAL.find(k => k.name === kind);
    for (const [ix, iz] of cellsAround({cell}, around(x, z, SETTLEMENT_MARGIN + LOOKAHEAD))) if (!done.has(`${kind}:${ix},${iz}`)) todo.push({kind, ix, iz, d: Math.hypot((ix + 0.5) * cell - x, (iz + 0.5) * cell - z)});
  }
  todo.sort((a, b) => a.d - b.d);
  for (const {kind, ix, iz} of todo.slice(0, budget)) { planAt(gen, kind, ix, iz); done.add(`${kind}:${ix},${iz}`); }
}

/**
 * Query (reads the generator's plan cache; plans up to `budget` new cells, see planAhead). The settlement a point is inside or within
 * SETTLEMENT_MARGIN of, the nearest one when several; null on open land (and for a cell not planned yet: it is planned by a later look).
 *
 * @param {object} gen - the world's terrain (regionAt, regionName, seed, and what structures.js needs)
 * @param {number} x @param {number} z - world position
 * @param {number} [budget] - new cells this look may plan
 * @returns {{key: string, name: string, kind: string, rect: number[]}|null} key is stable while the player stays near the same settlement
 */
export function settlementAt(gen, x, z, budget = PLANS_PER_LOOK) {
  planAhead(gen, x, z, budget);
  const done = planned.get(gen), look = around(x, z, SETTLEMENT_MARGIN);
  let best = null, bestDistance = Infinity;
  for (const kind of Object.keys(SETTLEMENT_WORDS)) {
    const {cell} = NATURAL.find(k => k.name === kind);
    for (const [ix, iz] of cellsAround({cell}, look)) {
      const plan = done.has(`${kind}:${ix},${iz}`) ? planAt(gen, kind, ix, iz) : null;
      if (!plan || !rectsOverlap(plan.rect, look) || !standsNear(plan, look)) continue;
      const [x0, z0, x1, z1] = plan.rect, d = Math.hypot((x0 + x1) / 2 - x, (z0 + z1) / 2 - z);
      if (d < bestDistance) { best = {plan, kind}; bestDistance = d; }
    }
  }
  if (!best) return null;
  const {plan, kind} = best, [x0, z0, x1, z1] = plan.rect, mx = Math.round((x0 + x1) / 2), mz = Math.round((z0 + z1) / 2);
  return {key: `settlement:${kind}:${x0},${z0}`, name: settlementName(gen.regionName(gen.regionAt(mx, mz).region), kind, plan.K), kind, rect: plan.rect};
}
