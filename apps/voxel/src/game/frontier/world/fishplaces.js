/**
 * Where the fisher's things are kept and where the fish go, as world places the people walk to and the stage draws things at. Each fisher has their own spot on the shore (sites.js fishSite spots) and at it:
 * a rod rack (a rail with a peg, an arm's length behind them, inland) where the rod hangs, the wicker basket on the ground beside them, and the places the rod and the landed fish lie while the hands are
 * busy. The catch goes to the LANDING: the open ground inland of the jetty where the town's fish are heaped (the sim's fish stock, drawn as a heap of fish: shopplaces.js heapOf/slotOf), found once from
 * the ground like the woodcutters' landing (landing.js). Everything is a pure function of the site and the ground, so the painter, the people and the stage agree.
 *
 * Glossary: spot = a shore cell where one angler stands (sites.js); stand = the angler's [x, z]; inland = the unit vector from the lake's middle to the stand (away from the water); ring = the walk along the
 * shore, a block inland of the spots; landing = the heap of fish and the cell people stand at to lay fish on it; station = {x, z, yaw} where a person stands for a step (woodplans.js stationAt).
 * Every distance below not taken from the game is invented and not approved by the owner.
 */
import {rackFrom, lyingAt} from "./rigthings.js";
import {stationAt} from "./woodplans.js";
import {fishLevelOf} from "./sites.js";
import {sideToward} from "./landing.js";
import {ROUND_WALK_SPEED} from "./rounds.js";
import {laneCells} from "./streets.js";

/** Blocks inland of a stand that the walk along the shore runs (clear of the rack rails at 0.25 to 0.55 and of the people standing at their spots). */
export const RING_OFFSET = 1.0;
/** Blocks to the person's right and ahead (facing the water) that the basket stands at (its long side along the shore), that the landed fish lies (left of the person, near the water edge). */
export const BASKET_AT = {right: 0.36, ahead: -0.1};
/** Where the caught fish hangs on its line while the rod is on the rack, seen from the person standing at the rack: blocks to the right, ahead and above the soles (hand height). Not approved by owner. */
export const HOOK = {right: -0.1, ahead: 0.3, height: 0.7};
/** Cells inland from the jetty's root that the landing is first tried at, how far it is tried out to, and the shifts along the shore tried (nearest to the jetty first). */
const LANDING_FROM = 2, LANDING_TO = 14, SHIFT_MAX = 16, SHIFTS = [0, ...Array.from({length: SHIFT_MAX}, (_, i) => [i + 1, -(i + 1)]).flat()]; // along the shore: 0, 1, -1, 2, -2 ... (the shore by a town is crowded with spots, so the whole rim is tried)
/** Cells along the frontage either side of the landing's door that must be clear (the heap is two wide and gets rows out into the lane), and rows out. */
export const CLEAR_ALONG = 5, CLEAR_ROWS = 3;
/** Unit vectors, by the side the frontage faces (toward the town), of OUT and ALONG (as landing.js). */
/** Blocks high one fish lies (fishstyles.js fish model at scale 1.2) and its heap model, as shopplaces.js slotOf pieces. */
export const FISH_PIECE = {model: "fish", height: 0.12};
const OUT = {n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0]}, ALONG = {n: [1, 0], s: [1, 0], e: [0, 1], w: [0, 1]};

/** Pure function. The unit vector from a lake's middle to a stand: the way inland. @example inlandOf({x: 0, z: 0}, [3, 4]) // [0.6, 0.8] */
export const inlandOf = (lake, stand) => { const d = Math.hypot(stand[0] - lake.x, stand[1] - lake.z); return [(stand[0] - lake.x) / d, (stand[1] - lake.z) / d]; };

/** Pure function. A point `right` to the right of and `ahead` of a station, on the ground (yaw 0 faces -z). @example offsetFrom({x: 1, z: 1, yaw: 0}, 1, 2) // [2, -1] */
export const offsetFrom = (st, right, ahead) => [st.x + Math.cos(st.yaw) * right - Math.sin(st.yaw) * ahead, st.z - Math.sin(st.yaw) * right - Math.cos(st.yaw) * ahead];

/** Blocks from the middle of the fish or the basket to the points round it that must stand on level ground (more fails on some shore spots, where no side is level: the ends of a thing may hang a little over the step). Not approved by owner. */
export const FOOTPRINT = 0.1;

/**
 * Pure function. Where the basket goes beside a person at a station: the basket on one side (BASKET_AT), the side swapped when the ground
 * there is not level with the soles (a thing never hangs over a step or a gap). Throws when neither way is level.
 *
 * @param {{x: number, z: number, yaw: number}} st @param {(x: number, z: number) => number} groundAt - world y of the soles at a point @param {number} ground - y of the soles at the station
 * @returns {{basketAt: number[]}} [x, z] of the basket
 * @example layoutOn({x: 0, z: 0, yaw: 0}, () => 41, 41).basketAt // [0.36, 0.1]
 */
export function layoutOn(st, groundAt, ground) {
  const level = p => [[0, 0], [FOOTPRINT, 0], [-FOOTPRINT, 0], [0, FOOTPRINT], [0, -FOOTPRINT]].every(([dx, dz]) => groundAt(p[0] + dx, p[1] + dz) === ground); // the blocks under the middle and the ends of the thing
  for (const side of [1, -1]) {
    const basketAt = offsetFrom(st, BASKET_AT.right * side, BASKET_AT.ahead);
    if (level(basketAt)) return {basketAt};
  }
  throw new Error(`fishplaces: the ground beside the spot at ${st.x},${st.z} is not level on either side for the basket`);
}

/**
 * Pure function. The places of fisher number `slot` of a town at their own spot on the shore.
 *
 * @param {{lake: object, spots: Array<{stand: number[], target: number[]}>}} site - sites.js fishSite @param {number} slot - the fisher's turn (more fishers than spots share spots in turn)
 * @param {(x: number, z: number) => number} groundAt - world y of the soles at a point
 * @returns {{stand: number[], target: number[], water: number, st: {x: number, z: number, yaw: number}, rackSt: {x: number, z: number, yaw: number}, rack: ReturnType<typeof rackFrom>, rodOnRack: {pos: number[], rot: number[]},
 *   basket: {pos: number[], rot: number[]}, fishHook: {pos: number[], rot: number[]}, bobber: number[], ground: number}}
 *   st = facing the water; rackSt = facing the rack (inland); water = y of the water's surface; bobber = [x, y, z] where the cast lands, on the surface; the places are world {pos, rot}
 * @example fisherPlaces({lake: {x: 0, z: 0, r: 10}, spots: [{stand: [10.5, 0.5], target: [12.5, 0.5]}]}, 0, () => 41).bobber // [12.5, 40, 0.5]
 */
/**
 * Pure function. Where the caught fish hangs on its line while the rod is on the rack (HOOK): in front of the person at the rack, at hand height, lying across their view.
 * @param {number} ground - y of the soles @param {{x: number, z: number, yaw: number}} rackSt @returns {{pos: number[], rot: number[]}}
 * @example hookOf(41, {x: 10, z: 20, yaw: 0}).pos // [9.9, 41.7, 19.7]
 */
export const hookOf = (ground, rackSt) => { const [x, z] = offsetFrom(rackSt, HOOK.right, HOOK.ahead); return {pos: [x, ground + HOOK.height, z], rot: [0, rackSt.yaw, 0]}; };

export function fisherPlaces(site, slot, groundAt) {
  const spot = site.spots[slot % site.spots.length], [sx, sz] = spot.stand, ground = groundAt(sx, sz), inland = inlandOf(site.lake, spot.stand);
  const st = stationAt(spot.stand, spot.target), rackSt = stationAt(spot.stand, [sx + inland[0], sz + inland[1]]), rack = rackFrom(spot.stand, rackSt.yaw, ground);
  const water = fishLevelOf(site.lake), {basketAt} = layoutOn(st, groundAt, ground), yawTo = p => stationAt(spot.stand, p).yaw;
  return {
    stand: spot.stand, target: spot.target, water, st, rackSt, rack, ground,
    rodOnRack: {pos: rack.peg, rot: [Math.PI, rack.yaw, 0]}, // hung pole up, as the farmers' scythes
    basket: lyingAt("basket_0", basketAt, ground, yawTo(basketAt)), fishHook: hookOf(ground, rackSt), // the basket is laid across the view of the person turned to it (both hands then reach both ends)
    bobber: [spot.target[0], water, spot.target[1]],
  };
}

/**
 * Pure function. The spots of a site in the order round the lake from the one facing the town: a spot's signed angle (radians, -PI..PI) round the lake from the facing, and the spots sorted by it.
 * @param {{lake: {x: number, z: number}, spots: Array<{stand: number[]}>, facing: number}} site @returns {Array<{index: number, angle: number}>}
 * @example ringOrder({lake: {x: 0, z: 0}, facing: 0, spots: [{stand: [5, 0]}, {stand: [0, 5]}, {stand: [0, -5]}]}).map(s => s.index) // [2, 0, 1]
 */
export function ringOrder(site) {
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  return site.spots.map((s, index) => ({index, angle: wrap(Math.atan2(s.stand[1] - site.lake.z, s.stand[0] - site.lake.x) - site.facing)})).sort((a, b) => a.angle - b.angle);
}

/**
 * Pure function. The waypoints of the walk from a spot to the landing along the shore: a block inland of every spot between them (the spots are dry cells in a row along the shore, so a walk a block inland of
 * them is dry too), then to the landing's standing cell.
 *
 * @param {{lake: object, spots: Array<{stand: number[]}>, facing: number}} site @param {number} from - slot (spot index) the walk starts at @param {number[]} to - [x, z] the walk ends at (the landing's cell)
 * @returns {number[][]} points after the start, the last is `to`
 * @example shoreRoute({lake: {x: 0, z: 0}, facing: 0, spots: [{stand: [10, 0]}, {stand: [9, 4]}, {stand: [8, 7]}]}, 2, [12, 0]).length // 4 (own ring point, the spot between, the first spot's, the landing)
 */
export function shoreRoute(site, from, to, via = []) {
  const order = ringOrder(site), own = order.findIndex(s => s.index === from), home = order.reduce((best, s, i) => Math.abs(s.angle) < Math.abs(order[best].angle) ? i : best, 0); // the spot nearest the facing
  const step = own > home ? -1 : 1, ring = i => { const s = site.spots[order[i].index].stand, u = inlandOf(site.lake, s); return [s[0] + u[0] * RING_OFFSET, s[1] + u[1] * RING_OFFSET]; };
  const route = [];
  for (let i = own; i !== home + step; i += step) route.push(ring(i));
  return [...route, ...via, to];
}

/**
 * Pure function. The walk from the landing back to a spot: the shore route reversed (its points in reverse, then the spot's stand).
 * @param {object} site @param {number} to - slot (spot index) @param {number[]} from - [x, z] the walk starts at @returns {number[][]}
 * @example shoreBack({lake: {x: 0, z: 0}, facing: 0, spots: [{stand: [10, 0]}, {stand: [9, 4]}]}, 1, [12, 0]).length // 3
 */
export function shoreBack(site, to, from, via = []) {
  const there = shoreRoute(site, to, from, via), points = there.slice(0, -1).reverse();
  return [...points, site.spots[to % site.spots.length].stand];
}

/** Seconds a walk of a route takes from a point at the round's pace (the live walks use rounds.js ROUND_WALK_SPEED). @param {number[]} from @param {number[][]} route @returns {number} @example routeSeconds([0, 0], [[3, 4]]) // 5 / 1.7 */
export const routeSeconds = (from, route) => { let at = from, len = 0; for (const p of route) { len += Math.hypot(p[0] - at[0], p[1] - at[1]); at = p; } return len / ROUND_WALK_SPEED; };

/** The causes a cell or a walk is refused for (causeFn, walkCause), in the words of the town log. */
const CAUSES = {taken: "the jetty, bait patch or a fishing spot", water: "water", road: "a road", lane: "a footpath", lot: "a house or workshop lot", uneven: "ground that is not level", steep: "a steep bank, water or a house on the way from the jetty"};
/**
 * Steps (cells, one at a time north, south, east or west) of walking from the jetty's root that the wider search for a landing looks out to. The fisher's delivery (to the landing and back) must fit a working
 * stretch of 65 to 86 seconds (fishcrew.js catchSeconds) at ROUND_WALK_SPEED, with the catch itself taking about 20, so a landing farther away than this could never be served: no fish would ever be caught.
 */
export const LANDING_WALK = 32;
/** Blocks of rise a person steps up between two cells on the walk from the jetty to the landing (the same bank height as sites.js MAX_BANK), and the points tried per cell along a straight walk. */
const WALK_RISE = 1, WALK_SAMPLES_PER_CELL = 2, STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/**
 * Pure function. The cells a person can walk to from a start cell within LANDING_WALK steps, nearest first (breadth first): dry cells outside the town's lots, never a rise of more than WALK_RISE to the next cell.
 * @param {number[]} start - [x, z] cell @param {{heightAt: Function, waterAt: Function}} ground @param {(c: number[]) => boolean} onLot
 * @returns {{cells: number[][], parent: Map<string, string|null>}} cells in order of steps from the start (the start first); parent = cell key to the key it was reached from
 * @example walkableFrom([0, 0], {heightAt: () => 41, waterAt: ([x]) => false}, () => false).cells.length // 2113 (a diamond of LANDING_WALK steps)
 */
export function walkableFrom(start, ground, onLot) {
  const key = c => c.join(","), parent = new Map([[key(start), null]]), cells = [start], steps = new Map([[key(start), 0]]);
  for (let head = 0; head < cells.length; head++) {
    const c = cells[head], n = steps.get(key(c));
    if (n >= LANDING_WALK) continue;
    for (const [dx, dz] of STEPS) {
      const next = [c[0] + dx, c[1] + dz], k = key(next);
      if (parent.has(k) || ground.waterAt(next[0], next[1]) || onLot(next) || Math.abs(ground.heightAt(next[0], next[1]) - ground.heightAt(c[0], c[1])) > WALK_RISE) continue;
      parent.set(k, key(c)); steps.set(k, n + 1); cells.push(next);
    }
  }
  return {cells, parent};
}

/**
 * Pure function. The waypoints of the walk from the start of a walkableFrom to a cell it reached, straightened (each waypoint is the farthest cell centre in a straight, walkable line from the one before). Starts after the start.
 * @param {{cells: number[][], parent: Map<string, string|null>}} reach - walkableFrom result @param {number[]} door - [x, z] a cell in reach @param {{heightAt: Function, waterAt: Function}} ground @param {(c: number[]) => boolean} onLot
 * @returns {number[][]} [[x, z], ...] cell centres, the last is the door's
 * @example walkPath(walkableFrom([0, 0], flat, () => false), [3, 0], flat, () => false) // [[3.5, 0.5]]
 */
export function walkPath(reach, door, ground, onLot) {
  const chain = [];
  for (let k = door.join(","); k !== null; k = reach.parent.get(k)) chain.unshift(k.split(",").map(Number).map(v => v + 0.5));
  const out = [];
  let at = 0;
  while (at < chain.length - 1) {
    let far = at + 1;
    for (let j = chain.length - 1; j > at + 1; j--) if (!walkCause(chain[at], chain[j], ground, onLot)) { far = j; break; }
    out.push(chain[far]); at = far;
  }
  return out;
}

/**
 * Pure function. Why a cell cannot be part of a landing, or null when it can: the first cause among the jetty/bait/spots, water, road, footpath, house lot, and ground not at the heap's level `y`.
 * Built once for a town (the taken cells, footpaths and lots are looked up in sets).
 *
 * @param {object} site @param {object} town @param {{heightAt: Function, waterAt: Function, road: Function}} ground @returns {(c: number[], y: number) => string|null} cause of refusal (a value of CAUSES), null when usable
 * @example causeFn(site, town, ground)([3, 4], 41) // null for flat dry open ground at y 41, else e.g. "water"
 */
function causeFn(site, town, ground) {
  const near = site.spots.flatMap(s => { const [x, z] = s.stand.map(Math.floor); return [-1, 0, 1].flatMap(dx => [-1, 0, 1].map(dz => [x + dx, z + dz])); });
  const taken = new Set([...site.bait.cells, ...site.jetty, ...near].map(c => c.join(",")));
  const lanes = new Set((town.lanes ?? []).flatMap(l => laneCells(l, l.from, l.to).map(([x, z]) => x + "," + z)));
  return (c, y) => taken.has(c.join(",")) ? CAUSES.taken : ground.waterAt(c[0], c[1]) ? CAUSES.water : ground.road(c[0], c[1]) ? CAUSES.road : lanes.has(c.join(",")) ? CAUSES.lane : onLotOf(town)(c) ? CAUSES.lot : ground.heightAt(c[0], c[1]) !== y ? CAUSES.uneven : null;
}

/** Pure function. Whether a cell is on one of the town's lots or their one-cell margins. @param {{lots?: Array<{x0: number, z0: number, x1: number, z1: number}>}} town @returns {(c: number[]) => boolean} @example onLotOf({lots: [{x0: 0, z0: 0, x1: 3, z1: 3}]})([4, 2]) // true (in the margin) */
const onLotOf = town => ([x, z]) => (town.lots ?? []).some(l => x >= l.x0 - 1 && x <= l.x1 + 1 && z >= l.z0 - 1 && z <= l.z1 + 1);

/**
 * Pure function. Why a straight walk between two points is not possible, or null when it is: a cell on the way that is water or in a lot, or a rise of more than WALK_RISE between neighbouring cells.
 * @param {number[]} from - [x, z] @param {number[]} to - [x, z] @param {{heightAt: Function, waterAt: Function}} ground @param {(c: number[]) => boolean} onLot @returns {string|null}
 * @example walkCause([0, 0], [5, 0], {heightAt: () => 41, waterAt: () => false}, () => false) // null
 * @example walkCause([0, 0], [5, 0], {heightAt: (x) => 41 + x * 2, waterAt: () => false}, () => false) // "a steep bank, water or a house on the way from the jetty"
 */
export function walkCause(from, to, ground, onLot) {
  const n = Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) * WALK_SAMPLES_PER_CELL) || 1;
  let last = null;
  for (let i = 0; i <= n; i++) {
    const c = [Math.floor(from[0] + (to[0] - from[0]) * i / n), Math.floor(from[1] + (to[1] - from[1]) * i / n)];
    if (last && last[0] === c[0] && last[1] === c[1]) continue;
    if (ground.waterAt(c[0], c[1]) || onLot(c) || (last && Math.abs(ground.heightAt(c[0], c[1]) - ground.heightAt(last[0], last[1])) > WALK_RISE)) return CAUSES.steep;
    last = c;
  }
  return null;
}

/**
 * Query. The landing of a town's fishing place, or why there is none. First the strip inland of the jetty toward the town (dry, flat, off the roads, off the town's lots and footpaths, off the bait patch and clear
 * of the jetty and of every spot with the rack and basket round it), as it always was. When no such strip exists (on the varied land the shore is a slope) the ground within LANDING_RADIUS of the jetty's root is
 * searched, nearest first, on each of the four sides the frontage can face (toward the town first), for a strip with the same needs that a person can walk to from the jetty (walkCause). Nothing is made flat:
 * only ground that is flat is used. The fish heap lies at the strip's doorstep cell (shopplaces.js heap shape, so shopplaces slotOf places the pieces).
 *
 * @param {{lake: object, spots: Array<{stand: number[]}>, bait: {cells: number[][]}, jetty: number[][]}} site @param {{cx: number, cz: number, id?: number}} town
 * @param {{heightAt: Function, waterAt: Function, road: Function, nearTown: Function}} ground
 * @returns {{landing: {face: string, door: number[], heap: {at: number[], out: number[], along: number[], ground: number, yaw: number}}|null, reason: string|null}} heap.ground = y of the floor; reason (plain words) only when landing is null
 */
export function findLanding(site, town, ground) {
  const toward = sideToward([site.lake.x, site.lake.z], [town.cx, town.cz]), cause = causeFn(site, town, ground), root = site.jetty[0], level = c => ground.heightAt(c[0], c[1]);
  const landingAt = (door, face, y) => ({face, door, heap: {at: [door[0] + 0.5, door[1] + 0.5], out: OUT[face], along: ALONG[face], ground: y + 1, yaw: Math.atan2(OUT[face][0], OUT[face][1])}});
  const refusal = (door, face, y) => { // the first cause among the frontage's cells, or null when the whole frontage is usable
    const out = OUT[face], along = ALONG[face];
    for (let a = -CLEAR_ALONG; a <= CLEAR_ALONG; a++) for (let r = 0; r < CLEAR_ROWS; r++) { const why = cause([door[0] + along[0] * a + out[0] * r, door[1] + along[1] * a + out[1] * r], y); if (why) return why; }
    return null;
  };
  for (let d = LANDING_FROM; d <= LANDING_TO; d++) for (const shift of SHIFTS) { // the strip inland of the jetty first
    const door = [root[0] + OUT[toward][0] * d + ALONG[toward][0] * shift, root[1] + OUT[toward][1] * d + ALONG[toward][1] * shift], y = level(door);
    if (!refusal(door, toward, y)) return {landing: landingAt(door, toward, y), reason: null};
  }
  const faces = [toward, ...Object.keys(OUT).filter(f => f !== toward)], onLot = onLotOf(town), reach = walkableFrom(shoreRoute(site, 0, root).at(-2).map(Math.floor), ground, onLot), tally = {};
  for (const door of reach.cells) for (const face of faces) { // the nearest place to walk to first, the side toward the town first
    const y = level(door), why = refusal(door, face, y);
    if (!why) return {landing: {...landingAt(door, face, y), via: walkPath(reach, door, ground, onLot)}, reason: null};
    tally[why] = (tally[why] ?? 0) + 1;
  }
  const causes = Object.entries(tally).sort((a, b) => b[1] - a[1]).map(([why, n]) => `${n} blocked by ${why}`).join(", ");
  return {landing: null, reason: `none of the ${reach.cells.length} places a person can walk to from the jetty within ${LANDING_WALK} steps has flat, dry, open ground for ${2 * CLEAR_ALONG + 1} by ${CLEAR_ROWS} blocks (${causes})`};
}

/**
 * Query. The landing of a town's fishing place (findLanding). Throws when the shore has none, with the reason (a caller that must go on without a landing uses findLanding).
 * @param {object} site @param {object} town @param {object} ground @returns {{face: string, door: number[], heap: {at: number[], out: number[], along: number[], ground: number, yaw: number}}}
 */
export function landingOf(site, town, ground) {
  const {landing, reason} = findLanding(site, town, ground);
  if (!landing) throw new Error(`fishplaces: no flat, dry, clear place for the fish landing of town ${town.id ?? "?"} inland of the jetty: ${reason}`);
  return landing;
}

/** Fish side by side in a row of the heap (the heap is wide so that a big stock lies in few rows and the walk to the newest fish stays short), the courses piled, blocks between two fish of a row and between two rows, and from a fish to where a person stands to lay it. Not approved by owner. */
export const FISH_COLUMNS = 16, FISH_COURSES = 2, FISH_STEP = 0.4, FISH_ROW_STEP = 0.3, FISH_STAND = 0.4;

/**
 * Pure function. Where the n-th fish of the heap lies and where to stand to lay it: rows of FISH_COLUMNS fish, two courses high, the next row one step further out into the lane (the newest is always in the outermost row).
 * @param {{at: number[], out: number[], along: number[], ground: number, yaw: number}} heap @param {number} n - 0-based
 * @returns {{place: {pos: number[], rot: number[]}, stand: number[], yaw: number}}
 * @example fishSlot({at: [10.5, 20.5], out: [0, 1], along: [1, 0], ground: 41, yaw: 0}, 0).stand // [6.9, 20.9]
 */
export function fishSlot(heap, n) {
  if (n < 0) throw new Error(`fishplaces: heap slot ${n} is negative`);
  const perRow = FISH_COLUMNS * FISH_COURSES, row = Math.floor(n / perRow), course = Math.floor((n % perRow) / FISH_COLUMNS), col = n % FISH_COLUMNS;
  const a = (col - (FISH_COLUMNS - 1) / 2) * FISH_STEP, o = row * FISH_ROW_STEP;
  const at = [heap.at[0] + heap.along[0] * a + heap.out[0] * o, heap.at[1] + heap.along[1] * a + heap.out[1] * o];
  return {place: lyingAt(FISH_PIECE.model, at, heap.ground + course * FISH_PIECE.height, heap.yaw), stand: [at[0] + heap.out[0] * FISH_STAND, at[1] + heap.out[1] * FISH_STAND], yaw: heap.yaw};
}
