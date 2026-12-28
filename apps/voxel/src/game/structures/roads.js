/**
 * Roads between towns. Every town links to its two nearest neighbours (and to any town that lists it). A link is a wandering polyline
 * from a gate of one town to a gate of the other, routed by sampling a few lateral offsets per waypoint and taking the flattest dry one.
 * Roads pave a 3 wide strip of gravel and rubble bricks, lay plank bridges over short stretches of water, and carry a lamp post now and then.
 * A road is a pure function of the two towns; each road segment is its own drawing part so a column only draws the segments it touches.
 */
import {ID, blocks} from "../blocks.js";
import {SEA} from "../constants.js";
import {hash3, rng, lerp} from "../noise.js";
import {isSoft, stairId, slabId, discTarget} from "./kit.js";
import {BLEND as TOWN_BLEND} from "./town.js";
import {NO_ROAD, GRADE_REACH, gradeLevels, lift, stairFacing} from "./roadgrade.js";
import {isGrassGround} from "../nature/flora.js";
import {PITCH, RADIUS_BLOCKS} from "./city.js";

/** Longest link between two towns in blocks (beyond this the towns are not linked). */
export const MAX_LINK = 800;
/** Cells (in town cells) searched around a town for neighbours. Only the 8 neighbouring cells, so a road never spans more than two cells (kinds.js reach = one cell). */
const NEIGHBOUR_RING = 1;
/** Links per town to its nearest neighbours. */
const LINKS_PER_TOWN = 2;
/** Distance between waypoints, sideways offsets tried per waypoint, and the offset taper length near the ends. */
const STEP = 20, OFFSETS = [0, -6, 6, -12, 12], TAPER = 60;
/** Route cost weights: per block of height change, for a water cell, for a canyon cell, per block of sideways offset. */
const COST_SLOPE = 3, COST_WATER = 30, COST_CANYON = 90, COST_OFFSET = 0.1;
/** Sampling distance for checking a finished route, the most water in a row a bridge may cross, and the share of water cells allowed. */
const CHECK_STEP = 5, MAX_WATER_RUN = 16, MAX_WATER_SHARE = 0.3;
/** Half width of the paved strip, and the extra shoulder where plants are cleared. */
export const ROAD_HALF = 1.5;
const SHOULDER = 0.6;
/** Blocks from a city middle inside which roads are not drawn (its streets reach this far: city.js). */
const CITY_STREET_REACH = (RADIUS_BLOCKS + 0.5) * PITCH;
/** Lamp post every this many waypoints, and how far from the road centre it stands. */
const LAMP_EVERY = 2, LAMP_OFFSET = 2.6;
/** The block family of the slabs and stairs where a road climbs (gravel has none; rubble bricks are one of the road's own blocks). */
const ROAD_SLAB_FAMILY = "rubble_brick";
/** Blocks of clearance above a road. */
const CLEAR_ABOVE = 4;
/** What a boulder (nature/trees.js) is made of: the road takes these away above its surface. */
const BOULDER_STONE = new Set([ID.stone, ID.mossstone, ID.rubble]);
const SALT = 7400;
/** Kinds of structure a road stops short of. */
const BLOCKERS = ["village", "tower", "ruin"];
/** A road does not enter a town closer than this to the edge of its levelled disc (the gate stubs end there). */
const TOWN_EDGE = 10;

const caches = new WeakMap();
const cacheOf = gen => { if (!caches.has(gen)) caches.set(gen, {links: new Map(), heights: new Map()}); return caches.get(gen); };

/** Pure function. A number for a town cell, for ordering and keys. @example townKey(1, 2) === townKey(1, 2) // true */
const townKey = (ix, iz) => ix * 100003 + iz;
/** Every this many segments of a road, the column that holds the segment start reports the road (as a `route` prop) to the people of the road (finds/people.js). */
const ROUTE_EVERY = 3;

/**
 * Query (cached). The town cells a town links to: its nearest neighbours within MAX_LINK.
 *
 * @param {(kind: string, ix: number, iz: number) => (object|null)} at - plan lookup
 * @returns {Array<[number, number]>} cell coordinates
 */
function linksOf(gen, at, ix, iz) {
  const memo = cacheOf(gen).links, key = townKey(ix, iz);
  if (memo.has(key)) return memo.get(key);
  const me = at("town", ix, iz), found = [];
  if (me) {
    for (let dz = -NEIGHBOUR_RING; dz <= NEIGHBOUR_RING; dz++) for (let dx = -NEIGHBOUR_RING; dx <= NEIGHBOUR_RING; dx++) {
      if (!dx && !dz) continue;
      const other = at("town", ix + dx, iz + dz);
      if (other) found.push({cell: [ix + dx, iz + dz], dist: Math.hypot(other.centre[0] - me.centre[0], other.centre[1] - me.centre[1])});
    }
    found.sort((a, b) => a.dist - b.dist);
  }
  const out = found.filter(f => f.dist <= MAX_LINK).slice(0, LINKS_PER_TOWN).map(f => f.cell);
  memo.set(key, out);
  return out;
}

/**
 * Pure function. The gate of a town that points most toward a target, with the first road point just outside it.
 *
 * @param {{centre: number[], gates: Array<{x: number, z: number, dx: number, dz: number}>}} town
 * @param {number[]} to - [x, z] target
 * @returns {number[]} [x, z]
 *
 * @example gateToward({centre: [0, 0], gates: [{x: 40, z: 7, dx: 1, dz: 0}, {x: -40, z: 7, dx: -1, dz: 0}]}, [500, 0]) // [43, 7]
 */
export function gateToward(town, to) {
  const ux = to[0] - town.centre[0], uz = to[1] - town.centre[1], len = Math.hypot(ux, uz) || 1;
  const score = g => (g.dx * ux + g.dz * uz) / len - 0.002 * Math.hypot(g.x - to[0], g.z - to[1]);
  const g = town.gates.reduce((best, c) => score(c) > score(best) ? c : best);
  return [g.x + g.dx * 3, g.z + g.dz * 3];
}

/**
 * Query. Routes a road between two points: waypoints every STEP blocks, each moved sideways to the flattest dry option.
 *
 * @returns {number[][]|null} polyline [[x, z], ...], or null when the route crosses a canyon or too much water
 */
export function routeRoad(gen, from, to, salt) {
  const len = Math.hypot(to[0] - from[0], to[1] - from[1]), n = Math.max(2, Math.round(len / STEP));
  const ux = (to[0] - from[0]) / len, uz = (to[1] - from[1]) / len, nx = -uz, nz = ux;
  const rnd = rng(hash3(gen.seed, salt, n, SALT));
  const pts = [from];
  let prevY = gen.surfaceY(Math.round(from[0]), Math.round(from[1]));
  for (let i = 1; i < n; i++) {
    const t = i / n, taper = Math.min(1, i * STEP / TAPER, (n - i) * STEP / TAPER), jitter = (rnd() - 0.5) * 6 * taper;
    let best = null, bestCost = Infinity;
    for (const o of OFFSETS) {
      const off = o * taper + jitter, x = Math.round(lerp(from[0], to[0], t) + nx * off), z = Math.round(lerp(from[1], to[1], t) + nz * off);
      const p = gen.profile(x, z), y = gen.surfaceY(x, z);
      const cost = Math.abs(y - prevY) * COST_SLOPE + (p.h < SEA + 0.5 ? COST_WATER : 0) + (p.canF > 0 ? COST_CANYON : 0) + Math.abs(off) * COST_OFFSET;
      if (cost < bestCost) { bestCost = cost; best = [x, z, y]; }
    }
    pts.push([best[0], best[1]]); prevY = best[2];
  }
  pts.push(to);
  return acceptable(gen, pts) ? pts : null;
}

/** Query. Whether a polyline avoids canyons and has only short stretches of water and little of it overall. */
function acceptable(gen, pts) {
  let cells = 0, wet = 0, run = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], m = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / CHECK_STEP));
    for (let k = 0; k < m; k++) {
      const x = Math.round(lerp(ax, bx, k / m)), z = Math.round(lerp(az, bz, k / m)), p = gen.profile(x, z);
      if (p.canF > 0) return false;
      cells++;
      if (p.h < SEA + 0.5) { wet++; run += CHECK_STEP; if (run > MAX_WATER_RUN) return false; } else run = 0;
    }
  }
  return wet / cells <= MAX_WATER_SHARE;
}

/**
 * Pure function. Distance from a point to a segment, and the position along it (0..1).
 *
 * @example segmentDistance(5, 3, 0, 0, 10, 0) // {d: 3, t: 0.5}
 */
export function segmentDistance(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2));
  return {d: Math.hypot(px - (ax + dx * t), pz - (az + dz * t)), t};
}

/**
 * Query (surface height cached). The level of the ground top of a cell, in half blocks (roadgrade.js), as the terrain is there once the towns have levelled
 * it: a road that runs into a town's blend zone meets the ground the town made, not the hill under it.
 *
 * @param {object} gen
 * @param {object[]} towns - the town plans near the road (centre, level, radius)
 */
const groundLevel = (gen, towns, x, z) => {
  const memo = cacheOf(gen).heights, key = x * 100003 + z;
  if (!memo.has(key)) memo.set(key, gen.surfaceY(x, z));
  let g = memo.get(key);
  for (const t of towns) g = discTarget(t.centre[0], t.centre[1], t.level, t.radius - TOWN_BLEND, TOWN_BLEND)(x, z, g) ?? g;
  return 2 * (g + 1);
};

/**
 * Query. The graded road levels of the cells around one road segment (roadgrade.js): every drawn segment of the line near it painted in at its natural
 * level (dry cells only: a bridge is flat), then graded. A column draws the segment from this, so the same cell gets the same level in every column.
 *
 * @param {object} gen
 * @param {object[]} towns - the town plans near the road
 * @param {number[][]} line - the road polyline
 * @param {boolean[]} drawn - per segment of the line: whether it is drawn (a segment next to a village is not)
 * @param {number[]} rect - [x0, z0, x1, z1] of the segment
 * @param {number} [reach] - sweeps of the grade, which is also how far around the rect it reads (tests/road_steps.mjs asks for more, to find where the reach cuts a ramp short)
 * @returns {{at: (x: number, z: number) => number, ground: (x: number, z: number) => number}} `at`: graded level of a world cell, NO_ROAD when it is not road; `ground`: y of its natural ground (as the grade took it, boulders left out), NO_ROAD when it is not road
 */
export function gradeAround(gen, towns, line, drawn, rect, reach = GRADE_REACH) {
  const pad = reach + 1, x0 = rect[0] - pad, z0 = rect[1] - pad, w = rect[2] - rect[0] + 1 + 2 * pad, h = rect[3] - rect[1] + 1 + 2 * pad;
  const levels = new Int16Array(w * h).fill(NO_ROAD);
  for (let i = 0; i + 1 < line.length; i++) {
    if (!drawn[i]) continue;
    const [ax, az] = line[i], [bx, bz] = line[i + 1];
    for (let z = Math.max(z0, Math.floor(Math.min(az, bz) - ROAD_HALF)); z <= Math.min(z0 + h - 1, Math.ceil(Math.max(az, bz) + ROAD_HALF)); z++) {
      for (let x = Math.max(x0, Math.floor(Math.min(ax, bx) - ROAD_HALF)); x <= Math.min(x0 + w - 1, Math.ceil(Math.max(ax, bx) + ROAD_HALF)); x++) {
        if (segmentDistance(x, z, ax, az, bx, bz).d <= ROAD_HALF && gen.profile(x, z).h >= SEA + 0.5) levels[(z - z0) * w + x - x0] = groundLevel(gen, towns, x, z);
      }
    }
  }
  const graded = gradeLevels(levels, w, h, reach);
  const inside = (x, z) => x >= x0 && z >= z0 && x < x0 + w && z < z0 + h;
  return {at: (x, z) => inside(x, z) ? graded[(z - z0) * w + x - x0] : NO_ROAD, ground: (x, z) => inside(x, z) && levels[(z - z0) * w + x - x0] !== NO_ROAD ? levels[(z - z0) * w + x - x0] / 2 - 1 : NO_ROAD};
}

/**
 * Command. Paves one road cell, or lays a bridge plank where water covers the ground; clears plants and trunks above. A dry cell of the paved strip
 * is raised to its graded level (roadgrade.js): fill under it, and a slab or a stair on top where the level is a half block up.
 *
 * @param {{at: (x: number, z: number) => number, ground: (x: number, z: number) => number}} grade - from gradeAround
 */
function pavedCell(gen, b, x, z, d, grade) {
  const ground = grade.ground(x, z), g = ground === NO_ROAD || d > ROAD_HALF ? b.groundAt(x, z) : Math.min(b.groundAt(x, z), ground); // a boulder on the strip is not the ground: the road is laid under it and takes it away
  if (g <= 0) return;
  let top = g;
  const isWet = id => id > 0 && blocks[id].liquid;
  if (isWet(b.get(x, g + 1, z))) {
    while (isWet(b.get(x, top + 1, z))) top++;
    const deck = top + 1;
    b.set(x, deck, z, ID.oak_planks);
    b.fill(x, deck + 1, z, x, deck + CLEAR_ABOVE, z, 0, isSoft);
    if (d > ROAD_HALF - 0.8 && (x + z) % 3 === 0) b.set(x, deck + 1, z, ID.fence);
    return;
  }
  if (d <= ROAD_HALF) {
    const h = gen.hashAt(x, g, z, 4) % 10, road = h < 5 ? ID.rubble_brick : h < 9 ? ID.gravel : ID.stone_brick;
    b.set(x, g, z, road);
    const natural = 2 * (g + 1), level = Math.max(natural, grade.at(x, z)), {full, half} = lift(natural, level);
    if (full) { b.fill(x, g + 1, z, x, g + full - 1, z, ID.dirt, isSoft); b.set(x, g + full, z, road); top += full; }
    if (half) { const facing = stairFacing(level, (dx, dz) => grade.at(x + dx, z + dz)); b.set(x, ++top, z, facing < 0 ? slabId(ROAD_SLAB_FAMILY) : stairId(ROAD_SLAB_FAMILY, facing)); }
  } else if (isGrassGround(b.get(x, g, z))) b.set(x, g, z, ID.dirt);
  b.fill(x, top + 1, z, x, top + CLEAR_ABOVE, z, 0, id => isSoft(id) || BOULDER_STONE.has(id));
}

/** Query. Whether a point lies inside any town of the nearby cells (so roads do not run through market squares). */
function insideTown(at, ix, iz, x, z) {
  for (let dz = -NEIGHBOUR_RING; dz <= NEIGHBOUR_RING; dz++) for (let dx = -NEIGHBOUR_RING; dx <= NEIGHBOUR_RING; dx++) {
    const t = at("town", ix + dx, iz + dz);
    if (t && Math.hypot(x - t.centre[0], z - t.centre[1]) < t.radius - TOWN_EDGE) return true;
  }
  return false;
}

/**
 * Query. Plans the roads that start at the town of a cell: one part per segment.
 *
 * @param {object} gen
 * @param {number} ix - town cell x
 * @param {number} iz - town cell z
 * @param {(kind: string, ix: number, iz: number) => (object|null)} at - plan lookup for other kinds
 * @param {(kind: string, rect: number[]) => object[]} near - plans of a kind that touch a rectangle
 * @returns {{rect: number[], parts: object[], lines: number[][][], drawnLines: boolean[][], towns: object[]}|null} `towns`: the town plans whose levelled ground the roads run over
 */
export function planRoads(gen, ix, iz, at, near) {
  const me = at("town", ix, iz);
  if (!me) return null;
  // edges: my links, plus towns that link to me; each edge is drawn by the town with the smaller key
  const edges = linksOf(gen, at, ix, iz).map(c => c);
  for (let dz = -NEIGHBOUR_RING; dz <= NEIGHBOUR_RING; dz++) for (let dx = -NEIGHBOUR_RING; dx <= NEIGHBOUR_RING; dx++) {
    if ((dx || dz) && linksOf(gen, at, ix + dx, iz + dz).some(([jx, jz]) => jx === ix && jz === iz) && !edges.some(([ex, ez]) => ex === ix + dx && ez === iz + dz)) edges.push([ix + dx, iz + dz]);
  }
  const towns = []; // the towns that may have levelled ground a road runs over
  for (let dz = -NEIGHBOUR_RING; dz <= NEIGHBOUR_RING; dz++) for (let dx = -NEIGHBOUR_RING; dx <= NEIGHBOUR_RING; dx++) { const t = at("town", ix + dx, iz + dz); if (t) towns.push(t); }
  const lines = [], drawnLines = [], parts = [];
  let rect = null;
  for (const [jx, jz] of edges) {
    if (townKey(jx, jz) < townKey(ix, iz)) continue;
    const other = at("town", jx, jz);
    const from = gateToward(me, other.centre), to = gateToward(other, me.centre);
    const line = routeRoad(gen, from, to, townKey(ix, iz) * 31 + townKey(jx, jz));
    if (!line) continue;
    lines.push(line);
    const id = `road:${townKey(ix, iz)}:${townKey(jx, jz)}`;
    const rects = [], drawn = [];
    drawnLines.push(drawn);
    for (let i = 0; i + 1 < line.length; i++) {
      const [ax, az] = line[i], [bx, bz] = line[i + 1], pad = Math.ceil(LAMP_OFFSET) + 2;
      const r = [Math.min(ax, bx) - pad, Math.min(az, bz) - pad, Math.max(ax, bx) + pad, Math.max(az, bz) + pad];
      rects.push(r);
      rect = rect ? [Math.min(rect[0], r[0]), Math.min(rect[1], r[1]), Math.max(rect[2], r[2]), Math.max(rect[3], r[3])] : r;
      drawn.push(!(BLOCKERS.some(kind => near(kind, r).length) || insideTown(at, ix, iz, (ax + bx) / 2, (az + bz) / 2)));
    }
    for (let i = 0; i + 1 < line.length; i++) {
      if (!drawn[i]) continue;
      const [ax, az] = line[i], [bx, bz] = line[i + 1], r = rects[i];
      const lamp = i % LAMP_EVERY === 1, reports = i % ROUTE_EVERY === 0 || i === line.length - 2;
      let grade = null; // made on the first draw: a segment no column draws costs nothing
      parts.push({rect: r, draw: b => {
        drawSegment(gen, near, b, ax, az, bx, bz, lamp, grade ??= gradeAround(gen, towns, line, drawn, r));
        if (reports) b.prop("route", ax + 0.5, 0, az + 0.5, {id, pts: line, from: [me.centre[0], me.centre[1]], to: [other.centre[0], other.centre[1]]});
      }});
    }
  }
  return parts.length ? {rect, parts, lines, drawnLines, towns, kind: "road"} : null;
}

/** Command. Draws one road segment into a column (`near`: the plans of a kind that touch a rectangle, planRoads' own lookup, so this file need not import structures.js, which reads it): the paved strip, its shoulders, and a lamp post beside it when `lamp`. */
function drawSegment(gen, near, b, ax, az, bx, bz, lamp, grade) {
  const x0 = Math.max(b.x0, Math.floor(Math.min(ax, bx) - ROAD_HALF - SHOULDER)), x1 = Math.min(b.x1, Math.ceil(Math.max(ax, bx) + ROAD_HALF + SHOULDER));
  const z0 = Math.max(b.z0, Math.floor(Math.min(az, bz) - ROAD_HALF - SHOULDER)), z1 = Math.min(b.z1, Math.ceil(Math.max(az, bz) + ROAD_HALF + SHOULDER));
  const cities = near("city", [x0, z0, x1, z1]); // a road stops at the streets of a city: the city has its own paving, and a road at the height of the land outside raised a bank across its lanes
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    if (cities.some(c => Math.hypot(x - c.centre[0], z - c.centre[1]) <= CITY_STREET_REACH)) continue;
    const {d} = segmentDistance(x, z, ax, az, bx, bz);
    if (d <= ROAD_HALF + SHOULDER) pavedCell(gen, b, x, z, d, grade);
  }
  if (lamp) {
    const mx = (ax + bx) / 2, mz = (az + bz) / 2, len = Math.hypot(bx - ax, bz - az) || 1;
    const lx = Math.round(mx - (bz - az) / len * LAMP_OFFSET), lz = Math.round(mz + (bx - ax) / len * LAMP_OFFSET);
    if (b.inside(lx, lz)) {
      const g = b.groundAt(lx, lz);
      if (g > SEA && !near("city", [lx, lz, lx, lz]).length) { b.fill(lx, g + 1, lz, lx, g + 3, lz, ID.fence); b.set(lx, g + 4, lz, ID.lantern); } // the city has its own lamps: a road lamp stood in its lanes
    }
  }
}

/**
 * Query. The road point nearest to a position among a list of road plans, with the road's direction there.
 *
 * @param {object[]} plans - road plans (from planRoads)
 * @returns {{x: number, z: number, dx: number, dz: number, dist: number}|null}
 */
export function nearestRoadPoint(plans, x, z) {
  let best = null;
  for (const plan of plans) for (const line of plan.lines) for (let i = 0; i + 1 < line.length; i++) {
    const [ax, az] = line[i], [bx, bz] = line[i + 1], {d, t} = segmentDistance(x, z, ax, az, bx, bz);
    if (!best || d < best.dist) { const l = Math.hypot(bx - ax, bz - az) || 1; best = {x: lerp(ax, bx, t), z: lerp(az, bz, t), dx: (bx - ax) / l, dz: (bz - az) / l, dist: d}; }
  }
  return best;
}
