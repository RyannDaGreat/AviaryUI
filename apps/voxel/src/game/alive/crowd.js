/**
 * Walkers walk around each other (owner: "Gnomes pass through each other when they walk, they don't walk around each other").
 * mobs.js `think` calls `steerAround` once per walking land creature, after its AI picked a heading and before the heading becomes velocity,
 * so no AI has to know about it. Three rules, all local (the near grid of alive/near.js gives the neighbours: cost O(neighbours), never all pairs):
 *
 *   1. Separation: a neighbour closer than its comfort distance pushes the walker away, softly (more the closer it is).
 *   2. Sidestep: a neighbour ahead in the lane that the walker is closing on makes it veer to the side away from that neighbour. A head-on pair
 *      both keep to their own right (a convention, so the two never pick the same side of the lane); a neighbour standing still (talking, working,
 *      resting) has no side to prefer, so a seed from the walker's id picks one and a village does not all go left.
 *   3. Only the wish changes, never the body: nobody is moved, so nobody is pushed into a wall or off a ledge. A sidestep or push whose first
 *      half block would hit a wall or leave the floor is dropped and the walker slows instead (it waits for the other to pass).
 *
 * Positions and velocities are read live from the bodies; the grid is only the candidate list (it is rebuilt every GRID_PERIOD in mobs.js).
 */
import {boxesIn, overlaps, hasSupport} from "../physics.js";

/** Clear air (blocks) a walker wants between its body and a neighbour's when they pass: about a shoulder's width, so a pair fits a 3 wide path. */
export const COMFORT = 0.4;
/** Seconds of walking a walker looks ahead for a neighbour in its way: a person sees about a second of road at a walking pace. */
export const LOOK_SECONDS = 1.1;
/** How hard a sidestep turns the wish (share of the walker's pace, per unit of urgency): 1 means a neighbour dead ahead and close turns it fully sideways. */
const SIDE_GAIN = 1.2;
/** How hard a neighbour that is too close pushes the walker away (share of the walker's pace at touching distance). */
const PUSH_GAIN = 0.8;
/** Share of its pace a walker gives up when a neighbour blocks the lane at once (urgency 1): it slows to slip past instead of sprinting round. */
const SLOW_GAIN = 0.5;
/** A neighbour whose lateral offset is under this (blocks) is "dead ahead": too close to call a side, so the tie rules (keep right, or the seed) decide. */
const DEAD_AHEAD = 0.05;
/** A neighbour moving faster than this (blocks per second) is a walker with a side of its own; slower, it stands and is an obstacle. */
const MOVING = 0.3;
/** Blocks ahead of the walker that must be free and floored before it takes a sidestep or push (a body's half width plus a little: the next step). */
const PROBE = 0.5;
/** Two bodies closer than this (blocks, horizontal) have no direction between them: the push goes along a direction taken from the walker's id. */
const SAME_SPOT = 1e-3;
/** Golden-ratio multiplier of the integer hash that turns ids into seeds (Knuth's multiplicative hash: neighbouring ids give unrelated bits). */
const HASH = 0x9e3779b1;

const probeBody = {x: 0, y: 0, z: 0, w: 0, h: 0, holes: null}, probeBoxes = [];
/** The wish is written here (reused, nothing allocated per call). */
export const wish = {x: 0, z: 0};
/** Neighbour candidates of the call in progress (reused). */
const near = [];

/**
 * Pure function. A stable 0 or 1 for an id: which side a walker prefers when a still neighbour is dead ahead.
 *
 * @param {number} id
 * @returns {0|1}
 * @example seedSide(1) !== seedSide(2) // true (ids 1 and 2 differ)
 * @example seedSide(7) === seedSide(7) // true
 */
export const seedSide = id => (Math.imul(id, HASH) >>> 31);

/**
 * Pure function. Whether a creature is a land walker that takes part in avoiding (it does not fly or swim and does not fight): the kinds a
 * crowd is made of. Neighbours are tested with `isObstacle` instead (a zombie is still something to walk round).
 *
 * @param {{def: {fly?: boolean, water?: boolean, hostile?: boolean}, kind: string}} m
 * @returns {boolean}
 * @example avoids({kind: "gnome", def: {}}) // true
 * @example avoids({kind: "glowmoth", def: {fly: true}}) // false
 * @example avoids({kind: "puddlehop", def: {}}) // false (it hops in bursts; its own AI places each hop)
 */
export const avoids = m => !m.def.fly && !m.def.water && !m.def.hostile && m.kind !== "puddlehop";

/**
 * Pure function. Whether a creature is something a walker goes round: any body on the ground (not a flyer above the heads, not a swimmer).
 *
 * @param {{def: {fly?: boolean, water?: boolean}}} m
 * @returns {boolean}
 * @example isObstacle({def: {}}) // true
 * @example isObstacle({def: {water: true}}) // false
 */
export const isObstacle = m => !m.def.fly && !m.def.water;

/**
 * Query. Whether a walker standing at (x, z) (feet height of `b`) would be clear of walls and still have floor under it: the body moved there overlaps no
 * collision box and rests within hasSupport's reach of a floor.
 *
 * @param {object} world @param {object} b - body {y, w, h, holes} @param {number} x @param {number} z
 * @returns {boolean}
 */
function standsAt(world, b, x, z) {
  const half = b.w / 2, p = probeBody;
  p.x = x; p.y = b.y; p.z = z; p.w = b.w; p.h = b.h; p.holes = b.holes;
  const boxes = boxesIn(world, [x - half, b.y, z - half], [x + half, b.y + b.h, z + half], probeBoxes, b.holes);
  for (const box of boxes) if (overlaps(p, box)) return false;
  return hasSupport(world, p);
}

/**
 * Command (writes `wish`, reads the bodies of the neighbours). Turns the heading a walker wants into one that goes around its neighbours.
 *
 * Inputs: the wish (wantX, wantZ) is a velocity in blocks per second in the ground plane, (x, z) world axes; the result `wish` is the same kind of vector,
 * never longer than the input (a walker never goes faster than its own pace).
 *
 * @param {{grid: object, world: object}} env - grid: alive/near.js NearGrid
 * @param {{id: number, body: object}} m
 * @param {number} wantX - blocks per second along x @param {number} wantZ - blocks per second along z
 * @returns {{x: number, z: number}} `wish` (the shared object)
 */
export function steerAround({grid, world}, m, wantX, wantZ) {
  wish.x = wantX; wish.z = wantZ;
  const b = m.body, pace = Math.hypot(wantX, wantZ);
  if (pace < 1e-6) return wish;
  const hx = wantX / pace, hz = wantZ / pace, px = -hz, pz = hx; // heading, and the walker's right (yaw 0 faces -z, so its right is +x)
  const look = pace * LOOK_SECONDS;
  near.length = 0;
  grid.gather(b.x, b.z, look + b.w + COMFORT + 1, near, m); // + 1: the widest neighbour's half width, so none is missed at the edge of the lane
  if (!near.length) return wish;
  let side = 0, urgent = 0, pushX = 0, pushZ = 0;
  for (const n of near) {
    const nb = n.body;
    if (!isObstacle(n) || n.held || nb.y >= b.y + b.h || b.y >= nb.y + nb.h) continue; // flyers, swimmers, and bodies on another floor do not matter
    const dx = nb.x - b.x, dz = nb.z - b.z, d = Math.hypot(dx, dz), reach = (b.w + nb.w) / 2 + COMFORT;
    if (d < reach) { // too close: a soft push away, stronger as they touch
      const k = (1 - d / reach) * PUSH_GAIN;
      if (d < SAME_SPOT) { const a = m.id * 2.399963; pushX -= Math.cos(a) * k; pushZ -= Math.sin(a) * k; } // the golden angle: a different direction for every id
      else { pushX -= dx / d * k; pushZ -= dz / d * k; }
    }
    const along = dx * hx + dz * hz, lat = dx * px + dz * pz;
    if (along < -b.w / 2 || along > look + reach || Math.abs(lat) >= reach) continue; // behind it, too far ahead, or not in its lane
    const closing = ((b.vx - nb.vx) * dx + (b.vz - nb.vz) * dz) / (d || 1); // blocks per second the gap shrinks
    if (closing < MOVING / 2) continue; // it walks away at least as fast: no need to give way
    const u = (1 - Math.max(along, 0) / (look + reach)) * (1 - Math.abs(lat) / reach);
    const moving = Math.hypot(nb.vx, nb.vz) > MOVING;
    const dir = Math.abs(lat) >= DEAD_AHEAD ? -Math.sign(lat) : moving ? 1 : seedSide(m.id) ? 1 : -1; // away from its side; dead ahead: keep right, or the seed for a still one
    side += dir * u; if (u > urgent) urgent = u;
  }
  if (!urgent && !pushX && !pushZ) return wish;
  let x = wantX * (1 - SLOW_GAIN * urgent) + (px * side * SIDE_GAIN + pushX) * pace, z = wantZ * (1 - SLOW_GAIN * urgent) + (pz * side * SIDE_GAIN + pushZ) * pace;
  const len = Math.hypot(x, z);
  const ux = x / (len || 1), uz = z / (len || 1);
  if (len > pace) { x = ux * pace; z = uz * pace; } // its own pace is the most it ever walks
  if (len > 0 && !standsAt(world, b, b.x + ux * PROBE, b.z + uz * PROBE)) { x = wantX * (1 - SLOW_GAIN * urgent); z = wantZ * (1 - SLOW_GAIN * urgent); } // the way round is a wall or a drop: wait for the other to pass
  wish.x = x; wish.z = z;
  return wish;
}
