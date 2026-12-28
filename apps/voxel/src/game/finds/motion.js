/**
 * Motion as a pure function of world time. Nothing here keeps per-walker state: give it the clock (seconds) and a route
 * and it returns where the walker is, so every client and every reload agrees and a walker far from the player costs nothing.
 */

/**
 * Pure function. Cumulative lengths of a polyline.
 *
 * @param {number[][]} pts - [[x, z], ...]
 * @returns {number[]} one entry per point; the first is 0, the last is the total length
 *
 * @example cumulative([[0, 0], [3, 4], [3, 14]]) // [0, 5, 15]
 */
export function cumulative(pts) {
  const out = [0];
  for (let i = 1; i < pts.length; i++) out.push(out[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return out;
}

/**
 * Pure function. Position and heading at a distance along a polyline (clamped to its ends).
 *
 * @param {number[][]} pts - [[x, z], ...]
 * @param {number[]} cum - cumulative(pts)
 * @param {number} s - distance from the first point
 * @returns {{x: number, z: number, dx: number, dz: number}} position and unit direction of the segment
 *
 * @example alongPolyline([[0, 0], [10, 0], [10, 10]], [0, 10, 20], 15) // {x: 10, z: 5, dx: 0, dz: 1}
 */
export function alongPolyline(pts, cum, s) {
  const total = cum[cum.length - 1], d = Math.max(0, Math.min(total, s));
  let i = 1;
  while (i < cum.length - 1 && cum[i] < d) i++;
  const [ax, az] = pts[i - 1], [bx, bz] = pts[i], len = cum[i] - cum[i - 1] || 1, t = (d - cum[i - 1]) / len;
  return {x: ax + (bx - ax) * t, z: az + (bz - az) * t, dx: (bx - ax) / len, dz: (bz - az) / len};
}

/**
 * Pure function. A round trip along a route of length `len`: walk out at `speed`, rest `dwell` seconds, walk back, rest.
 *
 * @param {number} len - route length in blocks
 * @param {number} t - seconds (any real number; a phase may be added by the caller)
 * @param {number} speed - blocks per second
 * @param {number} dwell - seconds of rest at each end
 * @returns {{s: number, dir: 1|-1, resting: boolean}} distance from the start, travel direction, whether resting at an end
 *
 * @example roundTrip(100, 10, 2, 5) // {s: 20, dir: 1, resting: false}
 * @example roundTrip(100, 52, 2, 5) // {s: 100, dir: 1, resting: true} (arrived at 50 s, rests until 55 s)
 * @example roundTrip(100, 70, 2, 5) // {s: 70, dir: -1, resting: false}
 */
export function roundTrip(len, t, speed, dwell) {
  const walk = len / speed, cycle = 2 * (walk + dwell), u = ((t % cycle) + cycle) % cycle;
  if (u < walk) return {s: u * speed, dir: 1, resting: false};
  if (u < walk + dwell) return {s: len, dir: 1, resting: true};
  if (u < 2 * walk + dwell) return {s: len - (u - walk - dwell) * speed, dir: -1, resting: false};
  return {s: 0, dir: -1, resting: true};
}

/**
 * Pure function. Where a schedule of walks and jobs puts a worker at time t. A schedule is a list of steps
 * {at: [x, z], dur, work?}: the worker walks from the previous step's spot to `at` taking `dur` seconds, and a step with `work`
 * means the walk takes `walk` seconds and the rest of `dur` is spent working in place.
 *
 * @param {Array<{at: number[], dur: number, walk?: number, work?: string}>} steps - the cycle; the last step leads back to the first
 * @param {number} t - seconds
 * @returns {{x: number, z: number, step: number, working: string|null, progress: number, moving: boolean, yaw: number}}
 *   progress is 0..1 inside the step; yaw is the heading in radians (0 faces -z)
 *
 * @example scheduleAt([{at: [0, 0], dur: 4, walk: 4}, {at: [10, 0], dur: 10, walk: 5, work: "stoop"}], 2).x // 5
 * @example scheduleAt([{at: [0, 0], dur: 4, walk: 4}, {at: [10, 0], dur: 10, walk: 5, work: "stoop"}], 12).working // "stoop"
 */
export function scheduleAt(steps, t) {
  const cycle = steps.reduce((s, st) => s + st.dur, 0), u = ((t % cycle) + cycle) % cycle;
  let acc = 0;
  for (let i = 0; i < steps.length; i++) {
    const st = steps[i];
    if (u < acc + st.dur || i === steps.length - 1) {
      const prev = steps[(i + steps.length - 1) % steps.length].at, local = u - acc, walk = st.walk ?? st.dur;
      const k = Math.min(1, local / walk), x = prev[0] + (st.at[0] - prev[0]) * k, z = prev[1] + (st.at[1] - prev[1]) * k;
      const moving = local < walk && (prev[0] !== st.at[0] || prev[1] !== st.at[1]);
      const yaw = Math.atan2(-(st.at[0] - prev[0]), -(st.at[1] - prev[1]));
      return {x, z, step: i, working: !moving && st.work ? st.work : null, progress: local / st.dur, moving, yaw};
    }
    acc += st.dur;
  }
  throw new Error("scheduleAt: empty schedule");
}

/**
 * Pure function. A repeating triangle wave 0..1..0 with the given period: used for pistons and pendulums.
 *
 * @example triangle(0, 4) // 0
 * @example triangle(2, 4) // 1
 */
export const triangle = (t, period) => { const u = (((t / period) % 1) + 1) % 1; return u < 0.5 ? u * 2 : 2 - u * 2; };

/**
 * Pure function. Deterministic pseudo random float in [0, 1) from a number (a cheap integer hash).
 *
 * @example hash01(1) === hash01(1) // true
 */
export function hash01(n) {
  let h = Math.imul(Math.floor(n) ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/**
 * Pure function. One cycle of a haul (a cart between a working face and a bin): load at the face, ride loaded to the bin, tip, ride back empty.
 *
 * @param {number} len - route length (blocks) @param {number} t - seconds @param {number} rate - cart speed (blocks per second)
 * @param {number} load - seconds loading at the face @param {number} tip - seconds tipping at the bin
 * @returns {{s: number, dir: 1|-1, stage: "load"|"carry"|"tip"|"return", p: number}} distance from the face, direction, stage and 0..1 through the stage
 *
 * @example haulAt(20, 0, 2, 4, 2).stage // "load"
 * @example haulAt(20, 9, 2, 4, 2) // {s: 10, dir: 1, stage: "carry", p: 0.5}
 * @example haulAt(20, 15, 2, 4, 2).stage // "tip"
 * @example haulAt(20, 20, 2, 4, 2) // {s: 10, dir: -1, stage: "return", p: 0.5}
 */
export function haulAt(len, t, rate, load, tip) {
  const run = len / rate, cycle = load + 2 * run + tip, u = ((t % cycle) + cycle) % cycle;
  if (u < load) return {s: 0, dir: 1, stage: "load", p: u / load};
  if (u < load + run) return {s: (u - load) * rate, dir: 1, stage: "carry", p: (u - load) / run};
  if (u < load + run + tip) return {s: len, dir: 1, stage: "tip", p: (u - load - run) / tip};
  const back = u - load - run - tip;
  return {s: len - back * rate, dir: -1, stage: "return", p: back / run};
}

/**
 * Pure function. Position and heading at a distance along a path with heights, the walk-length measured on the ground plan.
 *
 * @param {number[][]} pts - [[x, y, z], ...] @param {number[]} cum - cumulative of the [x, z] pairs @param {number} s - distance from the first point
 * @returns {{x: number, y: number, z: number, dx: number, dz: number, dy: number}} position; unit heading on the ground plan; rise per block of run
 *
 * @example alongPath3([[0, 5, 0], [10, 5, 0], [10, 7, 10]], [0, 10, 20], 15) // {x: 10, y: 6, z: 5, dx: 0, dz: 1, dy: 0.2}
 */
export function alongPath3(pts, cum, s) {
  const p = alongPolyline(pts.map(([x, , z]) => [x, z]), cum, s), total = cum[cum.length - 1], d = Math.max(0, Math.min(total, s));
  let i = 1;
  while (i < cum.length - 1 && cum[i] < d) i++;
  const len = cum[i] - cum[i - 1] || 1, k = (d - cum[i - 1]) / len, dy = (pts[i][1] - pts[i - 1][1]) / len;
  return {x: p.x, y: pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k, z: p.z, dx: p.dx, dz: p.dz, dy};
}

/**
 * Pure function. Where the lamps of a road stand: one every `spacing` blocks from half a spacing in, `side` blocks off the centre line (negative: to the
 * left of the direction of travel), with the heading the arm of the lamp points over the road.
 *
 * @param {number[][]} pts - [[x, z], ...] the road
 * @param {number} spacing - blocks between lamps
 * @param {number} side - blocks off the centre line
 * @returns {{s: number, x: number, z: number, yaw: number}[]} s: distance along the road
 *
 * @example roadLampSpots([[0, 0], [0, 40]], 16, -1.8).map(l => [l.s, l.x, l.z]) // [[8, 1.8, 8], [24, 1.8, 24]]
 */
export function roadLampSpots(pts, spacing, side) {
  const cum = cumulative(pts), len = cum[cum.length - 1], out = [];
  for (let s = spacing / 2; s < len; s += spacing) {
    const p = alongPolyline(pts, cum, s);
    out.push({s, x: p.x - p.dz * side, z: p.z + p.dx * side, yaw: Math.atan2(-p.dx, -p.dz) + Math.PI});
  }
  return out;
}
