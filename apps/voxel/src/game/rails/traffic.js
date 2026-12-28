/**
 * Cart traffic: carts that share a track meet each other. A cart that catches a slower one hands it speed, carts that meet head on bounce,
 * and two carts can be coupled so they run as one train. Carts on coaster tracks are left alone (a coaster train keeps its own spacing).
 * Cost: carts are bucketed by where they are (a hash grid of one cart length), and only carts in neighbouring buckets are tested, so n
 * carts cost O(n), never all pairs. Equal masses; the contact is along the track, so it works across the 1 block pieces of cell rails.
 * No THREE and no world.
 */
import {PHYS} from "./cart.js";

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const NEIGHBOUR_CELLS = [-1, 0, 1];

/**
 * Pure function. Pairs of indexes of points closer than `reach` (a hash grid of cell size `reach`: only the 27 cells around a point are searched).
 *
 * @param {number[][]} points - [x, y, z] each
 * @param {number} reach
 * @returns {number[][]} [i, j] with i < j, each pair once
 * @example closePairs([[0, 0, 0], [1, 0, 0], [9, 0, 0]], 1.4) // [[0, 1]]
 */
export function closePairs(points, reach) {
  const grid = new Map(), pairs = [], key = (x, y, z) => `${x},${y},${z}`;
  points.forEach((p, i) => {
    const c = p.map(v => Math.floor(v / reach)), k = key(...c);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(i);
  });
  points.forEach((p, i) => {
    const c = p.map(v => Math.floor(v / reach));
    for (const dx of NEIGHBOUR_CELLS) for (const dy of NEIGHBOUR_CELLS) for (const dz of NEIGHBOUR_CELLS)
      for (const j of grid.get(key(c[0] + dx, c[1] + dy, c[2] + dz)) ?? []) if (j > i && Math.hypot(p[0] - points[j][0], p[1] - points[j][1], p[2] - points[j][2]) < reach) pairs.push([i, j]);
  });
  return pairs;
}

/**
 * Pure function. The head-on speeds of two equal masses along one axis after they meet: the closing speed shrinks by the restitution
 * (1 bounces back as fast, 0 sticks together at the mean speed). Momentum is kept.
 *
 * @param {number} a - speed of the rear body along the axis (positive toward the front body)
 * @param {number} b - speed of the front body along the axis
 * @param {number} e - restitution, 0..1
 * @returns {number[]} [a, b] after
 * @example collide(6, 2, 0.5) // [3, 5]   (the rear cart slows, the front one picks up)
 * @example collide(4, -4, 1)  // [-4, 4]       (a head-on pair bounces)
 */
export const collide = (a, b, e) => [a - (1 + e) / 2 * (a - b), b + (1 + e) / 2 * (a - b)];

/**
 * Command. Couples two carts: while coupled they share their speed along the track and never overlap. Uncoupled when they come apart further than a coupler reaches.
 *
 * @example couple(a, b); a.coupled === b // true
 */
export function couple(a, b) { a.coupled = b; b.coupled = a; }

/** Command. Releases a cart from whatever it is coupled to. */
export function uncouple(a) { if (a.coupled) a.coupled.coupled = null; a.coupled = null; }

/**
 * Command. Lets the carts meet: finds the pairs in contact and changes their speeds (and, to undo an overlap, their `s`). Carts that are
 * derailed, on a coaster track, or in a different place of the network (not within a cart length) do not interact.
 *
 * @param {import("./cart.js").Cart[]} carts - every cart of the world that rolls, with `frame` refreshed
 * @returns {{type: "clunk", a: object, b: object, speed: number}[]} one event per impact (`speed` is the closing speed, blocks per second)
 */
export function stepTraffic(carts) {
  const live = carts.filter(c => !c.derailed && !c.track.flags.coaster), set = new Set(live), events = [];
  for (const c of live) if (c.coupled && (!set.has(c.coupled) || apart(c, c.coupled) > PHYS.couplerReach)) uncouple(c);
  for (const [i, j] of closePairs(live.map(c => c.frame.p), PHYS.couplerReach)) {
    const impact = meet(live[i], live[j]);
    if (impact > 0) events.push({type: "clunk", a: live[i], b: live[j], speed: impact});
  }
  return events;
}

/** Pure function. Distance between two carts. */
const apart = (a, b) => Math.hypot(...a.frame.p.map((v, k) => v - b.frame.p[k]));

/**
 * Command. Two carts that may be touching. In contact means: within a cart length along the way the first one runs, with the track
 * centre lines within half a cart width, both running roughly along that line (a coupled pair: within the coupler's reach). Returns the closing speed of an impact (0 for none).
 */
function meet(A, B) {
  const tA = A.frame.t, d = B.frame.p.map((v, k) => v - A.frame.p[k]), x = dot(d, tA), s = x < 0 ? -1 : 1, ax = tA.map(c => c * s);
  const lateral = Math.hypot(...d.map((v, k) => v - x * tA[k])), alignB = dot(B.frame.t, ax);
  const together = A.coupled === B;
  if (Math.abs(x) >= (together ? PHYS.couplerReach : PHYS.cartLength) || lateral >= PHYS.cartWidth / 2 || Math.abs(alignB) < PHYS.crossAlign) return 0;
  const vA = A.v * s, vB = B.v * alignB, closing = vA - vB;
  if (closing <= 0 && !together) { separate(A, B, s, alignB, x); return 0; } // already moving apart: only undo the overlap
  const [a2, b2] = collide(vA, vB, together ? 0 : PHYS.cartBounce);
  A.v = a2 * s; B.v += (b2 - vB) * Math.sign(alignB);
  separate(A, B, s, alignB, x);
  return Math.max(0, closing);
}

/** Command. Moves two overlapping carts apart along their tracks, half each (kept on their pieces; the next step carries on from there). */
function separate(A, B, s, alignB, x) {
  const over = PHYS.cartLength - Math.abs(x);
  if (over <= 0) return;
  const nudge = (c, dir) => { c.s = Math.max(0, Math.min(c.track.length, c.s + dir * over / 2)); c.refresh(); };
  nudge(A, -s); nudge(B, Math.sign(alignB));
}
