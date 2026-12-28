/**
 * Daily routines (living-world plan B1, agents/plans/alive.md): at dusk a herd walks to the nearest water and drinks, then goes back
 * toward home and beds down for the night; at dawn it is free again. Run by alive/runtime.js once a ROUTINE_PERIOD for every herd
 * (mobs.js `groups`). A routine never moves a creature itself: it sets `m.spots.bed`, and the goal owner (alive/drives.js) and the
 * creature's own AI walk it there. A kind joins with `dusk: "drink"` in its drives.
 */
import {dayPhase} from "./dayphase.js";
import {drivesOf} from "./drives.js";

/** Seconds between two routine passes. */
export const ROUTINE_PERIOD = 1;
/** Water search: blocks around the herd's centre, and the step (blocks) between the columns tested (a pond is wider than this). */
const WATER_RADIUS = 40, WATER_STEP = 2;
/** A shore spot is the first land column back from the water whose ground is at most this many blocks above or below the water (no cliff tops). */
const SHORE_DROP = 2;
/** A herd counts as drinking once half of it stands this close (blocks) to its spot; it drinks this long (s), then goes to bed. */
const DRINK_NEAR = 2, DRINK_SECONDS = 12;
/** Bed spots: herd mates lie in a loose spiral around home, this far apart (blocks). */
const BED_SPREAD = 1.2;
const GOLDEN_ANGLE = 2.39996;

/**
 * Pure function. Land spots at the edge of water near (cx, cz), on the side facing the centre (a herd walks to the near shore, never
 * through the water): up to `count` spots, nearest first (fewer when there is less shore within `radius`). Columns are tested every
 * `step` blocks in rings; from each water column found it marches back toward the centre, one block at a time, to the first land column.
 *
 * @param {(x: number, z: number) => {top: number, kind: number}} columnAt - the surface of a column (weather/heightmap.js)
 * @param {number} cx @param {number} cz - centre (blocks)
 * @param {number} radius @param {number} step @param {number} count
 * @param {number} water - the `kind` of a water surface (heightmap.js SURFACE.WATER)
 * @returns {number[][]} [x, z] block centres
 *
 * @example const pond = (x, z) => (x >= 10 ? {top: 0, kind: 1} : {top: 1, kind: 0});
 * shoreSpots(pond, 0, 0, 20, 2, 2, 1) // [[9.5, 0.5], [9.5, -1.5]] (the bank just west of the water, nearest first)
 * @example shoreSpots(() => ({top: 5, kind: 0}), 0, 0, 20, 2, 3, 1) // [] (no water)
 */
export function shoreSpots(columnAt, cx, cz, radius, step, count, water) {
  const out = [], seen = new Set(), x0 = Math.floor(cx), z0 = Math.floor(cz);
  for (let r = 0; r <= radius && out.length < count; r += step) {
    for (let dx = -r; dx <= r; dx += step) for (let dz = -r; dz <= r; dz += step) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue; // the ring only
      const w = columnAt(x0 + dx, z0 + dz);
      if (w.kind !== water) continue;
      const len = Math.hypot(dx, dz);
      for (let t = 1; t <= len; t++) { // back toward the centre until the ground
        const x = Math.round(x0 + dx - dx / len * t), z = Math.round(z0 + dz - dz / len * t), c = columnAt(x, z);
        if (c.kind === water) continue;
        const key = `${x},${z}`;
        if (!seen.has(key) && Math.abs(c.top - w.top) <= SHORE_DROP) { seen.add(key); out.push([x + 0.5, z + 0.5]); }
        break;
      }
    }
  }
  return out.sort((a, b) => Math.hypot(a[0] - cx, a[1] - cz) - Math.hypot(b[0] - cx, b[1] - cz)).slice(0, count);
}

/**
 * Pure function. The bed spot of herd mate number i around home: a loose spiral, so a herd lies together without standing in one block.
 * @param {number[]} home - [x, z]
 * @param {number} i
 * @returns {number[]} [x, z]
 * @example bedSpot([10, 20], 0) // [10, 20]
 * @example bedSpot([0, 0], 4).map(v => +v.toFixed(2)) // [-2.36, -0.42] (2.4 blocks out)
 */
export function bedSpot(home, i) {
  const r = BED_SPREAD * Math.sqrt(i), a = i * GOLDEN_ANGLE;
  return [home[0] + Math.cos(a) * r, home[1] + Math.sin(a) * r];
}

/**
 * Command. One routine pass of one herd (a mobs.js group {mobs, bodies}): keeps `group.routine` {state: null|"drink"|"bed", since} and
 * sets each member's `spots.bed`.
 * @param {{mobs: object[], routine?: object}} group
 * @param {"dawn"|"day"|"dusk"|"night"} phase
 * @param {(x: number, z: number) => {top: number, kind: number}} columnAt
 * @param {number} water - heightmap.js SURFACE.WATER
 * @param {number} now - seconds (mobs.js `time`)
 */
export function runHerd(group, phase, columnAt, water, now) {
  const herd = group.mobs, lead = herd[0];
  if (!lead || lead.puppet || drivesOf(lead).dusk !== "drink") return;
  const r = group.routine ??= {state: null, since: null};
  if (phase === "dawn" || phase === "day") {
    if (r.state) { for (const m of herd) m.spots.bed = null; r.state = null; }
    return;
  }
  if (phase === "night") { if (r.state !== "bed") bedDown(group); return; }
  if (r.state === null) { // dusk begins: to the water
    let cx = 0, cz = 0;
    for (const m of herd) { cx += m.body.x / herd.length; cz += m.body.z / herd.length; }
    const spots = shoreSpots(columnAt, cx, cz, WATER_RADIUS, WATER_STEP, herd.length, water);
    if (!spots.length) { bedDown(group); return; }
    herd.forEach((m, i) => { m.spots.bed = spots[i % spots.length]; });
    r.state = "drink"; r.since = null;
  } else if (r.state === "drink") {
    let near = 0;
    for (const m of herd) if (m.spots.bed && Math.hypot(m.body.x - m.spots.bed[0], m.body.z - m.spots.bed[1]) <= DRINK_NEAR) near++;
    if (near * 2 >= herd.length) r.since ??= now;
    if (r.since !== null && now - r.since >= DRINK_SECONDS) bedDown(group);
  }
}

/** Command. Sends a herd to its bed spots around each member's home. */
function bedDown(group) {
  group.mobs.forEach((m, i) => { m.spots.bed = bedSpot(m.home, i); });
  group.routine.state = "bed";
}

/**
 * Command. One routine pass over every herd of the creature manager at a time of day.
 * @param {{groups: Map<number, object>, time: number}} mobs
 * @param {number} timeOfDay
 * @param {(x: number, z: number) => {top: number, kind: number}} columnAt
 * @param {number} water
 */
export function runRoutines(mobs, timeOfDay, columnAt, water) {
  const phase = dayPhase(timeOfDay);
  for (const group of mobs.groups.values()) runHerd(group, phase, columnAt, water, mobs.time);
}
