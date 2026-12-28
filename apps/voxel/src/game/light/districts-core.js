/**
 * District pre-generator (pure, no browser APIs: it runs in a worker and on the main thread and gives the same answer).
 *
 * The world is cut into 512 x 512 block districts. A district may hold one "constellation": a great lantern on a pillar, a few
 * mirrors on pillars and a lamp (the wick) at the end, all at one altitude above the terrain, joined by one long beam. The beam
 * is traced with the same integer tracer the game uses, so what is pre-generated is exactly what the net later computes.
 *
 * API
 *   districtAt(seed, dcx, dcz, heightAt) -> District | null
 *     seed     integer world seed (terrain.seed)
 *     dcx,dcz  district coordinates (floor(x / DISTRICT_SIZE), floor(z / DISTRICT_SIZE))
 *     heightAt (x, z) -> highest block y of anything solid at that column (terrain, islands, trees); see `skyline` in districts.js
 *   District = {
 *     id: "dcx,dcz", dcx, dcz, bounds: {x0, z0, x1, z1}, y,                the trunk altitude
 *     graph: {nodes: [{id, role: "source"|"bend"|"end", x, y, z}], edges: [[from, to], ...]},
 *     parts: [{kind, x, y, z, facing}],                                    registered in the net on activation
 *     pillars: [{x, z, y0, y1}],                                           stone pillars under each part (y0..y1 inclusive)
 *     blocks: [[x, y, z, blockKey], ...],                                  extra blocks from decorators (ruins), written when the column generates
 *     polylines: [{n, pts: Int32Array, bi: Int32Array, bo: Int32Array}],   the beam, for the far ribbons
 *     endMlm,                                                              milli-lumens that reach the lamp
 *   }
 * Ruins and other decor: push a function onto DECORATORS (from a module both the worker and the main thread import). It gets the
 * district and a deterministic `rng`, and returns {blocks: [[x, y, z, blockKey], ...]} to add to `district.blocks`.
 */
import {DIR_DX, DIR_DZ, FIXED, POWER_MIN} from "./constants.js";
import {CELL_CLEAR, CELL_PART, binsTotal, cellKey, mirrorDir, traceSource} from "./beam.js";
import {PARTS} from "./parts.js";
import {MAX_Y, SEA} from "../constants.js";

/** District edge length in blocks. */
export const DISTRICT_SIZE = 512;
/**
 * Chance in percent that a district holds a constellation. 0: the many small mirror posts (55 of every 100 districts, solved as generated, out of reach, doing
 * nothing; see agents/reports/mirror-276.md) are replaced by the rare Light Gardens of beacon/site.js. The planner and the manager stay (a constellation can still be
 * planned by `districtAt`, and decorators can still be added) but nothing asks for one in the world.
 */
const DISTRICT_PERCENT = 0;
/** Nodes stay this far inside the district edge so neighbouring districts never overlap. */
const EDGE_MARGIN = 48;
/** A trunk has between this many legs (straight stretches between mirrors), inclusive. */
const LEGS_MIN = 2, LEGS_MAX = 4;
/** A leg is between this many cells long, inclusive (a diagonal leg is 1.41 times as long in blocks). */
const LEG_MIN = 18, LEG_MAX = 52;
/** Blocks the trunk flies above the highest ground (and tree) under it. Trees reach about 12 blocks. */
const CLEARANCE = 14;
/** Pillars start this many blocks below the ground surface so they never float. */
const PILLAR_SINK = 3;
/** Hash salt that separates district randomness from every other generator. */
const SALT = 0x1a7e3;
/** Hard top: the trunk and its parts must fit under the sky ceiling (MAX_Y) with room for the lamp and a pillar cap. */
const CEILING_MARGIN = 3;

/** @type {Array<(district: object, rng: object) => {blocks: Array<Array>}>} Functions that add decor (see header). */
export const DECORATORS = [];

/**
 * Pure function. 32-bit hash of integers (finalizer rounds of a murmur-style mix).
 *
 * @example hash32(1, 2, 3) === hash32(1, 2, 3) // true
 * @example hash32(1, 2, 3) !== hash32(1, 2, 4) // true
 */
export function hash32(...values) {
  let h = 0x9e3779b9;
  for (const v of values) { h = Math.imul(h ^ (v | 0), 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; }
  return h >>> 0;
}

/**
 * Near-pure function (advances its own state). Small integer random generator.
 *
 * @param {number} seed
 * @returns {{below: (n: number) => number}} `below(n)` is an integer in [0, n)
 *
 * @example makeRng(5).below(10) === makeRng(5).below(10) // true (same seed, same value)
 */
export function makeRng(seed) {
  let s = seed >>> 0 || 1;
  return {below(n) { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s % n; }};
}

/**
 * Pure function. The mirror facing that turns a beam travelling `from` into one travelling `to`, or -1.
 *
 * @example mirrorFacingFor(2, 4) // 3
 * @example mirrorFacingFor(2, 2) // -1 (straight on: no mirror turns a beam by 0)
 */
export function mirrorFacingFor(from, to) {
  for (let f = 0; f < 8; f++) if (mirrorDir(f, from) === to) return f;
  return -1;
}

/**
 * Pure function. Whether a cell stays inside a district's building area.
 *
 * @example insideArea({x0: 0, z0: 0}, 100, 100) // true
 * @example insideArea({x0: 0, z0: 0}, 10, 100) // false (inside the edge margin)
 */
export const insideArea = (b, x, z) => x >= b.x0 + EDGE_MARGIN && x < b.x0 + DISTRICT_SIZE - EDGE_MARGIN && z >= b.z0 + EDGE_MARGIN && z < b.z0 + DISTRICT_SIZE - EDGE_MARGIN;

/**
 * Pure function. The straight stretches of a trunk: node cells and travel directions, chosen to stay inside the area.
 *
 * @param {object} bounds - {x0, z0}
 * @param {{below: Function}} rng
 * @returns {{points: Array<[number, number]>, dirs: number[]}} `points` has one more entry than `dirs`
 *
 * @example (() => { const t = planTrunk({x0: 0, z0: 0}, makeRng(7)); return t.points.length === t.dirs.length + 1; })() // true
 */
export function planTrunk(bounds, rng) {
  const span = DISTRICT_SIZE - 2 * EDGE_MARGIN;
  let x = bounds.x0 + EDGE_MARGIN + rng.below(span), z = bounds.z0 + EDGE_MARGIN + rng.below(span);
  const fits = (dir, steps) => insideArea(bounds, x + DIR_DX[dir] * steps, z + DIR_DZ[dir] * steps);
  const points = [[x, z]], dirs = [];
  // the first direction is the first of the eight, from a random start, that has room for a minimum leg (the area is far wider than a leg)
  let dir = rng.below(8);
  for (let k = 0; k < 8 && !fits(dir, LEG_MIN); k++) dir = (dir + 1) & 7;
  const legs = LEGS_MIN + rng.below(LEGS_MAX - LEGS_MIN + 1);
  for (let leg = 0; leg < legs; leg++) {
    // a leg that leaves the area is shortened; one that cannot reach the minimum length ends the trunk
    let steps = LEG_MIN + rng.below(LEG_MAX - LEG_MIN + 1);
    while (steps > LEG_MIN && !fits(dir, steps)) steps--;
    if (!fits(dir, steps)) break;
    x += DIR_DX[dir] * steps; z += DIR_DZ[dir] * steps;
    points.push([x, z]); dirs.push(dir);
    const turn = rng.below(2) ? 2 : -2;
    const next = [(dir + turn + 8) & 7, (dir - turn + 8) & 7].find(d => fits(d, LEG_MIN));
    if (next === undefined) break;
    dir = next;
  }
  return {points, dirs};
}

/**
 * Command-free helper. Traces a set of parts in empty space with the game's tracer (cells are clear everywhere but the parts).
 *
 * @param {Array<object>} parts - [{kind, x, y, z, facing}]
 * @returns {{polylines: object[], hits: Map}} the first part of the list is the source
 */
export function traceDistrict(parts) {
  const byKey = new Map(parts.map(p => [cellKey(p.x, p.y, p.z), {...p, a: 0, b: 0, pa: 0, key: cellKey(p.x, p.y, p.z)}]));
  const env = {
    cellKind: (x, y, z) => (byKey.has(cellKey(x, y, z)) ? CELL_PART : CELL_CLEAR),
    partAt: (x, y, z) => byKey.get(cellKey(x, y, z)),
    respond: (part, dir, bins) => PARTS.get(part.kind).respond(part, dir, bins, {tickCount: 0}),
  };
  const src = parts[0], spec = PARTS.get(src.kind);
  return {...traceSource(env, src.x, src.y, src.z, src.facing, spec.source(src)), byKey};
}

/**
 * Pure function of (seed, district, terrain heights). The constellation of one district, or null when the district holds none.
 * Throws if the traced beam does not reach the lamp (a bug in the planner, never hidden).
 *
 * @param {number} seed
 * @param {number} dcx @param {number} dcz
 * @param {(x: number, z: number) => number} heightAt
 * @returns {object|null} see the file header
 *
 * @example districtAt(1, 0, 0, () => 40)?.parts.at(-1).kind // "lamp" (or undefined when district 0,0 holds nothing)
 */
export function districtAt(seed, dcx, dcz, heightAt) {
  const rng = makeRng(hash32(seed, dcx, dcz, SALT));
  if (rng.below(100) >= DISTRICT_PERCENT) return null;
  const bounds = {x0: dcx * DISTRICT_SIZE, z0: dcz * DISTRICT_SIZE, x1: (dcx + 1) * DISTRICT_SIZE, z1: (dcz + 1) * DISTRICT_SIZE};
  const {points, dirs} = planTrunk(bounds, rng);
  if (!dirs.length) return null;
  // one altitude for the whole trunk: above the highest thing under any cell of any leg
  let top = SEA;
  const ground = points.map(([x, z]) => Math.max(SEA, heightAt(x, z)));
  for (let leg = 0; leg < dirs.length; leg++) {
    const [x0, z0] = points[leg], [x1, z1] = points[leg + 1], n = Math.max(Math.abs(x1 - x0), Math.abs(z1 - z0));
    for (let i = 0; i <= n; i++) top = Math.max(top, heightAt(x0 + DIR_DX[dirs[leg]] * i, z0 + DIR_DZ[dirs[leg]] * i));
  }
  const y = Math.min(MAX_Y - CEILING_MARGIN, Math.ceil(top) + CLEARANCE);
  const last = points.length - 1;
  const parts = points.map(([x, z], i) => {
    if (i === 0) return {kind: "lantern", x, y, z, facing: dirs[0]};
    if (i === last) return {kind: "lamp", x, y, z, facing: 0};
    const facing = mirrorFacingFor(dirs[i - 1], dirs[i]);
    if (facing < 0) throw new Error(`districtAt: no mirror turns direction ${dirs[i - 1]} into ${dirs[i]}`);
    return {kind: "mirror", x, y, z, facing};
  });
  const traced = traceDistrict(parts);
  const lampHit = traced.hits.get(cellKey(parts[last].x, y, parts[last].z));
  const endMlm = lampHit ? binsTotal(lampHit.inBins) : 0;
  if (endMlm < POWER_MIN) throw new Error(`districtAt(${dcx},${dcz}): the beam reaches the lamp with ${endMlm} mlm, below ${POWER_MIN}`);
  const nodes = parts.map((p, i) => ({id: i, role: i === 0 ? "source" : i === last ? "end" : "bend", x: p.x, y, z: p.z}));
  const district = {
    id: `${dcx},${dcz}`, dcx, dcz, bounds, y,
    graph: {nodes, edges: dirs.map((_, i) => [i, i + 1])},
    parts, pillars: points.map(([x, z], i) => ({x, z, y0: Math.max(1, Math.floor(ground[i]) - PILLAR_SINK), y1: y - 1})),
    blocks: [], polylines: traced.polylines, endMlm,
  };
  for (const decorate of DECORATORS) district.blocks.push(...decorate(district, rng).blocks);
  return district;
}

/**
 * Pure function. Distance in blocks (horizontal) from a point to the nearest part of a district's beam.
 *
 * @param {object} district
 * @param {number} x @param {number} z
 *
 * @example distanceToBeam({polylines: [{n: 2, pts: Int32Array.from([0, 0, 0, 10 * 1024, 0, 0])}]}, 5, 3) // 3
 */
export function distanceToBeam(district, x, z) {
  let best = Infinity;
  for (const l of district.polylines) {
    for (let i = 0; i + 1 < l.n; i++) {
      const ax = l.pts[i * 3] / FIXED, az = l.pts[i * 3 + 2] / FIXED, bx = l.pts[i * 3 + 3] / FIXED, bz = l.pts[i * 3 + 5] / FIXED;
      const dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz;
      const t = len2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2)) : 0;
      best = Math.min(best, Math.hypot(x - (ax + dx * t), z - (az + dz * t)));
    }
  }
  return best;
}

/**
 * Pure function of the terrain. A height function for `districtAt`: the highest solid thing at a column, counting floating islands.
 *
 * @param {{profile: Function, islandAt: Function}} terrain - from createTerrain
 * @returns {(x: number, z: number) => number}
 *
 * @example skyline({profile: () => ({h: 40}), islandAt: () => ({top: 90})})(0, 0) // 90
 * @example skyline({profile: () => ({h: 40}), islandAt: () => null})(0, 0) // 40
 */
export const skyline = terrain => (x, z) => {
  const isl = terrain.islandAt(x, z);
  return Math.max(terrain.profile(x, z).h, isl ? isl.top : 0);
};
