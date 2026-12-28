/**
 * The trail of the giants' chairs: where the chairs of a world stand, which one a chair's note points to, and where the trail ends (the giants' hall).
 * Chairs are read from the structure plans (the same plans the generator draws), so no chair has to be loaded to be found.
 *
 * Rule of the trail: a seat points to the nearest seat within SEAT_REACH that is closer to the hall than itself; with none, it points to the hall; with no
 * hall in range of the world's giants' lands, it points nowhere. Every step gets strictly closer to the hall, so a trail never loops and always ends at it.
 */
import {planAt, cellsAround} from "../structures.js";
import {WILD_GRID} from "../wild/index.js";
import {WONDER_GRID} from "../structures/finds/kinds.js";
import {turnsOf} from "../structures/finds/wonders/shared.js";
import {rotateOffset} from "../structures/kit.js";
import {hallOf} from "../giants/kind.js";
import {faceYaw} from "../giants/people.js";
import {compassWord} from "../wild/trails.js";
import {noteText} from "./lore.js";
import {atLeast, ERA_SEATS} from "../world/era.js";

/** The plan type of both chairs (wild/more_places.js and structures/finds/wonders/monuments.js use the same key). */
export const CHAIR_TYPE = "giants_chair";
/** How far (blocks) a seat looks for the next seat. Reading the plans of every cell in range costs time (about 30 ms a cell on a loaded machine, then cached), so this is a few cells wide, not the whole world; beyond it the note points to the hall. */
export const SEAT_REACH = 500;
/** The kinds: the grid each plan kind lives on, the kind name of the lore, and which local direction a sitter faces (wild chairs face +v, the old seat faces -v: its back is at +v). */
const KINDS = [
  {plan: "wild", grid: WILD_GRID, kind: "rest", facing: 1},
  {plan: "wonder", grid: WONDER_GRID, kind: "old", facing: -1},
];

/**
 * Query. The chair plans (either kind) whose grid cells touch a rectangle.
 *
 * @param {object} terrain - generator
 * @param {number[]} rect - [x0, z0, x1, z1]
 * @returns {Array<{kind: "rest"|"old", x: number, z: number, plan: object, facing: number}>}
 */
function chairsIn(terrain, rect) {
  const out = [];
  for (const {plan: planKind, grid, kind, facing} of KINDS) for (const [ix, iz] of cellsAround(grid, rect)) {
    const plan = planAt(terrain, planKind, ix, iz);
    if (plan?.type === CHAIR_TYPE) out.push({kind, x: plan.centre[0], z: plan.centre[1], plan, facing});
  }
  return out;
}

/**
 * Query. The chair that stands at a block position (inside its plan's rectangle), with the yaw a sitter looks out along, or null.
 *
 * @param {object} terrain @param {number} x @param {number} z - world block
 * @returns {{kind: "rest"|"old", x: number, z: number, yaw: number}|null}
 */
export function chairAt(terrain, x, z) {
  const hit = chairsIn(terrain, [x, z, x, z]).find(c => x >= c.plan.rect[0] && x <= c.plan.rect[2] && z >= c.plan.rect[1] && z <= c.plan.rect[3]);
  if (!hit) return null;
  const [dx, dz] = rotateOffset(0, hit.facing, turnsOf(hit.plan.spec));
  return {kind: hit.kind, x: hit.x, z: hit.z, yaw: faceYaw(dx, dz)};
}

/**
 * Query. The nearest giants' hall to a point: its middle and the distance, or null when no giants' land is in range (the world's search, giants/places.js).
 *
 * @returns {{x: number, z: number, dist: number}|null}
 */
export function hallNear(terrain, x, z) {
  const site = terrain.vast?.nearest("beanstalk", x, z);
  if (!site) return null;
  const [hx, hz] = hallOf(site);
  return {x: hx, z: hz, dist: Math.hypot(hx - x, hz - z)};
}

/**
 * Query. The next stop of the trail from a seat: {type: "seat"|"hall"|"none", x, z, dist (blocks), way (compass word)}.
 *
 * @param {object} terrain @param {{x: number, z: number}} seat
 */
export function nextStop(terrain, seat) {
  const hall = hallNear(terrain, seat.x, seat.z), toHall = (x, z) => hall ? Math.hypot(hall.x - x, hall.z - z) : Infinity, mine = toHall(seat.x, seat.z);
  const stop = (type, x, z) => ({type, x, z, dist: Math.hypot(x - seat.x, z - seat.z), way: compassWord(x - seat.x, z - seat.z)});
  const r = SEAT_REACH, others = chairsIn(terrain, [seat.x - r, seat.z - r, seat.x + r, seat.z + r])
    .filter(c => (c.x !== seat.x || c.z !== seat.z) && Math.hypot(c.x - seat.x, c.z - seat.z) <= r && (!hall || toHall(c.x, c.z) < mine))
    .sort((a, b) => Math.hypot(a.x - seat.x, a.z - seat.z) - Math.hypot(b.x - seat.x, b.z - seat.z));
  if (others.length) return stop("seat", others[0].x, others[0].z);
  return hall ? stop("hall", hall.x, hall.z) : {type: "none", dist: 0, way: ""};
}

/** Memo of the stops of each terrain: finding one scans some cells of plans, and a note is read again and again. */
const memo = new WeakMap();

/** Query (memoized). The next stop of a seat, remembered per terrain. */
export function stopOf(terrain, seat) {
  if (!memo.has(terrain)) memo.set(terrain, new Map());
  const stops = memo.get(terrain), key = `${seat.x},${seat.z}`;
  if (!stops.has(key)) stops.set(key, nextStop(terrain, seat));
  return stops.get(key);
}

/**
 * Query. The note on the seat at a block position: {title, text}, or null when no chair stands there. The text points to the next stop of the trail.
 *
 * @param {object} terrain @param {number} x @param {number} z
 */
export function noteAt(terrain, x, z) {
  const seat = chairAt(terrain, x, z);
  return seat && noteText(seat.kind, stopOf(terrain, seat), Math.abs(seat.x * 31 + seat.z));
}

/** The loot table of the chests of each kind of seat (loot.js, giantseats/loot.js). */
const TABLE_OF_KIND = {rest: "giant_rest", old: "giant_throne"};

/**
 * Query. The loot table of a chest at a block position when it stands in a giant's chair of a world that has the seats' things (ERA_SEATS), else null.
 *
 * @param {object} terrain @param {number} x @param {number} z
 * @returns {"giant_rest"|"giant_throne"|null}
 */
export function seatTableAt(terrain, x, z) {
  if (!atLeast(terrain, ERA_SEATS)) return null;
  const seat = chairAt(terrain, x, z);
  return seat ? TABLE_OF_KIND[seat.kind] : null;
}
