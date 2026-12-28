/**
 * A limp chain (a verlet rope): the pieces of a chain that snapped. One end is pinned (to the island or to the anchor), the rest hangs, swings and falls. A chain
 * cannot stretch but it can crumple, so a link only stops its neighbour from getting farther than one spacing, never closer: a snapped chain does not stand up
 * like a rod, it whips, then falls into a heap on the ground or hangs from its pin.
 */

/** Gravity (blocks per second squared), the share of speed kept per step, constraint sweeps per step, and the fixed step (seconds): a verlet rope needs the same step every time. */
export const ROPE_GRAVITY = 24, ROPE_DAMPING = 0.996, ROPE_PASSES = 10, ROPE_STEP = 1 / 60;
/** On the ground a link loses this share of its sideways speed per step (the heap settles instead of sliding), and rests this far (blocks) above the surface. */
const GROUND_FRICTION = 0.25, GROUND_CLEAR = 1.2;
/** Share of the pin's distance a link is thrown toward the pin when a chain snaps (blocks per second per block of distance, the whip), and the sideways share. */
const WHIP_RATE = 0.35, WHIP_SIDEWAYS = 0.25;

/**
 * Pure function. A rope from a list of points: `pos` and `old` hold x, y, z per point (old = pos: it starts at rest).
 *
 * @param {number[][]} points - [x, y, z] each, the pinned one first
 * @param {number} spacing - the length of one link (blocks)
 * @returns {{pos: Float64Array, old: Float64Array, spacing: number}}
 *
 * @example makeRope([[0, 5, 0], [1, 5, 0]], 1).pos.length // 6
 */
export function makeRope(points, spacing) {
  const pos = new Float64Array(points.length * 3);
  points.forEach((p, i) => pos.set(p, i * 3));
  return {pos, old: Float64Array.from(pos), spacing};
}

/**
 * Command. Gives a rope the whip of a snap: each point gets a speed toward the pin, growing with its distance from the pin, with a little sideways kick
 * (by `side`, a function returning a number in -1..1: random in the game, fixed in the tests). Changes `rope.old`, which is how verlet holds the speed.
 *
 * @param {{pos: Float64Array, old: Float64Array}} rope
 * @param {() => number} side
 *
 * @example (() => { const r = makeRope([[0, 0, 0], [0, 4, 0]], 4); whip(r, () => 0); return r.old[4] > r.pos[4]; })() // true: the free end moves down toward the pin (it was at rest, so its "old" place is above)
 */
export function whip(rope, side) {
  const {pos, old} = rope, n = pos.length / 3;
  for (let i = 1; i < n; i++) {
    const dx = pos[0] - pos[i * 3], dy = pos[1] - pos[i * 3 + 1], dz = pos[2] - pos[i * 3 + 2];
    const v = [dx * WHIP_RATE + side() * WHIP_SIDEWAYS * Math.abs(dy), dy * WHIP_RATE, dz * WHIP_RATE + side() * WHIP_SIDEWAYS * Math.abs(dy)];
    for (let k = 0; k < 3; k++) old[i * 3 + k] = pos[i * 3 + k] - v[k] * ROPE_STEP;
  }
}

/**
 * Command. One fixed step of a rope. The pin is held at `pin`; every other point moves by its own speed and gravity, then the links are pulled back to at most one
 * spacing (sweeps from the pin out and back), and no point goes under `floorAt`.
 *
 * @param {{pos: Float64Array, old: Float64Array, spacing: number}} rope
 * @param {number[]} pin - [x, y, z] where point 0 is held
 * @param {(x: number, z: number) => number} floorAt - the lowest y a point may have over (x, z); -Infinity for no floor
 */
export function stepRope(rope, pin, floorAt) {
  const {pos, old, spacing} = rope, n = pos.length / 3, h2 = ROPE_STEP * ROPE_STEP;
  for (let i = 1; i < n; i++) for (let k = 0; k < 3; k++) {
    const j = i * 3 + k, v = (pos[j] - old[j]) * ROPE_DAMPING;
    old[j] = pos[j];
    pos[j] += v - (k === 1 ? ROPE_GRAVITY * h2 : 0);
  }
  pos.set(pin, 0);
  for (let pass = 0; pass < ROPE_PASSES; pass++) {
    const backward = pass % 2 === 1;
    for (let s = 0; s < n - 1; s++) {
      const i = backward ? n - 2 - s : s, a = i * 3, b = a + 3;
      const dx = pos[b] - pos[a], dy = pos[b + 1] - pos[a + 1], dz = pos[b + 2] - pos[a + 2], d = Math.hypot(dx, dy, dz);
      if (d <= spacing) continue; // slack: a chain crumples
      const f = (d - spacing) / d, wa = i === 0 ? 0 : 0.5, wb = 1 - wa;
      pos[a] += dx * f * wa; pos[a + 1] += dy * f * wa; pos[a + 2] += dz * f * wa;
      pos[b] -= dx * f * wb; pos[b + 1] -= dy * f * wb; pos[b + 2] -= dz * f * wb;
    }
    pos.set(pin, 0);
  }
  for (let i = 1; i < n; i++) {
    const floor = floorAt(pos[i * 3], pos[i * 3 + 2]);
    if (pos[i * 3 + 1] >= floor) continue;
    pos[i * 3 + 1] = old[i * 3 + 1] = floor; // landing stops its fall: moving only `pos` would read as a speed up out of the ground (a step in the floor flung the links)
    for (const k of [0, 2]) old[i * 3 + k] += (pos[i * 3 + k] - old[i * 3 + k]) * GROUND_FRICTION;
  }
}

/** Pure function. The surface a point rests on: the top block of the column plus the clearance, or `fallback` where the column is not loaded (topY below 0). @example groundFloor(40, 0) // 41.2 @example groundFloor(-1, 12) // 12 */
export const groundFloor = (top, fallback) => top >= 0 ? top + GROUND_CLEAR : fallback;
