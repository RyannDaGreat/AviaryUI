/**
 * Structures: villages, bridges, towers, ruins, shrines, hives and forced demo builds, stamped into columns by the generator.
 *
 * Contract (the generator calls this once per column, after terrain and trees):
 *   placeStructures(ctx) where ctx = {
 *     gen,        // the terrain object: gen.surfaceY(x, z), gen.profile(x, z), gen.canyonAt(x, z), gen.hashAt(x, y, z, salt), gen.seed
 *     cx, cz,     // the column being generated
 *     extras,     // structure requests from the world settings, e.g. [{kind: "castle", x, z}]
 *     spawns,     // push {kind, x, y, z} creature spawns that belong to this column
 *     top,        // the highest y the column holds: structures write up to it (the column is land height + headroom)
 *     set(x, y, z, id)  // write a block at a WORLD position (ignored when outside this column)
 *     get(x, y, z)      // read a block at a WORLD position (-1 when outside this column)
 *   }
 * A structure must be a pure function of (seed, its cell): every column that it overlaps must reach the same layout, and each
 * column writes only its own part.
 *
 * How it works: each natural kind lives on a grid of cells and is planned once per cell (cached per generator). A plan is a
 * list of parts, each with a world rectangle and a draw function. A column draws only the parts whose rectangle touches it.
 * Natural structures stay inside their own cell, so a column only looks at the one to four cells it overlaps. A kind with a `reach`
 * (roads, which run from town to town) also looks that many blocks further out in every direction.
 *
 * Forced requests (ctx.extras), each an object with a `kind` and world coordinates (and optionally `reach`: the most blocks its plan reaches from
 * (x, z) along x or z, so a column farther away skips it without planning it; the universe's fixed sites carry it):
 *   {kind: "village", x, z}                 a village centred on (x, z), any biome; optional `style` (villages/index.js STYLES), the organic one by default
 *   {kind: "castle", x, z}                  a 70 x 70 showpiece castle centred on (x, z)
 *   {kind: "bridge", x, z, x2, z2}          a rope bridge from (x, z) to (x2, z2) (the longer axis decides its direction)
 *   {kind: "tower", x, z}                   a stone tower
 *   {kind: "ruin", x, z}                    a ruin with loot crates
 */
import {CS} from "./constants.js";
import {rectsOverlap, growRect, makeBuilder, settleSpawns} from "./structures/kit.js";
import {CLAIM_MARGIN, marginFor, neverYields, pairMayOverlap, priorityOf, footprintOf, footprintsMeet, noteYield, setClaimSource} from "./structures/claims.js";
import {NATURAL, forcedPlan, forcedReach} from "./structures/kinds.js";
import {CROSSABLE} from "./coasters/fit.js";
/** The natural structure kinds, for modules that look a plan up by kind (vehicles/index.js reads them from here). */
export {NATURAL};
import {drawHives} from "./structures/hive.js";
import {atLeast, ERA_PRIDE} from "./world/era.js";
import {themedFlagOf} from "./people/themes.js"; // which plans give their people a theme (era 7)
import {afterPass} from "./structures/afterpass.js";
import {touchesFixedSiteIn, touchesTightSiteIn} from "./universe/fixedboxes.js";
import {allows, worldIdOf} from "./universe/profiles.js"; // the World Profile: which kinds a world may hold (universe/profiles.js)

/** Per generator: kind name -> Map(cell key -> plan or null), and forced plans by request key. */
const caches = new WeakMap();

/** Query (cached). The memo tables of a generator. */
function cacheOf(gen) {
  if (!caches.has(gen)) caches.set(gen, {cells: new Map(NATURAL.map(k => [k.name, new Map()])), forced: new Map()});
  return caches.get(gen);
}

/**
 * Pure function. The grid cells [[ix, iz], ...] of a kind whose plan may touch a world rectangle: the cells under the rectangle grown by the kind's reach.
 *
 * @example cellsAround({cell: 100}, [0, 0, 99, 99]) // [[0, 0]]
 * @example cellsAround({cell: 100, reach: 100}, [0, 0, 99, 99]).length // 9
 * @example cellsAround({cell: 100, zoneAt: () => ({rect: [500, 500, 599, 599]})}, [0, 0, 99, 99], {}) // [] (a kind with a zone: the cells whose zone the rectangle misses are left out, `gen` given)
 */
export function cellsAround({cell, reach = 0, zoneAt}, rect, gen) {
  const cells = [];
  for (let iz = Math.floor((rect[1] - reach) / cell); iz <= Math.floor((rect[3] + reach) / cell); iz++) for (let ix = Math.floor((rect[0] - reach) / cell); ix <= Math.floor((rect[2] + reach) / cell); ix++) {
    if (zoneAt && gen && !zoneTouches(zoneAt(gen, ix, iz), rect)) continue; // reserve first, design later (coasters/plan.js UNDERWORLD): a cell whose zone the rectangle misses holds no plan part there, and its plan is not designed for it
    cells.push([ix, iz]);
  }
  return cells;
}

/** Pure function. Whether a zone ({rect} or null: no zone) touches a world rectangle. @example zoneTouches({rect: [0, 0, 9, 9]}, [5, 5, 20, 20]) // true @example zoneTouches(null, [0, 0, 9, 9]) // false */
const zoneTouches = (zone, rect) => !!zone && rectsOverlap(zone.rect, rect);

/**
 * Natural kinds that may stand across the box of a fixed site: the settlements and roads the home was laid out around, the bridges and roads that run on through, and the kinds that
 * keep clear by themselves (lantern shrines, keeps, mines, the lattice, landmarks). Every other natural plan is dropped where a part of it touches a fixed site, since a natural plan cannot see a forced request.
 */
const MAY_TOUCH_FIXED_SITES = new Set(["village", "town", "city", "road", "bridge", "lshrine", "landmark", "landmark_mountain", "mine", "lattice", "keep"]);

/** Pure function. Whether a part of a plan (or its rectangle, when it lists no parts) touches the box of a fixed site of the seed's world. */
const standsOnFixedSite = (seed, plan) => plan.parts?.length ? plan.parts.some(part => part.rect && touchesFixedSiteIn(seed, part.rect)) : touchesFixedSiteIn(seed, plan.rect);

/** Settlements may stand in the box of a fixed site, but not on the real plan of a tight one (universe/fixedboxes.js touchesTightSiteIn). */
const SETTLEMENTS = new Set(["village", "town", "city"]);
/** Pure function. Whether a part of a plan (or its rectangle, when it lists no parts) touches the real plan of a tight fixed site of the seed's world. */
const standsOnTightSite = (seed, plan) => plan.parts?.length ? plan.parts.some(part => part.rect && touchesTightSiteIn(seed, part.rect)) : touchesTightSiteIn(seed, plan.rect);

/**
 * Pure function. The plan itself, or null when it is a scatter kind's plan that touches a fixed site of the seed's world (see MAY_TOUCH_FIXED_SITES). The one rule planAt
 * applies after a planner ran; tests/profiles.mjs applies it to its ungated reference planner too.
 *
 * @param {number} seed - the generator's seed number
 * @param {string} kindName - "village", "farm", ...
 * @param {object|null} plan
 * @example keepClearOfFixedSites(seedToInt("meadow"), "farm", {rect: [0, 0, 9, 9]}) // the plan (other seeds have no fixed sites)
 */
export const keepClearOfFixedSites = (seed, kindName, plan) => {
  if (!plan) return plan;
  if (!MAY_TOUCH_FIXED_SITES.has(kindName)) return standsOnFixedSite(seed, plan) ? null : plan;
  return SETTLEMENTS.has(kindName) && standsOnTightSite(seed, plan) ? null : plan;
};

/**
 * Query (cached). The plan of one natural kind in one cell, or null when the cell holds none, or when the world's profile does not allow the kind (a theme park
 * is no plan on the Moon). This is the one entry of every natural plan: the generator, the Places menu and every runtime read plans through it.
 *
 * @param {object} gen - terrain generator
 * @param {string} kindName - "village", "bridge", ...
 * @param {number} ix - cell x
 * @param {number} iz - cell z
 */
export function planAt(gen, kindName, ix, iz) {
  const memo = cacheOf(gen).cells.get(kindName), key = `${ix},${iz}`;
  if (!memo.has(key)) {
    const plan = !allows(worldIdOf(gen), `structure:${kindName}`) ? null : NATURAL.find(k => k.name === kindName).plan(gen, ix, iz, (name, rect) => plansOverlapping(gen, name, rect), (name, jx, jz) => planAt(gen, name, jx, jz));
    memo.set(key, yieldToClaims(gen, kindName, keepClearOfFixedSites(gen.seed, kindName, plan)));
  }
  return memo.get(key);
}

/** Query (built on first use: NATURAL is not ready while the modules that import structures.js are still loading). Index of each natural kind in NATURAL, for the claim priority (earlier wins, except the kinds of CLAIM_RANK_AFTER; see structures/claims.js). */
let kindIndex = null;
const KIND_INDEX = () => kindIndex ??= new Map(NATURAL.map((k, i) => [k.name, i]));

/**
 * Query. The claims {rect, claim} of a kind that reserves ground apart from its plan (`kind.zoneAt(gen, ix, iz)`, a pure function of the seed: the Underworld coaster, whose plan costs seconds to design) in the cells whose zone touches a world rectangle.
 *
 * @param {{zoneAt: Function, cell: number}} kind @param {object} gen @param {number[]} rect - [x0, z0, x1, z1]
 * @returns {Array<{rect: number[], claim: number[][]}>}
 */
const claimsOverlapping = (kind, gen, rect) => cellsAround(kind, rect, gen).map(([ix, iz]) => kind.zoneAt(gen, ix, iz));

/**
 * Query (cached plans). The claims of earlier kinds that touch a footprint of `kindName` (structures/claims.js): plans of kinds before it in NATURAL, whose
 * footprint grown by CLAIM_MARGIN meets one of the rectangles. A kind that is not a natural kind claims against nothing.
 *
 * @param {object} gen @param {string} kindName @param {number[][]} rects - [[x0, z0, x1, z1], ...]
 * @returns {Array<{kind: string, plan: object}>}
 */
function claimsAgainst(gen, kindName, rects) {
  const index = KIND_INDEX(), own = priorityOf(kindName, index), found = [];
  if (own === undefined || !rects.length) return found;
  const look = growRect([Math.min(...rects.map(r => r[0])), Math.min(...rects.map(r => r[1])), Math.max(...rects.map(r => r[2])), Math.max(...rects.map(r => r[3]))], CLAIM_MARGIN);
  for (const kind of NATURAL) {
    if (priorityOf(kind.name, index) >= own || pairMayOverlap(kind.name, kindName)) continue;
    for (const plan of kind.zoneAt ? claimsOverlapping(kind, gen, look) : plansOverlapping(gen, kind.name, look)) if (footprintsMeet(footprintOf(plan), rects, marginFor(kind.name))) found.push({kind: kind.name, plan});
  }
  return found;
}

setClaimSource(claimsAgainst);

/**
 * Query (cached plans). The plan itself, or null when it touches the claim of an earlier kind (the later plan yields; see structures/claims.js).
 * The one rule applied to every natural plan after its planner ran (tests/profiles.mjs applies it to its ungated reference planner too).
 */
export function yieldToClaims(gen, kindName, plan) {
  if (!plan || neverYields(kindName)) return plan;
  const hit = claimsAgainst(gen, kindName, footprintOf(plan))[0];
  if (!hit) return plan;
  noteYield(kindName, hit.kind);
  return null;
}

/**
 * Query (cached). Plans of one natural kind whose rectangle overlaps a world rectangle. Used by later kinds to keep clear of earlier ones.
 *
 * @param {object} gen
 * @param {string} kindName
 * @param {number[]} rect - [x0, z0, x1, z1]
 * @returns {object[]}
 */
export function plansOverlapping(gen, kindName, rect) {
  const found = [];
  for (const [ix, iz] of cellsAround(NATURAL.find(k => k.name === kindName), rect, gen)) {
    const plan = planAt(gen, kindName, ix, iz);
    if (plan && rectsOverlap(plan.rect, rect)) found.push(plan);
  }
  return found;
}

/**
 * Query (cached). The highest y a natural plan of a `tall` kind (a great coaster) has a part at in the column at world (x0, z0), or 0. The terrain makes the column tall enough for it.
 *
 * @param {object} gen @param {number} x0 @param {number} z0 @param {object[]} [extras] - the world's forced requests (a forced tall plan counts too)
 */
export function structureTop(gen, x0, z0, extras = []) {
  const rect = [x0, z0, x0 + CS - 1, z0 + CS - 1];
  let top = 0;
  for (const kind of NATURAL) if (kind.tall) for (const [ix, iz] of cellsAround(kind, rect, gen)) for (const part of planAt(gen, kind.name, ix, iz)?.parts ?? []) if (part.top && rectsOverlap(part.rect, rect)) top = Math.max(top, part.top);
  for (const plan of forcedTouching(gen, rect, extras)) for (const part of plan.parts ?? []) if (part.top && rectsOverlap(part.rect, rect)) top = Math.max(top, part.top); // a demo's tower stands in the column too
  return top;
}

/** Pure function. Whether a plan has a part inside a rectangle (a plan without parts counts as its whole rectangle). */
const standsIn = (plan, rect) => !plan.parts?.length || plan.parts.some(part => !part.rect || rectsOverlap(part.rect, rect));

/** Natural kinds that are not something standing on the ground a site must keep clear of: the real-size mountain's own entry. */
const NOT_STANDING = new Set(["landmark_mountain"]);

/**
 * Query (cached). Every structure with a part inside a world rectangle: the natural ones (villages, towers, camps, roads, ...) and, when given, the forced requests.
 * (A plan's own rectangle can be wide and mostly empty, a lantern shrine's is 200 blocks; its parts are what stands.) A site that must not cut a building
 * in half (a gym, a landing pad) asks this for its footprint grown by a margin.
 *
 * @param {object} gen - terrain generator
 * @param {number[]} rect - [x0, z0, x1, z1] world cells
 * @param {object[]} [extras] - forced structure requests of the world (universe/ fixed sites, a save's own)
 * @returns {Array<{kind: string, rect: number[]}>} empty when the rectangle is clear land
 */
export function structuresIn(gen, rect, extras = []) {
  const found = [];
  for (const kind of NATURAL) if (!NOT_STANDING.has(kind.name)) for (const plan of plansOverlapping(gen, kind.name, rect)) if (standsIn(plan, rect)) found.push({kind: kind.name, rect: plan.rect});
  const forced = cacheOf(gen).forced;
  for (const req of extras) {
    if (!allows(worldIdOf(gen), `structure:${req.kind}`)) continue; // a request the world's profile denies (or a chart record of a cube world) plans nothing
    const key = JSON.stringify(req);
    if (!forced.has(key)) forced.set(key, forcedPlan(gen, req));
    const plan = forced.get(key);
    if (plan?.rect && rectsOverlap(plan.rect, rect) && standsIn(plan, rect)) found.push({kind: req.kind, rect: plan.rect});
  }
  return found;
}

/**
 * Query. Every plan that touches a column: natural ones in kind order, then forced ones in request order.
 *
 * @param {object} ctx - structure context
 * @returns {object[]} plans
 */
function plansTouching(ctx) {
  const {gen, cx, cz, extras} = ctx, rect = [cx * CS, cz * CS, cx * CS + CS - 1, cz * CS + CS - 1], found = [];
  for (const kind of NATURAL) for (const [ix, iz] of cellsAround(kind, rect, gen)) {
    const plan = planAt(gen, kind.name, ix, iz);
    if (plan && rectsOverlap(plan.rect, rect)) found.push(plan);
  }
  return found.concat(forcedTouching(gen, rect, extras));
}

/** Query (cached plans). The plans of the forced requests that touch a rectangle, in request order. */
function forcedTouching(gen, rect, extras) {
  const forced = cacheOf(gen).forced, found = [];
  for (const req of extras ?? []) {
    if (!allows(worldIdOf(gen), `structure:${req.kind}`)) continue; // see structuresIn
    const reach = forcedReach(gen, req);
    if (reach !== undefined && !rectsOverlap([req.x - reach, req.z - reach, req.x + reach, req.z + reach], rect)) continue; // a fixed site far from this column (universe/): no plan needed
    const key = JSON.stringify(req);
    if (!forced.has(key)) forced.set(key, forcedPlan(gen, req));
    const plan = forced.get(key);
    if (plan && rectsOverlap(plan.rect, rect)) found.push(plan);
  }
  return found;
}

/**
 * Command (changes the spawn records). Era 7: tags every gnome a structure just spawned with the themed flag of the plan it stands in (people/themes.js), so the gnome is dressed
 * as its place is. A gnome in the overlap of two plans takes the first plan's flag. Spawns of places with no themed flag stay as they were.
 *
 * @param {object[]} spawns - the column's spawn records @param {number} from - index of the first record this call is about @param {object[]} plans - the plans that touch the column
 */
function flagSpawns(spawns, from, plans) {
  const themed = plans.map(plan => ({rect: plan.rect, flag: themedFlagOf(plan)})).filter(p => p.flag);
  for (let i = from; i < spawns.length; i++) {
    const s = spawns[i];
    if (s.kind !== "gnome") continue;
    const place = themed.find(p => s.x >= p.rect[0] && s.x <= p.rect[2] && s.z >= p.rect[1] && s.z <= p.rect[3]);
    if (place) s.flag = place.flag;
  }
}

/**
 * Query. The rectangles [x0, z0, x1, z1] of the parts of every standing structure that touches `rect`, except the kinds a great coaster may cross (coasters/fit.js CROSSABLE): natural plans first, then forced requests.
 *
 * @param {object} gen @param {number[]} rect @param {object[]} [extras] - forced requests
 * @returns {number[][]}
 */
function standingParts(gen, rect, extras = []) {
  const plans = [];
  for (const kind of NATURAL) if (!NOT_STANDING.has(kind.name) && !CROSSABLE.has(kind.name)) plans.push(...plansOverlapping(gen, kind.name, rect));
  const forced = cacheOf(gen).forced;
  for (const req of extras) {
    if (CROSSABLE.has(req.kind) || !allows(worldIdOf(gen), `structure:${req.kind}`)) continue;
    const key = JSON.stringify(req);
    if (!forced.has(key)) forced.set(key, forcedPlan(gen, req));
    if (forced.get(key)?.rect && rectsOverlap(forced.get(key).rect, rect)) plans.push(forced.get(key));
  }
  return plans.flatMap(plan => plan.parts?.length ? plan.parts.map(part => part.rect) : [plan.rect]).filter(r => r && rectsOverlap(r, rect));
}

/**
 * Command. Draws every structure that touches the column: villages, bridges, towers, ruins, shrines and forced requests, then hives, then the after-pass.
 *
 * @param {object} ctx - see the contract at the top of this file
 */
export function placeStructures(ctx) {
  const plans = plansTouching(ctx);
  const b = makeBuilder(ctx), spawnsBefore = ctx.spawns.length;
  b.standing = rect => standingParts(ctx.gen, rect, ctx.extras); // for the great coasters (coasters/fit.js): the standing structures near a stretch of track
  for (const plan of plans) for (const part of plan.parts) if (b.hits(part.rect)) part.draw(b);
  drawHives(b);
  settleSpawns(ctx, spawnsBefore);
  if (atLeast(ctx.gen, ERA_PRIDE)) flagSpawns(ctx.spawns, spawnsBefore, plans);
  if (plans.length) afterPass(ctx, b, spawnsBefore); // last: whatever the structures left standing in the air (structures/afterpass.js)
}
