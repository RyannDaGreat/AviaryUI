/**
 * The geometry of the Root Caverns (root_caverns.js), the underside of a world tree, as pure functions of the seed and a position, so every window of the world draws the same roots
 * (decorate.js slab independence). Heights called `rel` are blocks over the middle of the biome's lens.
 *
 *  - Great roots: colossal root pillars on a jittered lattice. Each one flares at the floor and the roof into fins, and a ledge winds up it like a spiral stair, so it can be climbed.
 *  - The Heart: a hollow ball of heartwood with three arched doors, ribs of root over it, and the taproot coming down into its top. Inside is a pool of sap and the guardian.
 *  - Sap pools: round shallow bowls in the floor.
 *  - Root tunnels: a warped grid of tunnels round the rim, with round chambers at some crossings; a few chambers have a pit with a bridge of rotten root over it.
 */
import {hash3, rand01, lerp, smoothstep} from "../../noise.js";
import {angleGap} from "./silk_geom.js";

/** Hash salts of the lattices and the rolls here (the other nooks use 9411 to 9417 and 9611 to 9627). */
const SALT = {pillar: 9711, pool: 9712, door: 9713, knot: 9714, tunnel: 9715};
const TURN = 2 * Math.PI;

/** The pillar lattice: step (blocks), the share of cells with a pillar, the stray (share of the step) and the radius range (blocks). */
export const PILLARS = {salt: SALT.pillar, step: 34, odds: 0.82, jitter: 0.28, radius: [4, 7]};
/** The pool lattice, same fields. */
export const POOLS = {salt: SALT.pool, step: 44, odds: 0.55, jitter: 0.3, radius: [4, 8]};
/** A great root's flare at both ends (blocks of radius, at the fins), how much of it the gaps between the fins keep, the fins per turn, and the waist shaved off the radius. */
export const FLARE = 3.5, FLARE_GAP = 0.25, FINS = 5, WAIST = 0.5;
/** The stair of a great root: blocks of rise per turn, how far the ledge sticks out (blocks), and its thickness (share of a turn). */
export const PITCH = 14, LEDGE = 2.4, LEDGE_BAND = 0.3;
/** The deepest a sap pool is (blocks at its middle). */
export const POOL_DEPTH = 3;

/**
 * Pure function. The lattice point of cell (i, j), or null: a middle (world x, z), a radius, and the cell's hash `h` (for the rolls of whatever stands there).
 *
 * @param {number} seed @param {number} i @param {number} j @param {{salt: number, step: number, odds: number, jitter: number, radius: number[]}} spec
 * @returns {{i: number, j: number, h: number, x: number, z: number, r: number}|null}
 * @example latticePoint(1, 0, 0, {salt: 5, step: 10, odds: 1, jitter: 0, radius: [2, 2]}) // {i: 0, j: 0, h: ..., x: 5, z: 5, r: 2}
 * @example latticePoint(1, 0, 0, {salt: 5, step: 10, odds: 0, jitter: 0, radius: [2, 2]}) // null
 */
export function latticePoint(seed, i, j, {salt, step, odds, jitter, radius}) {
  const h = hash3(seed + salt, i, 0, j), roll = k => rand01(hash3(h, k, 0, 0));
  if (roll(0) >= odds) return null;
  return {i, j, h, x: (i + 0.5 + (roll(1) - 0.5) * 2 * jitter) * step, z: (j + 0.5 + (roll(2) - 0.5) * 2 * jitter) * step, r: lerp(radius[0], radius[1], roll(3))};
}

/**
 * Pure function. The lattice points whose cell lies within `reach` blocks of a rectangle, minus those `skip` says (a point as its argument).
 *
 * @param {number} seed @param {object} spec - a lattice spec @param {{x0: number, z0: number, x1: number, z1: number}} rect @param {number} reach @param {(p: object) => boolean} [skip]
 * @returns {object[]} latticePoint records
 * @example latticeNear(1, {salt: 5, step: 10, odds: 1, jitter: 0, radius: [2, 2]}, {x0: 0, z0: 0, x1: 9, z1: 9}, 0).length // 1
 */
export function latticeNear(seed, spec, {x0, z0, x1, z1}, reach, skip = () => false) {
  const out = [], {step} = spec;
  for (let j = Math.floor((z0 - reach) / step); j <= Math.floor((z1 + reach) / step); j++)
    for (let i = Math.floor((x0 - reach) / step); i <= Math.floor((x1 + reach) / step); i++) {
      const p = latticePoint(seed, i, j, spec);
      if (p && !skip(p)) out.push(p);
    }
  return out;
}

/**
 * Pure function. The point of a list a position is deepest inside (radius minus distance; negative outside every one), with the angle round it (radians, 0 on +x).
 *
 * @param {{x: number, z: number, r: number}[]} points @param {number} x @param {number} z
 * @returns {{p: object|null, depth: number, angle: number}} `p` is null for an empty list (depth -Infinity)
 * @example nearestPoint([{x: 0, z: 0, r: 3}], 1, 0) // {p: {x: 0, z: 0, r: 3}, depth: 2, angle: 0}
 * @example nearestPoint([], 1, 0).depth // -Infinity
 */
export function nearestPoint(points, x, z) {
  let best = {p: null, depth: -Infinity, angle: 0};
  for (const p of points) {
    const depth = p.r - Math.hypot(x - p.x, z - p.z);
    if (depth > best.depth) best = {p, depth, angle: Math.atan2(z - p.z, x - p.x)};
  }
  return best;
}

/**
 * Pure function. The turn of a position round a great root: the stair's phase, as a number whose fractional part says where on the helix the position lies. The stair winds to
 * the left or the right by the root's hash, and starts at an angle of its own.
 *
 * @param {{h: number}} p - the root @param {number} angle - radians round the root
 * @returns {number} turns (any real number; only the fraction counts)
 * @example Math.abs(turnAround({h: 2}, 0) - turnAround({h: 2}, 2 * Math.PI)) // 1 (one full turn of angle is one turn of the stair)
 */
export const turnAround = (p, angle) => rand01(hash3(p.h, 5, 0, 0)) + (p.h & 1 ? 1 : -1) * angle / TURN;

/**
 * Pure function. Whether a cell of a great root's column is solid: inside the radius, widened by the fins at both ends and by the ledge of the stair.
 *
 * @param {number} depth - blocks inside the root's radius (negative outside) @param {number} turn - turnAround @param {number} rel - height of the cell @param {number} floor @param {number} roof
 * @returns {boolean}
 * @example pillarSolid(2, 0, 10, 0, 20) // true (inside the shaft)
 * @example pillarSolid(-4, 0.5, 10, 0, 20) // false (clear of the shaft; the stair is only 2.4 wide)
 * @example pillarSolid(-4, 0, 0, 0, 20) // true (a fin of the foot, 5 wide at the floor)
 * @example pillarSolid(-1.5, 10 / PITCH + 0.1, 10, 0, 20) // true (on the stair: the band at this height starts at turn 10 / PITCH)
 */
export function pillarSolid(depth, turn, rel, floor, roof) {
  const end = (2 * (rel - floor) / (roof - floor) - 1) ** 4, fin = (0.5 + 0.5 * Math.cos(TURN * FINS * turn)) ** 2;
  const stair = (((turn - rel / PITCH) % 1) + 1) % 1 < LEDGE_BAND ? LEDGE : 0;
  return depth + stair + FLARE * end * (FLARE_GAP + (1 - FLARE_GAP) * fin) - WAIST > 0;
}

/**
 * Pure function. The depth of the sap in a pool bowl at a position: 0 outside every pool, else blocks (at most POOL_DEPTH) of a round bowl.
 *
 * @param {{x: number, z: number, r: number}[]} pools @param {number} x @param {number} z
 * @returns {number}
 * @example poolDepth([{x: 0, z: 0, r: 6}], 0, 0) // 3
 * @example poolDepth([{x: 0, z: 0, r: 6}], 5.9, 0) // 1
 * @example poolDepth([{x: 0, z: 0, r: 6}], 7, 0) // 0
 */
export function poolDepth(pools, x, z) {
  let best = 0;
  for (const p of pools) {
    const d = Math.hypot(x - p.x, z - p.z);
    if (d < p.r) best = Math.max(best, Math.round(POOL_DEPTH * Math.sqrt(1 - (d / p.r) ** 2)));
  }
  return best;
}

/* ---------- the Heart ---------- */

/**
 * The Heart (blocks): the hollow's radius, the heartwood wall's thickness, how high over the arena floor the ball's middle is, the ribs of root over it (count round, bulge), the
 * doors (count, width at the floor, height), and the taproot above it (radius where it meets the ball, widening per block of height).
 */
export const HEART = {inner: 15, wall: 4, rise: 3, ribs: 12, bulge: 2.4, doors: 3, doorWidth: 9, doorHeight: 10, tap: 5.5, tapFlare: 0.12};

/**
 * Pure function of the seed. The azimuths (radians) of the Heart's doors: evenly spread round it, the whole set turned by the seed.
 *
 * @param {number} seed @param {number} cx @param {number} cz - the Heart's middle (block)
 * @returns {number[]}
 * @example heartDoors(1, 0, 0).length // 3
 */
export function heartDoors(seed, cx, cz) {
  const turn = rand01(hash3(seed + SALT.door, cx, 0, cz)) * TURN;
  return Array.from({length: HEART.doors}, (_, k) => turn + k * TURN / HEART.doors);
}

/**
 * Pure function. What the Heart puts in a cell: "air" (the hollow, or a doorway), "rock" (heartwood wall, ribs, taproot) or null (not part of it). `dx` and `dz` are the cell's offset from the
 * Heart's middle, `dy` its height over the arena floor.
 *
 * @param {number[]} doors - heartDoors @param {number} dx @param {number} dy @param {number} dz
 * @returns {"air"|"rock"|null}
 * @example heartShape([0], 0, HEART.rise, 0) // "air" (the middle of the hollow)
 * @example heartShape([0], HEART.inner + 2, HEART.rise, 0.01) // "air" (in the doorway at azimuth 0)
 * @example heartShape([0], 0, HEART.rise, HEART.inner + 2) // "rock" (the wall, off the doors)
 * @example heartShape([0], 40, 3, 0) // null
 * @example heartShape([0], 0, HEART.rise + HEART.inner + 8, 0) // "rock" (the taproot)
 */
export function heartShape(doors, dx, dy, dz) {
  const up = dy - HEART.rise, dist = Math.hypot(dx, up, dz), dh = Math.hypot(dx, dz), top = HEART.inner;
  if (dist < HEART.inner) return "air";
  const azimuth = Math.atan2(dz, dx), rib = Math.max(0, Math.cos(HEART.ribs * azimuth)) ** 3 * Math.max(0, 1 - Math.abs(up) / HEART.inner);
  if (dist < HEART.inner + HEART.wall + HEART.bulge * rib) {
    for (const at of doors) if (dh * angleGap(azimuth, at) < HEART.doorWidth / 2 * (1 - 0.75 * smoothstep(0, HEART.doorHeight, dy)) && dy < HEART.doorHeight) return "air";
    return "rock";
  }
  return up > top * 0.7 && dh < HEART.tap + (up - top) * HEART.tapFlare ? "rock" : null;
}

/* ---------- the root tunnels ---------- */

/** The tunnel grid: the step (blocks), the sway of its lines, the tunnel's radius and half height, a chamber's radius, and how high the chamber's roof domes over its floor. */
export const TUNNELS = {step: 24, sway: 6, radius: 2.8, half: 2.8, knotRadius: 6, knotRoof: 5};
/** The share of grid crossings with a chamber, the share of chambers with a pit, the pit's radius and depth (blocks) and the half width of a bridge over it. */
export const KNOT_ODDS = 0.3, PIT_ODDS = 0.4, PIT_RADIUS = 3.8, PIT_DEPTH = 5, BRIDGE_HALF = 0.9;
/** How the tunnels' height wanders: amplitude (blocks) and scale (blocks). */
const WAVE = 3, WAVE_SCALE = 23;
/** Distance reported where there is no tunnel (a technical stand-in for "far"). */
export const NO_TUNNEL = 99;

/**
 * Pure function of the seed and the position. The tunnel grid at a column: the distance to the nearest tunnel line, the height of its middle, and the chamber at the nearest crossing
 * (its distance from the column; NO_TUNNEL when that crossing holds none) with whether it has a pit and whether the column lies on a line (so a bridge crosses the pit there).
 *
 * @param {number} seed @param {number} x @param {number} z
 * @returns {{line: number, mid: number, knot: number, pit: boolean, onLine: boolean}}
 * @example tunnelAt(1, 0, 0).line >= 0 // true
 * @example tunnelAt(1, 0, 0).mid === tunnelAt(1, 0, 0).mid // true (a pure function)
 */
export function tunnelAt(seed, x, z) {
  const {step, sway} = TUNNELS, a = hash3(seed + SALT.tunnel, 0, 0, 0) % 628 / 100, b = hash3(seed + SALT.tunnel, 1, 0, 0) % 628 / 100;
  const u = x + sway * Math.sin(z / 13 + a), v = z + sway * Math.sin(x / 11 + b), i = Math.round(u / step), j = Math.round(v / step);
  const du = Math.abs(u - i * step), dv = Math.abs(v - j * step), line = Math.min(du, dv);
  const h = hash3(seed + SALT.knot, i, 0, j), has = rand01(h) < KNOT_ODDS, knot = has ? Math.hypot(du, dv) : NO_TUNNEL;
  return {line, mid: Math.round(WAVE * Math.sin(x / WAVE_SCALE + a) + WAVE * Math.sin(z / WAVE_SCALE + b) / 2), knot, pit: has && rand01(hash3(h, 1, 0, 0)) < PIT_ODDS, onLine: line < BRIDGE_HALF};
}

/**
 * Pure function. Whether a cell is air in the tunnel grid. A tunnel is a round tube round its line; a chamber is a flat floor under a dome; a pit chamber goes PIT_DEPTH lower inside PIT_RADIUS.
 *
 * @param {{line: number, mid: number, knot: number, pit: boolean}} t - tunnelAt @param {number} rel - height of the cell
 * @returns {boolean}
 * @example tunnelAir({line: 0, mid: 0, knot: 99, pit: false}, 0) // true (the middle of a tube)
 * @example tunnelAir({line: 0, mid: 0, knot: 99, pit: false}, 3) // false (over a tube of half height 2.8)
 * @example tunnelAir({line: 20, mid: 0, knot: 0, pit: false}, 3) // true (inside a chamber)
 * @example tunnelAir({line: 20, mid: 0, knot: 0, pit: true}, -6) // true (the pit)
 * @example tunnelAir({line: 20, mid: 0, knot: 0, pit: false}, -6) // false
 */
export function tunnelAir(t, rel) {
  const dy = rel - t.mid;
  if ((t.line / TUNNELS.radius) ** 2 + (dy / TUNNELS.half) ** 2 <= 1) return true;
  if (t.knot >= TUNNELS.knotRadius) return false;
  const floor = -Math.floor(TUNNELS.half), roof = TUNNELS.knotRoof * Math.sqrt(1 - (t.knot / TUNNELS.knotRadius) ** 2);
  return (dy >= floor && dy <= roof) || (t.pit && t.knot < PIT_RADIUS && dy >= floor - PIT_DEPTH && dy < floor);
}
