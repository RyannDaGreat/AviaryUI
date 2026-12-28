/**
 * The Moon's lava tubes: long, wide tunnels that old lava left under the plain. Each has a roof at least three blocks thick (so it shelters from
 * solar flares, see radrules.js), skylights where the roof fell in, and both ends collapsed into a ramp that walks down from the surface.
 * Ice patches, crystals and now and then a supply cache lie on the floor.
 *
 * The generator is cheap: a tube is a pure function of the world seed and one cell of a coarse lattice, built once per cell and kept. A column of
 * the terrain asks `cellAt` (one map lookup when no tube is near) and gets back what to carve, so no 3D noise runs for a tube.
 * Geometry is in face cells (canonical u, v of one face, cube.js): a tube never crosses a face edge.
 *
 * Glossary: lattice cell = one square of LATTICE blocks, holding at most one tube that starts in it; station = a sample of the floor every
 * STATION blocks along the tube; s = distance along the tube's middle line (0 at the first end, L at the last, outside that the straight
 * extension of the end segment, where the ramp is); d = signed sideways distance from the middle line; cover = rock between the tunnel and the sky.
 */
import {hash3, rand01} from "../noise.js";
import {colIndex} from "../constants.js";
import {SHIELD_BLOCKS} from "./radrules.js";

/** Blocks per lattice cell, and the chance that a cell starts a tube (about 1 tube per 3 cells: a face of 8 by 8 cells has some twenty). */
export const LATTICE = 256, TUBE_CHANCE = 0.35;
/** A tube is 3 to 6 segments (SEG_MIN plus up to SEG_SPAN - 1), each SEG_LEN_MIN to SEG_LEN_MIN + SEG_LEN_SPAN blocks, turning at most TURN_MAX radians (26 degrees) at a bend. */
const SEG_MIN = 3, SEG_SPAN = 4, SEG_LEN_MIN = 25, SEG_LEN_SPAN = 26, TURN_MAX = 0.45;
/** Width (blocks) and height (blocks, middle of the arch) ranges: WIDTH_MIN up to WIDTH_MIN + WIDTH_SPAN - 1, HEIGHT_MIN up to HEIGHT_MIN + HEIGHT_SPAN - 1. */
const WIDTH_MIN = 7, WIDTH_SPAN = 7, HEIGHT_MIN = 5, HEIGHT_SPAN = 5;
/** Floor samples every STATION blocks; the floor changes one block per STATION blocks at most, so it is always walkable. */
const STATION = 4;
/** Rock the design leaves over the middle of the arch (blocks) and the least rock over any carved column: the radiation shield's three blocks. */
const ROOF = 5, ROOF_MIN = SHIELD_BLOCKS;
/** A collapsed end rises one block per RAMP_RUN blocks. A technical bound: the lattice lookup reads tubes at most MAX_REACH blocks from their start, so a tube whose ramp needs more than RAMP_MAX is dropped. */
const RAMP_RUN = 3, RAMP_MAX = 90;
/** Blocks from the face's edge inside which no tube middle point lies (the ramps must stay on the face), and the ramp length assumed when two tubes are checked against each other before their ramps are known. */
const TUBE_EDGE = 128, RAMP_GUESS = 48;
/** Lowest floor (blocks): bedrock fills y = 0 and a floor needs a block of rock under it. */
const FLOOR_MIN = 6;
/** Spacing (blocks) of the samples that test a tube against the reserved places, and the empty gap (blocks) kept between two tubes. */
const RESERVE_STEP = 8, TUBE_GAP = 8;
/** One skylight about every SKYLIGHT_EVERY blocks, none within SKYLIGHT_ENDS of an end; it is 2 * r + 1 blocks square, r between 1 and SKYLIGHT_R_MAX. */
const SKYLIGHT_EVERY = 60, SKYLIGHT_ENDS = 12, SKYLIGHT_R_MAX = 2;
/** The rock heap under a skylight is at most HEAP_MAX blocks high and falls off one block per cell. */
const HEAP_MAX = 2;
/** Shares of tubes that hold ice (cold), crystals and a cache. */
const COLD_SHARE = 0.4, CRYSTAL_SHARE = 0.35, CACHE_SHARE = 0.25;
/** Ice: patches of ICE_PATCH blocks, a share ICE_PATCH_SHARE of them ice, with a ragged edge (ICE_FILL of the cells inside). */
const ICE_PATCH = 6, ICE_PATCH_SHARE = 0.3, ICE_FILL = 0.85;
/** Chances per floor cell of a crystal block, of a crystal spike (their share includes the block's) and of a loose rock on the side of the floor. */
const CRYSTAL_BLOCK = 0.004, CRYSTAL_SPIKE = 0.02, RUBBLE_FLOOR = 0.1;
/** Chance per ramp cell of one loose rock. */
const RUBBLE_RAMP = 0.15;
/** Crystal colours (block keys `crystal_<colour>` and `spike_<colour>`). */
const CRYSTAL_COLOURS = ["amber", "teal", "rose"];
/** Buckets of BUCKET blocks index the tubes that reach them; MAX_REACH is how far (blocks) a tube's body and ramps can lie from the corner it starts at. */
const BUCKET = 64, SEG_LEN_MAX = SEG_LEN_MIN + SEG_LEN_SPAN, MAX_REACH = (SEG_MIN + SEG_SPAN - 1) * SEG_LEN_MAX + RAMP_MAX + WIDTH_MIN + WIDTH_SPAN;
const SALT_TUBE = 4711;
/** Block keys the tube is made of: wall and floor, ramp floor, ice patches, and the cache (tubeblocks.js). */
const FLOOR_KEY = "basalt", RAMP_KEY = "regolith", ICE_KEY = "lunar_ice", CACHE_KEY = "moon_cache";

/**
 * Pure function. Half the height of an arch at a sideways distance: a half ellipse, ht at the middle line, 0 just outside the wall.
 *
 * @param {number} d - distance from the middle line (blocks)
 * @param {number} w - width of the tunnel
 * @param {number} ht - height at the middle
 * @returns {number} whole blocks of air over the floor
 * @example archHeight(0, 9, 6) // 6
 * @example archHeight(4, 9, 6) // 4
 * @example archHeight(5, 9, 6) // 0
 */
export function archHeight(d, w, ht) {
  const x = d / (w / 2 + 0.5);
  return x >= 1 ? 0 : Math.round(ht * Math.sqrt(1 - x * x));
}

/**
 * Pure function. The floor under a rock profile: the highest floor that stays under every station's limit and rises or falls at most one block per station.
 *
 * @param {number[]} deep - the highest allowed floor at each station
 * @returns {number[]}
 * @example lowerEnvelope([30, 30, 20, 30, 30]) // [22, 21, 20, 21, 22]
 * @example lowerEnvelope([5]) // [5]
 */
export function lowerEnvelope(deep) {
  return deep.map((_, i) => Math.min(...deep.map((d, j) => d + Math.abs(i - j))));
}

/**
 * Pure function. The floor of a collapsed end: it starts at the end's floor and rises one block per RAMP_RUN blocks.
 *
 * @param {number} base - floor height at the end of the tube
 * @param {number} out - blocks past the end
 * @returns {number}
 * @example rampFloor(20, 0) // 20
 * @example rampFloor(20, 7) // 22
 */
export const rampFloor = (base, out) => base + Math.floor(out / RAMP_RUN);

/**
 * Command (memoizes). Makes the lava tubes of one world.
 *
 * @param {{seed: number, N: number, heightOf: function(number, number, number): number, reserved: function(number, number, number): boolean}} opts
 *   seed: hash seed; N: face size (blocks); heightOf(face, iu, iv): bare surface height of a face cell; reserved(face, u, v): whether a face point lies in or near a place a tube must keep clear of
 * @returns {{cellAt: function, onFace: function, entrancesOf: function, tubesNear: function}}
 */
export function makeLavaTubes({seed, N, heightOf, reserved}) {
  const cellsPerFace = Math.floor(N / LATTICE), shapes = new Map(), tubes = new Map(), buckets = new Map();
  const latKey = (face, gx, gz) => (face * cellsPerFace + gx) * cellsPerFace + gz;

  /** Query (pure, memoized). The bare shape of the tube that starts in a lattice cell, or null: a polyline, width and height, before any ground is read. */
  function shapeOf(face, gx, gz) {
    const key = latKey(face, gx, gz);
    if (shapes.has(key)) return shapes.get(key);
    const h = hash3(seed, gx * 8 + face, gz, SALT_TUBE), r = k => rand01(hash3(h, k, 7, 11));
    let shape = null;
    if (r(0) < TUBE_CHANCE) {
      const pts = [[(gx + r(1)) * LATTICE, (gz + r(2)) * LATTICE]], n = SEG_MIN + Math.floor(r(3) * SEG_SPAN), w = WIDTH_MIN + Math.floor(r(4) * WIDTH_SPAN);
      let a = r(5) * Math.PI * 2;
      for (let i = 0; i < n; i++) {
        a += (r(10 + i) * 2 - 1) * TURN_MAX;
        const len = SEG_LEN_MIN + r(20 + i) * SEG_LEN_SPAN, [x, z] = pts[i];
        pts.push([x + Math.cos(a) * len, z + Math.sin(a) * len]);
      }
      if (pts.every(([x, z]) => Math.min(x, z, N - x, N - z) >= TUBE_EDGE)) shape = {key, face, gx, gz, h, pts, w, side: r(7) < 0.5 ? -1 : 1, ht: HEIGHT_MIN + Math.floor(r(6) * HEIGHT_SPAN), ...polyline(pts)};
    }
    shapes.set(key, shape);
    return shape;
  }

  /** Query (memoized). The finished tube of a lattice cell (floor profile, ramps, skylights, finds), or null when there is none or it cannot be built there. */
  function tubeOf(face, gx, gz) {
    const key = latKey(face, gx, gz);
    if (tubes.has(key)) return tubes.get(key);
    const shape = shapeOf(face, gx, gz);
    const tube = shape && !conflicts(shape) ? finish(shape) : null;
    tubes.set(key, tube);
    return tube;
  }

  /** Query. Whether a lower-numbered tube lies within reach of this one (the lower number wins, so the answer never depends on the order of the questions). */
  function conflicts(shape) {
    const reach = Math.ceil(MAX_REACH / LATTICE);
    for (let gx = Math.max(0, shape.gx - reach); gx <= Math.min(cellsPerFace - 1, shape.gx + reach); gx++) for (let gz = Math.max(0, shape.gz - reach); gz <= Math.min(cellsPerFace - 1, shape.gz + reach); gz++) {
      const other = shapeOf(shape.face, gx, gz);
      if (!other || other.key >= shape.key) continue;
      const gap = (shape.w + other.w) / 2 + TUBE_GAP;
      for (let s = -RAMP_GUESS; s <= shape.L + RAMP_GUESS; s += STATION) {
        const p = at(shape, s);
        if (distanceTo(other, p.x, p.z, RAMP_GUESS) < gap) return true;
      }
    }
    return false;
  }

  /** Query. Reads the ground along a shape and returns the finished tube, or null when no good floor exists (too deep a ramp, too low, or too near a reserved place). */
  function finish(shape) {
    const {face, L, w, ht, h: hash} = shape, hw = w / 2, r = k => rand01(hash3(hash, k, 13, 17));
    const across = s => { // the surface at the left wall, the middle and the right wall of the tunnel at s
      const p = at(shape, s);
      return [-hw - 1, 0, hw + 1].map(o => heightOf(face, Math.floor(p.x - p.uz * o), Math.floor(p.z + p.ux * o)));
    };
    const ns = Math.ceil(L / STATION), deep = [];
    for (let i = 0; i <= ns; i++) deep.push(Math.min(...across(i * STATION)) - ht - ROOF);
    const floors = lowerEnvelope(deep);
    if (Math.min(...floors) < FLOOR_MIN) return null;
    const tube = {...shape, ns, floors, ramps: [0, 0], skylights: []};
    tube.floorAt = s => floorAt(tube, s);
    for (const end of [0, 1]) {
      const sEnd = end ? L : 0, base = tube.floorAt(sEnd);
      let ramp = 0;
      for (let t = 0; t <= RAMP_MAX && !ramp; t += RAMP_RUN) if (rampFloor(base, t) >= Math.max(...across(sEnd + (end ? t : -t)))) ramp = t + RAMP_RUN; // the trench ends where the floor meets the highest ground across it
      if (!ramp) return null;
      tube.ramps[end] = ramp;
    }
    const [r0, r1] = tube.ramps;
    for (let s = -r0; s <= L + r1; s += RESERVE_STEP) { const p = at(shape, s); if (reserved(face, p.x, p.z)) return null; }
    const [ex0, ex1] = [at(shape, -r0), at(shape, L + r1)];
    if ([ex0, ex1].some(p => Math.min(p.x, p.z, N - p.x, N - p.z) < RAMP_RUN)) return null;
    // skylights: hashed places along the tube, kept inside the walls and away from the ends
    for (let k = 0, s = SKYLIGHT_EVERY * (0.3 + 0.4 * r(30)); s < L - SKYLIGHT_ENDS; k++, s += SKYLIGHT_EVERY * (0.7 + 0.6 * r(31 + k))) {
      if (s < SKYLIGHT_ENDS) continue;
      const rad = 1 + Math.floor(r(60 + k) * SKYLIGHT_R_MAX), room = hw - rad - 2;
      if (room >= 0) tube.skylights.push({s, o: (r(90 + k) * 2 - 1) * room, r: rad});
    }
    tube.cold = r(40) < COLD_SHARE;
    tube.crystal = r(41) < CRYSTAL_SHARE ? CRYSTAL_COLOURS[Math.floor(r(42) * CRYSTAL_COLOURS.length)] : null;
    if (r(43) < CACHE_SHARE) { // a cache against one wall, clear of the skylights
      const s = L * (0.2 + 0.6 * r(44)), o = (r(45) < 0.5 ? -1 : 1) * (hw - 1.5), p = at(shape, s);
      if (!tube.skylights.some(k => Math.abs(k.s - s) < k.r + 4)) tube.cache = [Math.floor(p.x - p.uz * o), Math.floor(p.z + p.ux * o)];
    }
    const xs = [...shape.pts.map(q => q[0]), ex0.x, ex1.x], zs = [...shape.pts.map(q => q[1]), ex0.z, ex1.z];
    tube.box = [Math.min(...xs) - hw - 2, Math.min(...zs) - hw - 2, Math.max(...xs) + hw + 2, Math.max(...zs) + hw + 2];
    return tube;
  }

  /** Query (memoized). The tubes whose box reaches a bucket of the face. */
  function tubesNear(face, u, v) {
    const bu = Math.floor(u / BUCKET), bv = Math.floor(v / BUCKET), key = (face * 64 + bu) * 64 + bv;
    if (!buckets.has(key)) {
      const list = [], x0 = bu * BUCKET, z0 = bv * BUCKET;
      const lo = g => Math.max(0, Math.floor(g / LATTICE)), hi = g => Math.min(cellsPerFace - 1, Math.floor(g / LATTICE));
      for (let gx = lo(x0 - MAX_REACH); gx <= hi(x0 + BUCKET + MAX_REACH); gx++) for (let gz = lo(z0 - MAX_REACH); gz <= hi(z0 + BUCKET + MAX_REACH); gz++) {
        const t = tubeOf(face, gx, gz);
        if (t && t.box[0] < x0 + BUCKET && t.box[2] > x0 && t.box[1] < z0 + BUCKET && t.box[3] > z0) list.push(t);
      }
      buckets.set(key, list);
    }
    return buckets.get(key);
  }

  /**
   * Query. What a tube does to one ground column.
   *
   * @param {number} face @param {number} iu @param {number} iv - the face cell
   * @param {number} h - the ground height there
   * @returns {null|{floorY: number, floorKey: string, carve: number[]|null, glaze: boolean, lining: number[]|null, props: Array<[number, string]>, open: boolean, top: number}}
   *   carve: [from, to] blocks turned to air; glaze: the block over the carve is lined; lining: [from, to] wall blocks lined; props: [height over the floor, block key]; open: the sky shows; top: the new highest ground
   */
  function cellAt(face, iu, iv, h) {
    for (const tube of tubesNear(face, iu, iv)) {
      if (iu < tube.box[0] || iu > tube.box[2] || iv < tube.box[1] || iv > tube.box[3]) continue;
      const cell = tubeCell(tube, iu, iv, h);
      if (cell) return cell;
    }
    return null;
  }

  /** The finished tubes of a face (all lattice cells). */
  function onFace(face) {
    const list = [];
    for (let gx = 0; gx < cellsPerFace; gx++) for (let gz = 0; gz < cellsPerFace; gz++) { const t = tubeOf(face, gx, gz); if (t) list.push(t); }
    return list;
  }

  /** Query. The two collapsed ends of every tube on a face, as {u, v, heading, tube}: the top of the ramp in face cells, and the direction (radians, 0 along +u, turning toward +v) that leads down into the tube. */
  function entrancesOf(face) {
    return onFace(face).flatMap(t => [0, 1].map(end => {
      const p = at(t, end ? t.L + t.ramps[1] : -t.ramps[0]), dir = end ? -1 : 1;
      return {u: p.x, v: p.z, heading: Math.atan2(dir * p.uz, dir * p.ux), tube: t};
    }));
  }

  return {cellAt, onFace, entrancesOf, tubesNear};
}

/** Pure function. A polyline's segments with their lengths and start distances, and the total length L. @example polyline([[0, 0], [3, 4]]).L // 5 */
function polyline(pts) {
  const segs = [];
  let s0 = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], len = Math.hypot(x1 - x0, z1 - z0);
    segs.push({x0, z0, ux: (x1 - x0) / len, uz: (z1 - z0) / len, len, s0});
    s0 += len;
  }
  return {segs, L: s0};
}

/**
 * Pure function. A point of a tube's middle line at distance s along it, with the unit direction there; beyond the ends it is the straight extension of the end segment.
 *
 * @param {{segs: object[], L: number}} tube
 * @param {number} s
 * @returns {{x: number, z: number, ux: number, uz: number}}
 * @example at(polyline([[0, 0], [10, 0]]), 4) // {x: 4, z: 0, ux: 1, uz: 0}
 * @example at(polyline([[0, 0], [10, 0]]), -5).x // -5
 */
export function at(tube, s) {
  const segs = tube.segs, seg = s <= 0 ? segs[0] : s >= tube.L ? segs[segs.length - 1] : segs.find(g => s < g.s0 + g.len);
  const t = s - seg.s0;
  return {x: seg.x0 + seg.ux * t, z: seg.z0 + seg.uz * t, ux: seg.ux, uz: seg.uz};
}

/**
 * Pure function. Where a point lies against a tube's middle line: the distance along it (s, outside 0..L on the extension of an end segment) and the signed
 * sideways distance d (positive on the left of the direction of travel, the side of +v when it points along +u).
 *
 * @param {{segs: object[], L: number}} tube
 * @param {number} x @param {number} z
 * @returns {{s: number, d: number}}
 * @example locate(polyline([[0, 0], [10, 0]]), 4, 3) // {s: 4, d: 3}
 * @example locate(polyline([[0, 0], [10, 0]]), 14, -1) // {s: 14, d: -1}
 */
export function locate(tube, x, z) {
  let best = null, bestD2 = Infinity;
  tube.segs.forEach((g, i) => {
    const px = x - g.x0, pz = z - g.z0, t = px * g.ux + pz * g.uz, d = -px * g.uz + pz * g.ux;
    const tc = Math.min(i === tube.segs.length - 1 ? Infinity : g.len, Math.max(i === 0 ? -Infinity : 0, t));
    const d2 = (t - tc) ** 2 + d * d;
    if (d2 < bestD2) { bestD2 = d2; best = {s: g.s0 + tc, d}; }
  });
  return best;
}

/** Pure function. The distance from a point to a tube's middle line, with `extend` blocks of straight extension past each end. @example distanceTo(polyline([[0, 0], [10, 0]]), 5, 3, 0) // 3 */
function distanceTo(tube, x, z, extend) {
  const {s, d} = locate(tube, x, z), over = Math.max(0, -extend - s, s - tube.L - extend);
  return Math.hypot(d, over);
}

/**
 * Pure function. The floor height of a tube at distance s along it: stations interpolated (rounded) inside, a ramp rising one block per RAMP_RUN beyond the ends.
 *
 * @param {{floors: number[], L: number, ns: number}} tube
 * @param {number} s
 * @returns {number}
 * @example floorAt({floors: [20, 21, 21], L: 8, ns: 2}, 2) // 21
 * @example floorAt({floors: [20, 21, 21], L: 8, ns: 2}, -6) // 22
 */
export function floorAt(tube, s) {
  if (s < 0) return rampFloor(floorAt(tube, 0), -s);
  if (s > tube.L) return rampFloor(floorAt(tube, tube.L), s - tube.L);
  const k = Math.min(Math.floor(s / STATION), tube.ns - 1), t = s / STATION - k;
  return Math.round(tube.floors[k] + (tube.floors[k + 1] - tube.floors[k]) * t);
}

/**
 * Query. What a finished tube does to the column of face cell (iu, iv), or null when the cell is not part of it. See `cellAt`.
 *
 * @param {object} tube - a tube made by makeLavaTubes
 * @param {number} iu @param {number} iv - the face cell
 * @param {number} h - the ground height there
 */
function tubeCell(tube, iu, iv, h) {
  const {w, ht} = tube, hw = w / 2, {s, d} = locate(tube, iu + 0.5, iv + 0.5), ad = Math.abs(d);
  if (ad > hw + 1 || s < -tube.ramps[0] || s > tube.L + tube.ramps[1]) return null;
  const ch = k => rand01(hash3(tube.h, iu, iv, k));
  const f = tube.floorAt(s);
  if (s < 0 || s > tube.L) { // a collapsed end: an open trench whose floor rises to the ground
    if (ad > hw || f >= h) return null;
    const rock = ch(70) < RUBBLE_RAMP && f + 1 < h;
    return {floorY: f, floorKey: RAMP_KEY, carve: [f + 1, h], glaze: false, lining: null, props: rock ? [[1, FLOOR_KEY]] : [], open: true, top: f + (rock ? 1 : 0)};
  }
  if (ad > hw) { // the lined wall
    return h - ROOF_MIN - f >= 2 ? {floorY: f, floorKey: FLOOR_KEY, carve: null, glaze: false, lining: [f, Math.min(f + ht, h - 1)], props: [], open: false, top: h} : null;
  }
  const arch = archHeight(ad, w, ht), ceilY = Math.min(f + arch, h - ROOF_MIN);
  const props = [];
  let open = false, heap = 0;
  for (const k of tube.skylights) {
    const cheb = Math.max(Math.abs(s - k.s), Math.abs(d - k.o)), ring = Math.ceil(cheb - 0.5);
    if (ring <= k.r + 1) heap = Math.max(heap, Math.min(HEAP_MAX, k.r + 2 - ring));
    if (Math.abs(s - k.s) <= k.r + 0.5 && Math.abs(d - k.o) <= k.r + 0.5) open = true;
  }
  if (!open && ceilY - f < 2) return null;
  for (let dy = 1; dy <= heap; dy++) props.push([dy, FLOOR_KEY]);
  if (!heap) {
    if (tube.cache && tube.cache[0] === iu && tube.cache[1] === iv) props.push([1, CACHE_KEY]);
    else if (tube.crystal && ch(71) < CRYSTAL_BLOCK) props.push([1, `crystal_${tube.crystal}`]);
    else if (tube.crystal && ch(71) < CRYSTAL_SPIKE) props.push([1, `spike_${tube.crystal}`]);
    else if (d * tube.side > w / 4 && ch(72) < RUBBLE_FLOOR) props.push([1, FLOOR_KEY]);
  }
  const ice = tube.cold && rand01(hash3(tube.h, Math.floor(s / ICE_PATCH), Math.floor(d / ICE_PATCH), 73)) < ICE_PATCH_SHARE && ch(74) < ICE_FILL;
  const top = open ? f + heap : h;
  return {floorY: f, floorKey: ice ? ICE_KEY : FLOOR_KEY, carve: [f + 1, open ? h : ceilY], glaze: !open, lining: null, props, open, top};
}

/**
 * Command. Writes a tube cell into a column's block array (the carve, the lining, the floor block and the props).
 *
 * @param {Uint16Array} out - the column's blocks (colIndex layout)
 * @param {number} lx @param {number} lz - the cell inside the column
 * @param {object} cell - from `cellAt`
 * @param {function(string): number} idOf - block id by key
 */
export function writeTubeCell(out, lx, lz, cell, idOf) {
  const idx = y => colIndex(lx, y, lz);
  if (cell.lining) for (let y = cell.lining[0]; y <= cell.lining[1]; y++) out[idx(y)] = idOf(FLOOR_KEY);
  if (cell.carve) {
    for (let y = cell.carve[0]; y <= cell.carve[1]; y++) out[idx(y)] = 0;
    out[idx(cell.floorY)] = idOf(cell.floorKey);
    if (cell.glaze) out[idx(cell.carve[1] + 1)] = idOf(FLOOR_KEY);
  }
  for (const [dy, key] of cell.props) if (out[idx(cell.floorY + dy)] === 0) out[idx(cell.floorY + dy)] = idOf(key);
}
