/**
 * Where the stops of a story thread go. A thread walks across a story cell: the first stop is found by scanning the cell, each next stop
 * lies 60 to 130 blocks away in a direction the seed picks, snapped to the nearest ground that fits what the stop needs (flat meadow,
 * a hilltop, a shore, a wood). Pure functions of the terrain survey and the random function, so every column of the cell and the main
 * thread reach the same layout.
 */
import {biomeIn, flatPad, hillTop, GRASS_BIOMES, LATTICE} from "../vignettes/probe.js";
import {shoreSite} from "../vignettes/scenes_shore.js";
import {WEST} from "../vignettes/scenes_edge.js";
import {SEA} from "../constants.js";
import {BIOME} from "../biomes.js";

/** Distance between two stops in blocks (range), and the direction tries before a thread gives up. */
const STEP_MIN = 60, STEP_MAX = 130, DIRECTION_TRIES = 8;
/** Biomes a "woods" stop stands in. */
const WOOD_BIOMES = [BIOME.WOODS, BIOME.TAIGA, BIOME.NEEDLE, BIOME.WEALD, BIOME.GLADE];
/** How far from its target a stop may be moved to fit (blocks) for each kind of stop. A shore or a hilltop is rarer than a meadow, so it may be moved further. */
const SEARCH_RADIUS = {land: 20, woods: 24, hill: 32, shore: 40};
/** Ground height range of a lattice point that can be a shore (the sea level and a few blocks above). */
const SHORE_BAND = 6;

/**
 * Query. (Reads the survey, which reads terrain.) The first shore site at (x, z) whose pad faces water, or null when the ground is not a shore.
 *
 * @param {object} sv - Survey of the cell (probe.js)
 * @param {number} x @param {number} z - world cell
 * @returns {{x: number, z: number, L: number, rot: number}|null}
 * Needs a survey, so no runnable example: on a beach it gives {x: 40, z: 12, L: 63, rot: 2}, on a hilltop null.
 */
const shoreOf = (sv, x, z) => {
  const y = sv.y(x, z);
  if (y < SEA || y > SEA + SHORE_BAND) return null;
  for (let f = 0; f < 4; f++) { const site = shoreSite(sv, x, z, f, 2, 1); if (site) return site; }
  return null;
};

/** The tests of the kinds of stop: (survey, x, z) -> {x, z, L, rot} or null. A hill faces the sunset. */
export const STOP_TESTS = {
  land: (sv, x, z) => {
    if (!biomeIn(sv, x, z, GRASS_BIOMES)) return null;
    const pad = flatPad(sv, x, z, 2, 2);
    return pad && {x, z, L: pad.L, rot: 0};
  },
  woods: (sv, x, z) => {
    if (!biomeIn(sv, x, z, WOOD_BIOMES)) return null;
    const pad = flatPad(sv, x, z, 2, 2);
    return pad && {x, z, L: pad.L, rot: 0};
  },
  hill: (sv, x, z) => {
    const h = sv.y(x, z);
    if (h < sv.y(x + 2 * LATTICE, z) + 1 || h < sv.y(x - 2 * LATTICE, z) + 1 || h < sv.y(x, z + 2 * LATTICE) + 1 || h < sv.y(x, z - 2 * LATTICE) + 1) return null; // cheap: higher than four lattice neighbours
    const top = hillTop(sv, x, z, 2 * LATTICE, 1);
    return top && {x, z, L: top.L, rot: WEST};
  },
  shore: (sv, x, z) => shoreOf(sv, x, z),
};

/** Pure function. Offsets (multiples of the lattice) within a radius, nearest first. @example nearestOffsets(8)[0] // [0, 0] */
export const nearestOffsets = radius => {
  const out = [];
  for (let dz = -radius; dz <= radius; dz += LATTICE) for (let dx = -radius; dx <= radius; dx += LATTICE) if (Math.hypot(dx, dz) <= radius) out.push([dx, dz]);
  return out.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
};

/** Offsets by kind, computed once. */
const OFFSETS = Object.fromEntries(Object.entries(SEARCH_RADIUS).map(([k, r]) => [k, nearestOffsets(r)]));

/** Pure function. Whether a point lies inside bounds [x0, z0, x1, z1]. @example inside([0, 0, 10, 10], 5, 5) // true */
export const inside = ([x0, z0, x1, z1], x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1;

/** Pure function. A point snapped to the lattice of a survey. */
const snap = (sv, x, z) => [sv.bounds[0] + LATTICE * Math.round((x - sv.bounds[0]) / LATTICE), sv.bounds[1] + LATTICE * Math.round((z - sv.bounds[1]) / LATTICE)];

/**
 * Query. The nearest ground of a kind to a target: the first lattice point, nearest first, where the kind's test passes, inside the bounds
 * and accepted by `ok`.
 *
 * @param {object} sv - survey @param {string} kind - key of STOP_TESTS @param {number} tx @param {number} tz - target
 * @param {(site: object) => boolean} ok - extra check (not blocked by another structure)
 * @returns {{x: number, z: number, L: number, rot: number}|null}
 */
export function siteNear(sv, kind, tx, tz, ok) {
  const [cx, cz] = snap(sv, tx, tz), test = STOP_TESTS[kind];
  for (const [dx, dz] of OFFSETS[kind]) {
    const x = cx + dx, z = cz + dz;
    if (!inside(sv.bounds, x, z)) continue;
    const site = test(sv, x, z);
    if (site && ok(site)) return site;
  }
  return null;
}

/**
 * Query. The stops of a thread: the kinds in order (the notes, then the end), the first found by scanning the cell, the others one walk
 * from the one before. Returns null when the thread does not fit this cell.
 *
 * @param {object} sv - survey of the cell @param {string[]} kinds - e.g. ["land", "land", "hill", "hill"]
 * @param {() => number} rnd @param {(site: object, kind: string) => boolean} ok
 * @param {{x: number, z: number}} [start] - where the first stop must be (a forced request), else the cell is scanned
 * @returns {Array<{x: number, z: number, L: number, rot: number}>|null}
 */
export function layoutStops(sv, kinds, rnd, ok, start = null) {
  const first = start ? siteNear(sv, kinds[0], start.x, start.z, s => ok(s, kinds[0])) : sv.find(rnd, (x, z) => { const s = STOP_TESTS[kinds[0]](sv, x, z); return s && ok(s, kinds[0]) ? s : null; });
  if (!first) return null;
  const stops = [first];
  for (let i = 1; i < kinds.length; i++) {
    const prev = stops[i - 1], base = rnd() * 2 * Math.PI, dist = STEP_MIN + rnd() * (STEP_MAX - STEP_MIN);
    let found = null;
    for (let t = 0; t < DIRECTION_TRIES && !found; t++) {
      const a = base + t * (2 * Math.PI / DIRECTION_TRIES), tx = prev.x + Math.cos(a) * dist, tz = prev.z + Math.sin(a) * dist;
      if (!inside(sv.bounds, tx, tz)) continue;
      found = siteNear(sv, kinds[i], tx, tz, s => ok(s, kinds[i]) && stops.every(o => Math.hypot(o.x - s.x, o.z - s.z) > STEP_MIN / 2));
    }
    if (!found) return null;
    stops.push(found);
  }
  return stops;
}
